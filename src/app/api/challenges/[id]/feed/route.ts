import { NextResponse } from "next/server";
import { requireApprovedUser } from "@/lib/security/access";
import { apiError } from "@/lib/api/responses";
import { isValidUuid } from "@/lib/domain/validators";
import { createSignedUrlsMap } from "@/lib/supabase/storage";
import type { ReactionType } from "@/lib/supabase/database.types";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser("Faça login para ver o feed.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return apiError("INVALID_ID", "Identificador de desafio inválido.", 400);
  }

  // Verify membership explicitly so non-members receive 404 instead of empty 200
  const { data: membership } = await supabase
    .from("challenge_members")
    .select("challenge_id")
    .eq("challenge_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) {
    return apiError(
      "NOT_FOUND",
      "Desafio não encontrado ou acesso restrito a membros.",
      404
    );
  }

  const { searchParams } = new URL(request.url);
  const cursorRaw = searchParams.get("cursor");
  const parsedLimit = Number(searchParams.get("limit") ?? 20);
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(Math.trunc(parsedLimit), 1), 50)
    : 20;

  let cursor: string | null = null;
  if (cursorRaw) {
    const cursorDate = new Date(cursorRaw);
    if (Number.isNaN(cursorDate.getTime())) {
      return apiError("INVALID_CURSOR", "Cursor de paginação inválido.", 400);
    }
    cursor = cursorDate.toISOString();
  }

  let query = supabase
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
    .limit(limit + 1);

  if (cursor) {
    query = query.lt("created_at", cursor);
  }

  const { data: rows, error } = await query;

  if (error) {
    return apiError("FEED_ERROR", "Não foi possível carregar o feed.", 500);
  }

  const list = rows ?? [];
  const hasMore = list.length > limit;
  const pageItems = hasMore ? list.slice(0, limit) : list;
  const checkinIds = pageItems.map((item) => item.id);

  const [{ data: reactions }, { data: comments }] =
    checkinIds.length > 0
      ? await Promise.all([
          supabase
            .from("checkin_reactions")
            .select("checkin_id, user_id, reaction_type")
            .in("checkin_id", checkinIds),
          supabase
            .from("checkin_comments")
            .select("checkin_id")
            .in("checkin_id", checkinIds),
        ])
      : [{ data: [] }, { data: [] }];

  const [photoUrlMap, avatarUrlMap] = await Promise.all([
    createSignedUrlsMap(
      supabase,
      "checkin-photos",
      pageItems.map((i) => i.photo_path)
    ),
    createSignedUrlsMap(
      supabase,
      "avatars",
      pageItems.map((i) => {
        const p = Array.isArray(i.profiles) ? i.profiles[0] : i.profiles;
        return p?.avatar_path ?? null;
      })
    ),
  ]);

  const reactionCountsMap = new Map<string, Record<ReactionType, number>>();
  const myReactionsMap = new Map<string, ReactionType[]>();

  for (const r of reactions ?? []) {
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

  const commentCountMap = new Map<string, number>();
  for (const c of comments ?? []) {
    commentCountMap.set(c.checkin_id, (commentCountMap.get(c.checkin_id) ?? 0) + 1);
  }

  const items = pageItems.map((item) => {
    const profile = Array.isArray(item.profiles)
      ? item.profiles[0]
      : item.profiles;
    const log = Array.isArray(item.reading_logs)
      ? item.reading_logs[0]
      : item.reading_logs;

    return {
      id: item.id,
      challengeId: item.challenge_id,
      userId: item.user_id,
      authorName: profile?.display_name || "Participante",
      authorAvatarUrl: profile?.avatar_path
        ? avatarUrlMap.get(profile.avatar_path) ?? null
        : null,
      checkinDate: item.checkin_date,
      chapters: item.matched_chapters_json,
      chaptersCount: item.matched_chapters_count,
      source: log?.source ?? "in_app",
      translationCode: log?.translation_code ?? "NVT",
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
      commentsCount: commentCountMap.get(item.id) ?? 0,
    };
  });

  return NextResponse.json({
    items,
    nextCursor: hasMore ? pageItems[pageItems.length - 1]?.created_at ?? null : null,
  });
}
