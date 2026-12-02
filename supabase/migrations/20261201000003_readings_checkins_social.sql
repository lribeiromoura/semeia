-- 001-semeia-mvp: Reading Logs, Challenge Check-ins, Reactions, and Comments

CREATE TABLE public.reading_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  chapters_json jsonb NOT NULL CHECK (jsonb_typeof(chapters_json) = 'array' AND jsonb_array_length(chapters_json) >= 1),
  chapters_count integer NOT NULL CHECK (chapters_count >= 1),
  translation_code text NOT NULL DEFAULT 'NVI',
  source public.reading_source NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_reading_logs_user_created ON public.reading_logs (user_id, created_at DESC);

CREATE TABLE public.challenge_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reading_log_id uuid NOT NULL REFERENCES public.reading_logs(id) ON DELETE CASCADE,
  checkin_date date NOT NULL,
  matched_chapters_json jsonb NOT NULL CHECK (jsonb_typeof(matched_chapters_json) = 'array' AND jsonb_array_length(matched_chapters_json) >= 1),
  matched_chapters_count integer NOT NULL CHECK (matched_chapters_count >= 1),
  highlighted_verse_ref text,
  highlighted_verse_text text,
  reflection text CHECK (reflection IS NULL OR char_length(reflection) <= 500),
  photo_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (challenge_id, reading_log_id)
);

CREATE INDEX idx_checkins_challenge_created ON public.challenge_checkins (challenge_id, created_at DESC);
CREATE INDEX idx_checkins_challenge_user_date ON public.challenge_checkins (challenge_id, user_id, checkin_date);

-- Enforce strict server-derived checkin_date in challenge timezone (no retroactive or out-of-window check-ins)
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
BEGIN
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

CREATE TRIGGER trg_enforce_strict_checkin_date
  BEFORE INSERT ON public.challenge_checkins
  FOR EACH ROW EXECUTE FUNCTION public.enforce_strict_checkin_date();

CREATE TABLE public.checkin_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checkin_id uuid NOT NULL REFERENCES public.challenge_checkins(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction_type public.reaction_type NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (checkin_id, user_id, reaction_type)
);

CREATE INDEX idx_checkin_reactions_checkin ON public.checkin_reactions (checkin_id);

CREATE TABLE public.checkin_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checkin_id uuid NOT NULL REFERENCES public.challenge_checkins(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_checkin_comments_checkin_created ON public.checkin_comments (checkin_id, created_at ASC);
