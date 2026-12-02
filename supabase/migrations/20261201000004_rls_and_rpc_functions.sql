-- 001-semeia-mvp: RLS Helper Functions, Full RLS Matrix, and Secure RPCs

-- 1. SECURITY DEFINER Membership Helpers (no recursive RLS)
CREATE OR REPLACE FUNCTION public.is_challenge_member(p_challenge_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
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
  SELECT EXISTS (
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
  SELECT EXISTS (
    SELECT 1
    FROM public.challenge_members cm1
    JOIN public.challenge_members cm2 ON cm1.challenge_id = cm2.challenge_id
    WHERE cm1.user_id = auth.uid()
      AND cm2.user_id = p_other_user_id
  );
$$;

-- 2. Enable RLS on ALL domain tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_plan_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_plan_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkin_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkin_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bible_chapter_cache ENABLE ROW LEVEL SECURITY;

-- 3. Profiles policies
CREATE POLICY "profiles_select_self_or_shared_group"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.shares_challenge_with(id));

CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 4. Reading plan templates & days policies (read-only for authenticated)
CREATE POLICY "reading_plan_templates_select_authenticated"
  ON public.reading_plan_templates FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "reading_plan_days_select_authenticated"
  ON public.reading_plan_days FOR SELECT
  TO authenticated
  USING (true);

-- 5. Challenges policies
CREATE POLICY "challenges_select_member"
  ON public.challenges FOR SELECT
  TO authenticated
  USING (public.is_challenge_member(id));

CREATE POLICY "challenges_insert_authenticated"
  ON public.challenges FOR INSERT
  TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "challenges_update_admin"
  ON public.challenges FOR UPDATE
  TO authenticated
  USING (public.is_challenge_admin(id))
  WITH CHECK (public.is_challenge_admin(id));

CREATE POLICY "challenges_delete_admin"
  ON public.challenges FOR DELETE
  TO authenticated
  USING (public.is_challenge_admin(id));

-- 6. Challenge members policies
CREATE POLICY "challenge_members_select_member"
  ON public.challenge_members FOR SELECT
  TO authenticated
  USING (public.is_challenge_member(challenge_id));

CREATE POLICY "challenge_members_update_admin"
  ON public.challenge_members FOR UPDATE
  TO authenticated
  USING (public.is_challenge_admin(challenge_id))
  WITH CHECK (public.is_challenge_admin(challenge_id));

CREATE POLICY "challenge_members_delete_self_or_admin"
  ON public.challenge_members FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_challenge_admin(challenge_id));

-- 7. Reading logs policies
CREATE POLICY "reading_logs_select_own"
  ON public.reading_logs FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "reading_logs_insert_own"
  ON public.reading_logs FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "reading_logs_delete_own"
  ON public.reading_logs FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- 8. Challenge check-ins policies
CREATE POLICY "challenge_checkins_select_member"
  ON public.challenge_checkins FOR SELECT
  TO authenticated
  USING (public.is_challenge_member(challenge_id));

CREATE POLICY "challenge_checkins_insert_member"
  ON public.challenge_checkins FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_challenge_member(challenge_id)
  );

CREATE POLICY "challenge_checkins_update_own"
  ON public.challenge_checkins FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() AND public.is_challenge_member(challenge_id))
  WITH CHECK (user_id = auth.uid() AND public.is_challenge_member(challenge_id));

CREATE POLICY "challenge_checkins_delete_own_or_admin"
  ON public.challenge_checkins FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_challenge_admin(challenge_id));

-- 9. Check-in reactions policies
CREATE POLICY "checkin_reactions_select_member"
  ON public.checkin_reactions FOR SELECT
  TO authenticated
  USING (public.is_challenge_member(challenge_id));

CREATE POLICY "checkin_reactions_insert_member"
  ON public.checkin_reactions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_challenge_member(challenge_id)
  );

CREATE POLICY "checkin_reactions_delete_own"
  ON public.checkin_reactions FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- 10. Check-in comments policies
CREATE POLICY "checkin_comments_select_member"
  ON public.checkin_comments FOR SELECT
  TO authenticated
  USING (public.is_challenge_member(challenge_id));

CREATE POLICY "checkin_comments_insert_member"
  ON public.checkin_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_challenge_member(challenge_id)
  );

CREATE POLICY "checkin_comments_delete_own_or_admin"
  ON public.checkin_comments FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_challenge_admin(challenge_id));

-- 11. Bible chapter cache policies
CREATE POLICY "bible_chapter_cache_select_authenticated"
  ON public.bible_chapter_cache FOR SELECT
  TO authenticated
  USING (true);

-- 12. Secure RPC: Public/authenticated invite preview without exposing full challenges table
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
    'already_member', CASE
      WHEN auth.uid() IS NULL THEN false
      ELSE EXISTS (
        SELECT 1 FROM public.challenge_members cm
        WHERE cm.challenge_id = c.id AND cm.user_id = auth.uid()
      )
    END
  )
  INTO v_result
  FROM public.challenges c
  WHERE c.invite_code = v_normalized;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_challenge_preview_by_invite(text) TO anon, authenticated;

-- 13. Secure RPC: Idempotent join by invite code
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

GRANT EXECUTE ON FUNCTION public.join_challenge_by_invite(text) TO authenticated;

-- 14. Secure RPC: Upsert Bible chapter cache safely without exposing service_role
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
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória.';
  END IF;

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

GRANT EXECUTE ON FUNCTION public.upsert_bible_chapter_cache(text, text, smallint, smallint, jsonb) TO authenticated;
