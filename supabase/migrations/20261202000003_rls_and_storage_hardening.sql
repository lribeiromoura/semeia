-- 002-app-security-hardening: Full RLS Hardening with is_approved_user(),
-- Function Privilege Lockdown, Cache/Check-in Write Lockdown, and Storage Isolation

-- 1. Enable RLS on all new tables
ALTER TABLE public.account_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preapproved_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

-- 2. Harden membership helpers to enforce approved account status
CREATE OR REPLACE FUNCTION public.is_challenge_member(p_challenge_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_approved_user()
    AND EXISTS (
      SELECT 1 FROM public.challenge_members
      WHERE challenge_id = p_challenge_id
        AND user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_challenge_admin(p_challenge_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_approved_user()
    AND EXISTS (
      SELECT 1 FROM public.challenge_members
      WHERE challenge_id = p_challenge_id
        AND user_id = auth.uid()
        AND role = 'admin'
    );
$$;

CREATE OR REPLACE FUNCTION public.shares_challenge_with(p_other_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_approved_user()
    AND EXISTS (
      SELECT 1
      FROM public.challenge_members cm1
      JOIN public.challenge_members cm2 ON cm1.challenge_id = cm2.challenge_id
      WHERE cm1.user_id = auth.uid()
        AND cm2.user_id = p_other_user_id
    );
$$;

-- 3. Harden Invite RPCs: require authenticated AND approved user (no anon disclosure)
CREATE OR REPLACE FUNCTION public.get_challenge_preview_by_invite(p_invite_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_normalized text;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_approved_user() THEN
    RETURN NULL;
  END IF;

  v_normalized := upper(trim(COALESCE(p_invite_code, '')));
  IF v_normalized = '' THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'id', c.id,
    'title', c.title,
    'description', c.description,
    'challenge_type', c.challenge_type,
    'scoring_mode', c.scoring_mode,
    'daily_min_chapters', c.daily_min_chapters,
    'collective_goal_chapters', c.collective_goal_chapters,
    'start_date', c.start_date,
    'end_date', c.end_date,
    'timezone', c.timezone,
    'member_count', (SELECT count(*)::integer FROM public.challenge_members cm WHERE cm.challenge_id = c.id),
    'already_member', EXISTS (
      SELECT 1 FROM public.challenge_members cm
      WHERE cm.challenge_id = c.id AND cm.user_id = auth.uid()
    )
  )
  INTO v_result
  FROM public.challenges c
  WHERE c.invite_code = v_normalized;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_challenge_by_invite(p_invite_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_challenge_id uuid;
  v_normalized text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória para entrar em um desafio.';
  END IF;

  IF NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Sua conta precisa ser aprovada antes de participar de desafios.';
  END IF;

  v_normalized := upper(trim(COALESCE(p_invite_code, '')));
  SELECT id INTO v_challenge_id
  FROM public.challenges
  WHERE invite_code = v_normalized;

  IF v_challenge_id IS NULL THEN
    RAISE EXCEPTION 'Código de convite inválido ou expirado.';
  END IF;

  INSERT INTO public.challenge_members (challenge_id, user_id, role)
  VALUES (v_challenge_id, v_user_id, 'member')
  ON CONFLICT (challenge_id, user_id) DO NOTHING;

  RETURN v_challenge_id;
END;
$$;

-- 4. Lock down upsert_bible_chapter_cache so ONLY service_role can write to cache
CREATE OR REPLACE FUNCTION public.upsert_bible_chapter_cache(
  p_provider text,
  p_translation_code text,
  p_book_number smallint,
  p_chapter_number smallint,
  p_verses_json jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.bible_chapter_cache (
    provider,
    translation_code,
    book_number,
    chapter_number,
    verses_json,
    fetched_at
  )
  VALUES (
    p_provider,
    upper(p_translation_code),
    p_book_number,
    p_chapter_number,
    p_verses_json,
    now()
  )
  ON CONFLICT (provider, translation_code, book_number, chapter_number)
  DO UPDATE SET
    verses_json = EXCLUDED.verses_json,
    fetched_at = now();
END;
$$;

-- 5. Least-privilege function execution grants (REVOKE PUBLIC & anon everywhere)
REVOKE ALL ON FUNCTION public.is_approved_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_user() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_challenge_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_challenge_member(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_challenge_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_challenge_admin(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.shares_challenge_with(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shares_challenge_with(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.generate_invite_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_invite_code() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_challenge_preview_by_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_challenge_preview_by_invite(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.join_challenge_by_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_challenge_by_invite(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.upsert_bible_chapter_cache(text, text, smallint, smallint, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_bible_chapter_cache(text, text, smallint, smallint, jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) TO service_role;

-- 6. Policies on new security tables
DROP POLICY IF EXISTS "account_access_select_self_or_platform_admin" ON public.account_access;
CREATE POLICY "account_access_select_self_or_platform_admin"
  ON public.account_access FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "preapproved_emails_select_platform_admin" ON public.preapproved_emails;
CREATE POLICY "preapproved_emails_select_platform_admin"
  ON public.preapproved_emails FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());

-- rate_limit_buckets intentionally has zero anon/authenticated policies (service_role only)

-- 7. Harden existing domain RLS policies with is_approved_user() and remove direct check-in INSERT

-- Profiles
DROP POLICY IF EXISTS "profiles_select_self_or_shared_group" ON public.profiles;
CREATE POLICY "profiles_select_self_or_shared_group"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.shares_challenge_with(id)
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() AND public.is_approved_user())
  WITH CHECK (id = auth.uid() AND public.is_approved_user());

-- Reading plan templates & days
DROP POLICY IF EXISTS "reading_plan_templates_select_authenticated" ON public.reading_plan_templates;
CREATE POLICY "reading_plan_templates_select_authenticated"
  ON public.reading_plan_templates FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "reading_plan_days_select_authenticated" ON public.reading_plan_days;
CREATE POLICY "reading_plan_days_select_authenticated"
  ON public.reading_plan_days FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

-- Bible chapter cache (read-only for approved users; writes via service_role only)
DROP POLICY IF EXISTS "bible_chapter_cache_select_authenticated" ON public.bible_chapter_cache;
CREATE POLICY "bible_chapter_cache_select_authenticated"
  ON public.bible_chapter_cache FOR SELECT
  TO authenticated
  USING (public.is_approved_user());

-- Challenges
DROP POLICY IF EXISTS "challenges_insert_authenticated" ON public.challenges;
CREATE POLICY "challenges_insert_authenticated"
  ON public.challenges FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_user() AND created_by = auth.uid());

-- Challenge members
DROP POLICY IF EXISTS "challenge_members_delete_self_or_admin" ON public.challenge_members;
CREATE POLICY "challenge_members_delete_self_or_admin"
  ON public.challenge_members FOR DELETE
  TO authenticated
  USING (
    public.is_approved_user()
    AND (user_id = auth.uid() OR public.is_challenge_admin(challenge_id))
  );

-- Reading logs
DROP POLICY IF EXISTS "reading_logs_select_own" ON public.reading_logs;
CREATE POLICY "reading_logs_select_own"
  ON public.reading_logs FOR SELECT
  TO authenticated
  USING (public.is_approved_user() AND user_id = auth.uid());

DROP POLICY IF EXISTS "reading_logs_insert_own" ON public.reading_logs;
CREATE POLICY "reading_logs_insert_own"
  ON public.reading_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_user() AND user_id = auth.uid());

DROP POLICY IF EXISTS "reading_logs_delete_own" ON public.reading_logs;
CREATE POLICY "reading_logs_delete_own"
  ON public.reading_logs FOR DELETE
  TO authenticated
  USING (public.is_approved_user() AND user_id = auth.uid());

-- Challenge check-ins: REMOVE direct client INSERT (must go through server-validated /api/readings)
DROP POLICY IF EXISTS "challenge_checkins_insert_member" ON public.challenge_checkins;

DROP POLICY IF EXISTS "challenge_checkins_delete_own_or_admin" ON public.challenge_checkins;
CREATE POLICY "challenge_checkins_delete_own_or_admin"
  ON public.challenge_checkins FOR DELETE
  TO authenticated
  USING (
    public.is_approved_user()
    AND (user_id = auth.uid() OR public.is_challenge_admin(challenge_id))
  );

-- Check-in reactions & comments DELETE guarded by is_approved_user()
DROP POLICY IF EXISTS "checkin_reactions_delete_own" ON public.checkin_reactions;
CREATE POLICY "checkin_reactions_delete_own"
  ON public.checkin_reactions FOR DELETE
  TO authenticated
  USING (public.is_approved_user() AND user_id = auth.uid());

DROP POLICY IF EXISTS "checkin_comments_delete_own_or_admin" ON public.checkin_comments;
CREATE POLICY "checkin_comments_delete_own_or_admin"
  ON public.checkin_comments FOR DELETE
  TO authenticated
  USING (
    public.is_approved_user()
    AND (user_id = auth.uid() OR public.is_challenge_admin(challenge_id))
  );

-- 8. Storage Policies Hardening (strict UUID regex, group-isolated avatars, server-only uploads)
DROP POLICY IF EXISTS "checkin_photos_select_member" ON storage.objects;
DROP POLICY IF EXISTS "checkin_photos_insert_own_member" ON storage.objects;
DROP POLICY IF EXISTS "checkin_photos_delete_own_or_admin" ON storage.objects;
DROP POLICY IF EXISTS "avatars_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "avatars_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "avatars_update_own" ON storage.objects;
DROP POLICY IF EXISTS "avatars_delete_own" ON storage.objects;

CREATE POLICY "checkin_photos_select_member"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'checkin-photos'
    AND public.is_approved_user()
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND public.is_challenge_member(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "checkin_photos_delete_own_or_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'checkin-photos'
    AND public.is_approved_user()
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND (
      (storage.foldername(name))[2] = auth.uid()::text
      OR public.is_challenge_admin(((storage.foldername(name))[1])::uuid)
    )
  );

CREATE POLICY "avatars_select_self_or_shared_group"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND public.is_approved_user()
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR (
        (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        AND public.shares_challenge_with(((storage.foldername(name))[1])::uuid)
      )
    )
  );

CREATE POLICY "avatars_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND public.is_approved_user()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
