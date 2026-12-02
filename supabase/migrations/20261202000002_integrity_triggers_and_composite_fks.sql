-- 002-app-security-hardening: Integrity Triggers, Composite FKs, CSPRNG Invite Codes,
-- Same-Day Check-in Update Guard, and Last-Admin Protection

-- 1. Lock search_path on set_updated_at()
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. CSPRNG invite code generator using pgcrypto (replaces non-CSPRNG random())
CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  alphabet CONSTANT text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  alphabet_len CONSTANT integer := length(alphabet);
  raw_bytes bytea;
  candidate text;
  i integer;
BEGIN
  LOOP
    raw_bytes := extensions.gen_random_bytes(8);
    candidate := '';
    FOR i IN 0..7 LOOP
      candidate := candidate || substr(alphabet, 1 + (get_byte(raw_bytes, i) % alphabet_len), 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.challenges WHERE invite_code = candidate
    );
  END LOOP;
  RETURN candidate;
END;
$$;

-- 3. Strict avatar_path ownership/format constraint on profiles
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_avatar_path_format;

ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_avatar_path_format
  CHECK (
    avatar_path IS NULL
    OR (
      avatar_path LIKE (id::text || '/%')
      AND avatar_path NOT LIKE '%..%'
      AND avatar_path ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[a-zA-Z0-9._-]+$'
    )
  );

-- 4. Challenge integrity guard (valid IANA timezone + immutable created_by/challenge_type)
CREATE OR REPLACE FUNCTION public.guard_challenge_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_timezone_names WHERE name = NEW.timezone
  ) THEN
    RAISE EXCEPTION 'Fuso horário IANA inválido.';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'Não é permitido alterar o criador original do desafio.';
    END IF;
    IF NEW.challenge_type IS DISTINCT FROM OLD.challenge_type THEN
      RAISE EXCEPTION 'Não é permitido alterar a modalidade estrutural do desafio após a criação.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_challenges_guard_integrity ON public.challenges;
CREATE TRIGGER trg_challenges_guard_integrity
  BEFORE INSERT OR UPDATE ON public.challenges
  FOR EACH ROW EXECUTE FUNCTION public.guard_challenge_integrity();

-- 5. Challenge members guard (immutable keys + prevent leaving/demoting last admin)
CREATE OR REPLACE FUNCTION public.guard_challenge_members_last_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_challenge_exists boolean;
  v_other_admin_exists boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.challenge_id IS DISTINCT FROM OLD.challenge_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Não é permitido alterar o vínculo de membro do desafio.';
    END IF;
  END IF;

  IF OLD.role = 'admin' AND (TG_OP = 'DELETE' OR NEW.role <> 'admin') THEN
    -- Lock challenge row to prevent concurrent removal of the last two admins.
    -- If the challenge row no longer exists (ON DELETE CASCADE), allow deletion.
    PERFORM 1 FROM public.challenges WHERE id = OLD.challenge_id FOR UPDATE;
    v_challenge_exists := FOUND;

    IF v_challenge_exists THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.challenge_members
        WHERE challenge_id = OLD.challenge_id
          AND role = 'admin'
          AND user_id <> OLD.user_id
      ) INTO v_other_admin_exists;

      IF NOT v_other_admin_exists THEN
        RAISE EXCEPTION 'O desafio precisa manter pelo menos um administrador ativo.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_challenge_members_guard_last_admin ON public.challenge_members;
CREATE TRIGGER trg_challenge_members_guard_last_admin
  BEFORE UPDATE OR DELETE ON public.challenge_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_challenge_members_last_admin();

-- 6. Reading logs strict chapter count bounds (1..30 and matching jsonb length)
ALTER TABLE public.reading_logs
  DROP CONSTRAINT IF EXISTS chk_reading_logs_count_bounds;

ALTER TABLE public.reading_logs
  ADD CONSTRAINT chk_reading_logs_count_bounds
  CHECK (
    chapters_count = jsonb_array_length(chapters_json)
    AND chapters_count BETWEEN 1 AND 30
  );

-- 7. Challenge check-ins integrity constraints, composite unique key, and insert/update guards
ALTER TABLE public.challenge_checkins
  DROP CONSTRAINT IF EXISTS uq_challenge_checkins_id_challenge;

ALTER TABLE public.challenge_checkins
  ADD CONSTRAINT uq_challenge_checkins_id_challenge UNIQUE (id, challenge_id);

ALTER TABLE public.challenge_checkins
  DROP CONSTRAINT IF EXISTS chk_challenge_checkins_count_bounds;

ALTER TABLE public.challenge_checkins
  ADD CONSTRAINT chk_challenge_checkins_count_bounds
  CHECK (
    matched_chapters_count = jsonb_array_length(matched_chapters_json)
    AND matched_chapters_count BETWEEN 1 AND 30
  );

ALTER TABLE public.challenge_checkins
  DROP CONSTRAINT IF EXISTS chk_challenge_checkins_photo_path_format;

ALTER TABLE public.challenge_checkins
  ADD CONSTRAINT chk_challenge_checkins_photo_path_format
  CHECK (
    photo_path IS NULL
    OR (
      photo_path LIKE (challenge_id::text || '/' || user_id::text || '/%')
      AND photo_path NOT LIKE '%..%'
      AND photo_path ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[a-zA-Z0-9._-]+$'
    )
  );

-- Harden BEFORE INSERT trigger: verify reading_log ownership + strict server date in challenge timezone
CREATE OR REPLACE FUNCTION public.enforce_strict_checkin_date()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start_date date;
  v_end_date date;
  v_timezone text;
  v_today date;
  v_log_owner uuid;
BEGIN
  SELECT user_id INTO v_log_owner
  FROM public.reading_logs
  WHERE id = NEW.reading_log_id;

  IF v_log_owner IS NULL OR v_log_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'Registro de leitura inválido ou pertencente a outro usuário.';
  END IF;

  SELECT start_date, end_date, timezone
  INTO v_start_date, v_end_date, v_timezone
  FROM public.challenges
  WHERE id = NEW.challenge_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Desafio não encontrado.';
  END IF;

  v_today := (now() AT TIME ZONE v_timezone)::date;

  IF v_today < v_start_date OR v_today > v_end_date THEN
    RAISE EXCEPTION 'Check-in fora do período de vigência do desafio (% a %).', v_start_date, v_end_date;
  END IF;

  NEW.checkin_date := v_today;
  RETURN NEW;
END;
$$;

-- New BEFORE UPDATE trigger: immutable integrity fields + same-day-only reflection/verse edits
CREATE OR REPLACE FUNCTION public.guard_checkin_same_day_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_timezone text;
  v_today date;
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.challenge_id IS DISTINCT FROM OLD.challenge_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.reading_log_id IS DISTINCT FROM OLD.reading_log_id
     OR NEW.checkin_date IS DISTINCT FROM OLD.checkin_date
     OR NEW.matched_chapters_json IS DISTINCT FROM OLD.matched_chapters_json
     OR NEW.matched_chapters_count IS DISTINCT FROM OLD.matched_chapters_count
     OR NEW.photo_path IS DISTINCT FROM OLD.photo_path
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Não é permitido alterar campos de integridade do check-in.';
  END IF;

  SELECT timezone INTO v_timezone
  FROM public.challenges
  WHERE id = OLD.challenge_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Desafio não encontrado.';
  END IF;

  v_today := (now() AT TIME ZONE v_timezone)::date;

  IF v_today <> OLD.checkin_date THEN
    RAISE EXCEPTION 'Reflexão e versículo destacado só podem ser editados no mesmo dia do check-in.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_checkin_same_day_update ON public.challenge_checkins;
CREATE TRIGGER trg_guard_checkin_same_day_update
  BEFORE UPDATE ON public.challenge_checkins
  FOR EACH ROW EXECUTE FUNCTION public.guard_checkin_same_day_update();

-- 8. Composite FKs on checkin_reactions & checkin_comments (blocks cross-challenge injection)
ALTER TABLE public.checkin_reactions
  DROP CONSTRAINT IF EXISTS checkin_reactions_checkin_id_fkey;

ALTER TABLE public.checkin_reactions
  ADD CONSTRAINT checkin_reactions_checkin_challenge_fkey
  FOREIGN KEY (checkin_id, challenge_id)
  REFERENCES public.challenge_checkins(id, challenge_id)
  ON DELETE CASCADE;

ALTER TABLE public.checkin_comments
  DROP CONSTRAINT IF EXISTS checkin_comments_checkin_id_fkey;

ALTER TABLE public.checkin_comments
  ADD CONSTRAINT checkin_comments_checkin_challenge_fkey
  FOREIGN KEY (checkin_id, challenge_id)
  REFERENCES public.challenge_checkins(id, challenge_id)
  ON DELETE CASCADE;
