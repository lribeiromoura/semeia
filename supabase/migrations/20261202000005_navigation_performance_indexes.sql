-- 003-tab-navigation-performance: Composite indexes for parallelized tab & challenge queries
-- Safe and idempotent for both Supabase Local and Supabase Cloud.

-- Accelerates Home tab parallel query filtering user check-ins by recent civil date
CREATE INDEX IF NOT EXISTS idx_checkins_user_date
  ON public.challenge_checkins (user_id, checkin_date DESC);

-- Accelerates ordered challenge member listing in Challenge Detail & Settings
CREATE INDEX IF NOT EXISTS idx_challenge_members_challenge_joined
  ON public.challenge_members (challenge_id, joined_at ASC);
