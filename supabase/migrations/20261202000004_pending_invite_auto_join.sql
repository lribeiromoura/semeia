-- 002-app-security-hardening: Auto-join challenge upon account approval when user came from an invite link

-- 1. Track pending invite code and resulting auto-joined challenge on account_access
ALTER TABLE public.account_access
  ADD COLUMN IF NOT EXISTS pending_invite_code text
    CHECK (pending_invite_code IS NULL OR pending_invite_code ~ '^[A-Z0-9]{4,16}$'),
  ADD COLUMN IF NOT EXISTS auto_joined_challenge_id uuid
    REFERENCES public.challenges(id) ON DELETE SET NULL;

-- 2. Update handle_new_user() to persist validated pending_invite_code from signup metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_display_name text;
  v_is_preapproved boolean;
  v_policy_version text;
  v_accepted_at timestamptz;
  v_raw_invite text;
  v_pending_invite text;
BEGIN
  v_email := lower(trim(COALESCE(NEW.email, '')));
  v_display_name := left(trim(COALESCE(NEW.raw_user_meta_data ->> 'display_name', '')), 80);

  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, v_display_name)
  ON CONFLICT (id) DO NOTHING;

  SELECT EXISTS (
    SELECT 1 FROM public.preapproved_emails WHERE email = v_email
  ) INTO v_is_preapproved;

  v_policy_version := NULLIF(left(trim(COALESCE(NEW.raw_user_meta_data ->> 'privacy_policy_version', '')), 32), '');
  v_accepted_at := CASE WHEN v_policy_version IS NOT NULL THEN now() ELSE NULL END;

  v_raw_invite := upper(trim(COALESCE(NEW.raw_user_meta_data ->> 'pending_invite_code', '')));
  v_pending_invite := CASE
    WHEN v_raw_invite ~ '^[A-Z0-9]{4,16}$' THEN v_raw_invite
    ELSE NULL
  END;

  INSERT INTO public.account_access (
    user_id,
    email,
    approval_status,
    privacy_policy_version,
    privacy_accepted_at,
    pending_invite_code,
    reviewed_at
  )
  VALUES (
    NEW.id,
    CASE WHEN char_length(v_email) > 3 THEN v_email ELSE NEW.id::text || '@unknown.local' END,
    CASE WHEN v_is_preapproved THEN 'approved'::public.approval_status ELSE 'pending'::public.approval_status END,
    v_policy_version,
    v_accepted_at,
    v_pending_invite,
    CASE WHEN v_is_preapproved THEN now() ELSE NULL END
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 3. Automatically enroll approved user into the challenge matching pending_invite_code
-- Fires on INSERT (pre-approved signup) and UPDATE OF approval_status (manual approval or allowlist match).
-- Never honors invalidated/regenerated invite codes and never enrolls pending/rejected/blocked accounts.
CREATE OR REPLACE FUNCTION public.handle_auto_join_pending_invite()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_challenge_id uuid;
BEGIN
  IF NEW.approval_status = 'approved' AND NEW.pending_invite_code IS NOT NULL THEN
    SELECT id INTO v_challenge_id
    FROM public.challenges
    WHERE invite_code = NEW.pending_invite_code;

    IF v_challenge_id IS NOT NULL THEN
      INSERT INTO public.challenge_members (challenge_id, user_id, role)
      VALUES (v_challenge_id, NEW.user_id, 'member')
      ON CONFLICT (challenge_id, user_id) DO NOTHING;
    END IF;

    -- Updating only pending_invite_code & auto_joined_challenge_id does NOT re-trigger UPDATE OF approval_status
    UPDATE public.account_access
    SET
      pending_invite_code = NULL,
      auto_joined_challenge_id = COALESCE(v_challenge_id, auto_joined_challenge_id)
    WHERE user_id = NEW.user_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_account_access_auto_join_invite ON public.account_access;
CREATE TRIGGER trg_account_access_auto_join_invite
  AFTER INSERT OR UPDATE OF approval_status ON public.account_access
  FOR EACH ROW EXECUTE FUNCTION public.handle_auto_join_pending_invite();
