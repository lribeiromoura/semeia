-- 002-app-security-hardening: Account Access Control (Hybrid Allowlist + Manual Approval),
-- LGPD Consent Audit, and PostgreSQL Rate Limiting

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Account approval status enum
CREATE TYPE public.approval_status AS ENUM (
  'pending',
  'approved',
  'rejected',
  'blocked'
);

-- 2. Account access & LGPD consent audit table (isolated from public.profiles per FR-028)
CREATE TABLE public.account_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (email = lower(trim(email)) AND char_length(email) > 3),
  approval_status public.approval_status NOT NULL DEFAULT 'pending',
  is_platform_admin boolean NOT NULL DEFAULT false,
  privacy_policy_version text CHECK (privacy_policy_version IS NULL OR char_length(privacy_policy_version) <= 32),
  privacy_accepted_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_account_access_status_created
  ON public.account_access (approval_status, created_at ASC);

CREATE INDEX idx_account_access_email
  ON public.account_access (email);

CREATE TRIGGER trg_account_access_updated_at
  BEFORE UPDATE ON public.account_access
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Pre-approved friend emails (Hybrid Allowlist)
CREATE TABLE public.preapproved_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND position('@' in email) > 1),
  note text CHECK (note IS NULL OR char_length(note) <= 120),
  added_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Auto-approve any existing pending account when its email is added to preapproved_emails
CREATE OR REPLACE FUNCTION public.handle_preapproved_email_added()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.account_access
  SET
    approval_status = 'approved',
    reviewed_by = COALESCE(NEW.added_by, reviewed_by),
    reviewed_at = now()
  WHERE email = NEW.email
    AND approval_status = 'pending';

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_preapproved_email_auto_approve
  AFTER INSERT ON public.preapproved_emails
  FOR EACH ROW EXECUTE FUNCTION public.handle_preapproved_email_added();

-- 4. PostgreSQL Rate Limit Buckets (serverless & local compatible, no Redis required)
CREATE TABLE public.rate_limit_buckets (
  bucket_key text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count >= 1),
  expires_at timestamptz NOT NULL
);

CREATE INDEX idx_rate_limit_buckets_expires
  ON public.rate_limit_buckets (expires_at);

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_window interval := make_interval(secs => GREATEST(1, p_window_seconds));
  v_count integer;
  v_expires_at timestamptz;
BEGIN
  IF p_key IS NULL OR trim(p_key) = '' OR p_limit < 1 THEN
    RAISE EXCEPTION 'Parâmetros inválidos para rate limit.';
  END IF;

  -- Opportunistic cleanup of expired buckets (~5% of calls)
  IF random() < 0.05 THEN
    DELETE FROM public.rate_limit_buckets WHERE expires_at < v_now;
  END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, window_start, request_count, expires_at)
  VALUES (p_key, v_now, 1, v_now + v_window)
  ON CONFLICT (bucket_key) DO UPDATE
  SET
    window_start = CASE
      WHEN public.rate_limit_buckets.expires_at <= v_now THEN v_now
      ELSE public.rate_limit_buckets.window_start
    END,
    request_count = CASE
      WHEN public.rate_limit_buckets.expires_at <= v_now THEN 1
      ELSE public.rate_limit_buckets.request_count + 1
    END,
    expires_at = CASE
      WHEN public.rate_limit_buckets.expires_at <= v_now THEN v_now + v_window
      ELSE public.rate_limit_buckets.expires_at
    END
  RETURNING request_count, expires_at INTO v_count, v_expires_at;

  RETURN jsonb_build_object(
    'allowed', v_count <= p_limit,
    'remaining', GREATEST(0, p_limit - v_count),
    'retry_after_seconds', GREATEST(1, ceil(extract(epoch FROM (v_expires_at - v_now)))::integer)
  );
END;
$$;

-- 5. Backfill pre-existing users as approved so existing installations do not lock out owners
INSERT INTO public.account_access (user_id, email, approval_status, reviewed_at, created_at)
SELECT
  u.id,
  lower(trim(COALESCE(u.email, u.id::text || '@unknown.local'))),
  'approved'::public.approval_status,
  now(),
  COALESCE(u.created_at, now())
FROM auth.users u
ON CONFLICT (user_id) DO NOTHING;

-- 6. Update handle_new_user() to populate profiles + account_access with allowlist & LGPD consent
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

  INSERT INTO public.account_access (
    user_id,
    email,
    approval_status,
    privacy_policy_version,
    privacy_accepted_at,
    reviewed_at
  )
  VALUES (
    NEW.id,
    CASE WHEN char_length(v_email) > 3 THEN v_email ELSE NEW.id::text || '@unknown.local' END,
    CASE WHEN v_is_preapproved THEN 'approved'::public.approval_status ELSE 'pending'::public.approval_status END,
    v_policy_version,
    v_accepted_at,
    CASE WHEN v_is_preapproved THEN now() ELSE NULL END
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 7. Security helper functions for approved accounts and platform admins
CREATE OR REPLACE FUNCTION public.is_approved_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.account_access
    WHERE user_id = auth.uid()
      AND approval_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.account_access
    WHERE user_id = auth.uid()
      AND is_platform_admin = true
      AND approval_status = 'approved'
  );
$$;
