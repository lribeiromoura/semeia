import { redirect } from "next/navigation";
import {
  getRequestSupabase,
  getRequestUser,
} from "@/lib/server/request-context";
import {
  getChallengeStatus,
  getCivilDateInTimezone,
} from "@/lib/domain/timezone";
import type { ChallengeSummaryItem } from "@/components/challenge/ChallengeCard";
import { ChallengesListClient } from "./ChallengesListClient";

type RawChallengeFields = Omit<ChallengeSummaryItem, "role" | "status">;

interface ChallengeMembershipJoinRow {
  role: string;
  challenges: RawChallengeFields | RawChallengeFields[] | null;
}

export default async function DesafiosPage() {
  const user = await getRequestUser();
  if (!user) redirect("/login");

  const supabase = await getRequestSupabase();
  const { data: membershipRows } = await supabase
    .from("challenge_members")
    .select(
      "role, challenges!inner(id, title, description, challenge_type, scoring_mode, daily_min_chapters, start_date, end_date, timezone, created_at)"
    )
    .eq("user_id", user.id);

  const now = new Date();
  const enriched: ChallengeSummaryItem[] = (
    (membershipRows ?? []) as unknown as ChallengeMembershipJoinRow[]
  )
    .map((row) => {
      const challenge = Array.isArray(row.challenges)
        ? row.challenges[0]
        : row.challenges;
      if (!challenge) return null;
      const todayInTz = getCivilDateInTimezone(now, challenge.timezone);
      return {
        ...challenge,
        role: row.role || "member",
        status: getChallengeStatus(
          challenge.start_date,
          challenge.end_date,
          todayInTz
        ),
      };
    })
    .filter((item): item is ChallengeSummaryItem => Boolean(item))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return <ChallengesListClient challenges={enriched} />;
}
