import { notFound, redirect } from "next/navigation";
import {
  getRequestProfile,
  getRequestSupabase,
  getRequestUser,
} from "@/lib/server/request-context";
import { createSignedUrlsMap } from "@/lib/supabase/storage";
import { computeLeaderboard } from "@/lib/domain/scoring";
import { suggestNextChapter } from "@/lib/domain/scope-matcher";
import {
  getChallengeStatus,
  getCivilDateInTimezone,
} from "@/lib/domain/timezone";
import {
  bonusScoringConfigSchema,
  scopeConfigSchema,
} from "@/lib/domain/validators";
import { normalizeTranslationCode } from "@/lib/bible/types";
import type { ChapterRef } from "@/lib/bible/catalog";
import type {
  ChallengeRow,
  ReactionType,
  ReadingSource,
} from "@/lib/supabase/database.types";
import { ChallengeDetailLayout } from "@/components/challenge/ChallengeDetailLayout";
import type { FeedItem } from "@/components/challenge/FeedList";

export default async function ChallengeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getRequestUser();
  if (!user) redirect("/login");

  const supabase = await getRequestSupabase();

  // Batch 1: fetch challenge metadata, user profile, members, leaderboard inputs, and first feed page in parallel
  const [
    { data: challenge },
    profile,
    { data: memberRows },
    { data: allCheckins },
    { data: feedRows },
  ] = await Promise.all([
    supabase.from("challenges").select("*").eq("id", id).maybeSingle(),
    getRequestProfile(),
    supabase
      .from("challenge_members")
      .select("user_id, role, profiles(id, display_name, avatar_path)")
      .eq("challenge_id", id)
      .order("joined_at", { ascending: true }),
    supabase
      .from("challenge_checkins")
      .select(
        "user_id, checkin_date, matched_chapters_json, highlighted_verse_ref, reflection"
      )
      .eq("challenge_id", id),
    supabase
      .from("challenge_checkins")
      .select(
        `
          id,
          challenge_id,
          user_id,
          checkin_date,
          matched_chapters_json,
          matched_chapters_count,
          highlighted_verse_ref,
          highlighted_verse_text,
          reflection,
          photo_path,
          created_at,
          profiles(id, display_name, avatar_path),
          reading_logs(source, translation_code)
        `
      )
      .eq("challenge_id", id)
      .order("created_at", { ascending: false })
      .limit(21),
  ]);

  if (!challenge) notFound();

  const ch = challenge as ChallengeRow;
  const todayInTz = getCivilDateInTimezone(new Date(), ch.timezone);
  const status = getChallengeStatus(ch.start_date, ch.end_date, todayInTz);

  const feedListRaw = feedRows ?? [];
  const hasMore = feedListRaw.length > 20;
  const feedPage = hasMore ? feedListRaw.slice(0, 20) : feedListRaw;
  const feedIds = feedPage.map((f) => f.id);

  const avatarPaths = [
    ...(memberRows ?? []).map((r) => {
      const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      return p?.avatar_path ?? null;
    }),
    ...feedPage.map((f) => {
      const p = Array.isArray(f.profiles) ? f.profiles[0] : f.profiles;
      return p?.avatar_path ?? null;
    }),
  ];
  const photoPaths = feedPage.map((f) => f.photo_path);

  // Batch 2: fetch reactions, comments, avatar signed URLs, and photo signed URLs together in parallel
  const [{ data: reactionRows }, { data: commentRows }, avatarUrlMap, photoUrlMap] =
    await Promise.all([
      feedIds.length > 0
        ? supabase
            .from("checkin_reactions")
            .select("checkin_id, user_id, reaction_type")
            .in("checkin_id", feedIds)
        : Promise.resolve({ data: [] }),
      feedIds.length > 0
        ? supabase
            .from("checkin_comments")
            .select("checkin_id")
            .in("checkin_id", feedIds)
        : Promise.resolve({ data: [] }),
      createSignedUrlsMap(supabase, "avatars", avatarPaths),
      createSignedUrlsMap(supabase, "checkin-photos", photoPaths),
    ]);

  const members = (memberRows ?? []).map((row) => {
    const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      userId: row.user_id,
      displayName: p?.display_name || "Participante",
      avatarUrl: p?.avatar_path ? avatarUrlMap.get(p.avatar_path) ?? null : null,
    };
  });

  const parsedScope = scopeConfigSchema.safeParse(ch.scope_config);
  const scopeConfig = parsedScope.success
    ? parsedScope.data
    : ({ kind: "free_consistency" } as const);

  const parsedScoring = bonusScoringConfigSchema
    .partial()
    .safeParse(ch.scoring_config ?? {});

  const leaderboard = computeLeaderboard({
    members,
    checkins: (allCheckins ?? []).map((c) => ({
      userId: c.user_id,
      checkinDate: c.checkin_date,
      matchedChapters: (c.matched_chapters_json ?? []) as ChapterRef[],
      hasReflectionOrVerse: Boolean(
        (c.reflection && c.reflection.trim().length > 0) ||
          (c.highlighted_verse_ref && c.highlighted_verse_ref.trim().length > 0)
      ),
    })),
    scoringMode: ch.scoring_mode,
    scoringConfig: parsedScoring.success ? parsedScoring.data : {},
    dailyMinChapters: ch.daily_min_chapters,
    todayInTz,
    scopeConfig,
  });

  const myReadChapters = (allCheckins ?? [])
    .filter((c) => c.user_id === user.id)
    .flatMap((c) => (c.matched_chapters_json ?? []) as ChapterRef[]);

  const nextSuggestedChapter = suggestNextChapter(myReadChapters, scopeConfig);

  const totalCollective = leaderboard.reduce(
    (sum, e) => sum + e.totalChapters,
    0
  );
  const collectiveProgress = ch.collective_goal_chapters
    ? {
        currentChapters: totalCollective,
        targetChapters: ch.collective_goal_chapters,
        percent: Number(
          Math.min(
            100,
            (totalCollective / ch.collective_goal_chapters) * 100
          ).toFixed(1)
        ),
      }
    : null;

  const reactionCountsMap = new Map<string, Record<ReactionType, number>>();
  const myReactionsMap = new Map<string, ReactionType[]>();
  for (const r of reactionRows ?? []) {
    const counts = reactionCountsMap.get(r.checkin_id) ?? {
      amen: 0,
      fire: 0,
      heart: 0,
      insight: 0,
    };
    const rType = r.reaction_type as ReactionType;
    counts[rType] = (counts[rType] ?? 0) + 1;
    reactionCountsMap.set(r.checkin_id, counts);
    if (r.user_id === user.id) {
      const mine = myReactionsMap.get(r.checkin_id) ?? [];
      mine.push(rType);
      myReactionsMap.set(r.checkin_id, mine);
    }
  }

  const commentCountsMap = new Map<string, number>();
  for (const c of commentRows ?? []) {
    commentCountsMap.set(
      c.checkin_id,
      (commentCountsMap.get(c.checkin_id) ?? 0) + 1
    );
  }

  const feedItems: FeedItem[] = feedPage.map((item) => {
    const p = Array.isArray(item.profiles) ? item.profiles[0] : item.profiles;
    const log = Array.isArray(item.reading_logs)
      ? item.reading_logs[0]
      : item.reading_logs;
    return {
      id: item.id,
      challengeId: item.challenge_id,
      userId: item.user_id,
      authorName: p?.display_name || "Participante",
      authorAvatarUrl: p?.avatar_path
        ? avatarUrlMap.get(p.avatar_path) ?? null
        : null,
      checkinDate: item.checkin_date,
      chapters: (item.matched_chapters_json ?? []) as ChapterRef[],
      chaptersCount: item.matched_chapters_count,
      source: (log?.source ?? "in_app") as ReadingSource,
      translationCode: log?.translation_code ?? "NVI",
      highlightedVerseRef: item.highlighted_verse_ref,
      highlightedVerseText: item.highlighted_verse_text,
      reflection: item.reflection,
      photoUrl: item.photo_path ? photoUrlMap.get(item.photo_path) ?? null : null,
      createdAt: item.created_at,
      reactionCounts: reactionCountsMap.get(item.id) ?? {
        amen: 0,
        fire: 0,
        heart: 0,
        insight: 0,
      },
      myReactions: myReactionsMap.get(item.id) ?? [],
      commentsCount: commentCountsMap.get(item.id) ?? 0,
    };
  });

  return (
    <ChallengeDetailLayout
      challenge={ch}
      status={status}
      todayInChallengeTz={todayInTz}
      currentUserId={user.id}
      preferredTranslation={normalizeTranslationCode(
        profile?.preferred_translation
      )}
      nextSuggestedChapter={nextSuggestedChapter}
      collectiveProgress={collectiveProgress}
      leaderboard={leaderboard}
      feedItems={feedItems}
      feedNextCursor={
        hasMore ? feedPage[feedPage.length - 1]?.created_at ?? null : null
      }
    />
  );
}
