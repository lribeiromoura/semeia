-- 001-semeia-mvp: Challenges and Challenge Members

-- Unambiguous 8-character uppercase alphanumeric invite code generator
CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  alphabet CONSTANT text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  i integer;
BEGIN
  LOOP
    candidate := '';
    FOR i IN 1..8 LOOP
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.challenges WHERE invite_code = candidate
    );
  END LOOP;
  RETURN candidate;
END;
$$;

CREATE TABLE public.challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 80),
  description text CHECK (description IS NULL OR char_length(description) <= 400),
  challenge_type public.challenge_type NOT NULL,
  scope_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  reading_plan_id uuid REFERENCES public.reading_plan_templates(id) ON DELETE SET NULL,
  scoring_mode public.scoring_mode NOT NULL DEFAULT 'active_days',
  scoring_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  daily_min_chapters integer NOT NULL DEFAULT 1 CHECK (daily_min_chapters >= 1),
  collective_goal_chapters integer CHECK (collective_goal_chapters IS NULL OR collective_goal_chapters > 0),
  start_date date NOT NULL,
  end_date date NOT NULL,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  invite_code text NOT NULL UNIQUE DEFAULT public.generate_invite_code(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  CHECK (challenge_type <> 'collective_goal' OR collective_goal_chapters IS NOT NULL)
);

CREATE TRIGGER trg_challenges_updated_at
  BEFORE UPDATE ON public.challenges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_challenges_dates ON public.challenges (start_date, end_date);
CREATE INDEX idx_challenges_invite_code ON public.challenges (invite_code);

CREATE TABLE public.challenge_members (
  challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.member_role NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (challenge_id, user_id)
);

CREATE INDEX idx_challenge_members_user ON public.challenge_members (user_id, challenge_id);

-- Automatically enroll creator as challenge admin
CREATE OR REPLACE FUNCTION public.handle_new_challenge()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.challenge_members (challenge_id, user_id, role)
  VALUES (NEW.id, NEW.created_by, 'admin')
  ON CONFLICT (challenge_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_challenge_add_creator_admin
  AFTER INSERT ON public.challenges
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_challenge();
