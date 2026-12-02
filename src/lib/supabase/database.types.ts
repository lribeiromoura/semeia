export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ChallengeType =
  | "free_consistency"
  | "whole_bible"
  | "testament"
  | "books"
  | "chapters"
  | "reading_plan"
  | "collective_goal";

export type ScoringMode = "active_days" | "chapters_read" | "bonus_points";
export type MemberRole = "admin" | "member";
export type ReadingSource = "in_app" | "physical";
export type ReactionType = "amen" | "fire" | "heart" | "insight";
export type ThemePreference = "light" | "dark" | "system";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "blocked";

export interface AccountAccessRow {
  user_id: string;
  email: string;
  approval_status: ApprovalStatus;
  is_platform_admin: boolean;
  privacy_policy_version: string | null;
  privacy_accepted_at: string | null;
  pending_invite_code: string | null;
  auto_joined_challenge_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PreapprovedEmailRow {
  id: string;
  email: string;
  note: string | null;
  added_by: string | null;
  created_at: string;
}

export interface ProfileRow {
  id: string;
  display_name: string;
  avatar_path: string | null;
  preferred_translation: string;
  theme_preference: ThemePreference;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReadingPlanTemplateRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: "chronological" | "thematic";
  total_days: number;
  total_chapters: number;
  created_at: string;
}

export interface ReadingPlanDayRow {
  id: string;
  plan_id: string;
  day_number: number;
  label: string | null;
  references_json: { book: number; chapter: number }[];
}

export interface ChallengeRow {
  id: string;
  created_by: string;
  title: string;
  description: string | null;
  challenge_type: ChallengeType;
  scope_config: Json;
  reading_plan_id: string | null;
  scoring_mode: ScoringMode;
  scoring_config: Json;
  daily_min_chapters: number;
  collective_goal_chapters: number | null;
  start_date: string;
  end_date: string;
  timezone: string;
  invite_code: string;
  created_at: string;
  updated_at: string;
}

export interface ChallengeMemberRow {
  challenge_id: string;
  user_id: string;
  role: MemberRole;
  joined_at: string;
}

export interface ReadingLogRow {
  id: string;
  user_id: string;
  chapters_json: { book: number; chapter: number }[];
  chapters_count: number;
  translation_code: string;
  source: ReadingSource;
  created_at: string;
}

export interface ChallengeCheckinRow {
  id: string;
  challenge_id: string;
  user_id: string;
  reading_log_id: string;
  checkin_date: string;
  matched_chapters_json: { book: number; chapter: number }[];
  matched_chapters_count: number;
  highlighted_verse_ref: string | null;
  highlighted_verse_text: string | null;
  reflection: string | null;
  photo_path: string | null;
  created_at: string;
}

export interface CheckinReactionRow {
  id: string;
  checkin_id: string;
  challenge_id: string;
  user_id: string;
  reaction_type: ReactionType;
  created_at: string;
}

export interface CheckinCommentRow {
  id: string;
  checkin_id: string;
  challenge_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

export interface BibleChapterCacheRow {
  provider: string;
  translation_code: string;
  book_number: number;
  chapter_number: number;
  verses_json: { verse: number; text: string }[];
  fetched_at: string;
}

export interface InvitePreviewPayload {
  id: string;
  title: string;
  description: string | null;
  challenge_type: ChallengeType;
  scoring_mode: ScoringMode;
  daily_min_chapters: number;
  collective_goal_chapters: number | null;
  start_date: string;
  end_date: string;
  timezone: string;
  member_count: number;
  already_member: boolean;
}
