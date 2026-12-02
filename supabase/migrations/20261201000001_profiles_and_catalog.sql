-- 001-semeia-mvp: Enums, Profiles, Reading Plan Templates/Days, and Bible Chapter Cache

-- 1. Domain Enums
CREATE TYPE public.challenge_type AS ENUM (
  'free_consistency',
  'whole_bible',
  'testament',
  'books',
  'chapters',
  'reading_plan',
  'collective_goal'
);

CREATE TYPE public.scoring_mode AS ENUM (
  'active_days',
  'chapters_read',
  'bonus_points'
);

CREATE TYPE public.member_role AS ENUM (
  'admin',
  'member'
);

CREATE TYPE public.reading_source AS ENUM (
  'in_app',
  'physical'
);

CREATE TYPE public.reaction_type AS ENUM (
  'amen',
  'fire',
  'heart',
  'insight'
);

-- Shared updated_at helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '' CHECK (char_length(display_name) <= 80),
  avatar_path text,
  preferred_translation text NOT NULL DEFAULT 'NVI',
  theme_preference text NOT NULL DEFAULT 'system' CHECK (theme_preference IN ('light', 'dark', 'system')),
  onboarding_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Curated Reading Plan Templates & Days
CREATE TABLE public.reading_plan_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL CHECK (category IN ('chronological', 'thematic')),
  total_days integer NOT NULL CHECK (total_days >= 1),
  total_chapters integer NOT NULL CHECK (total_chapters >= 1),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.reading_plan_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.reading_plan_templates(id) ON DELETE CASCADE,
  day_number integer NOT NULL CHECK (day_number >= 1),
  label text,
  references_json jsonb NOT NULL CHECK (jsonb_typeof(references_json) = 'array' AND jsonb_array_length(references_json) >= 1),
  UNIQUE (plan_id, day_number)
);

CREATE INDEX idx_reading_plan_days_plan_day ON public.reading_plan_days (plan_id, day_number);

-- 4. Shared Bible Chapter Cache
CREATE TABLE public.bible_chapter_cache (
  provider text NOT NULL,
  translation_code text NOT NULL,
  book_number smallint NOT NULL CHECK (book_number BETWEEN 1 AND 66),
  chapter_number smallint NOT NULL CHECK (chapter_number >= 1),
  verses_json jsonb NOT NULL CHECK (jsonb_typeof(verses_json) = 'array'),
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, translation_code, book_number, chapter_number)
);
