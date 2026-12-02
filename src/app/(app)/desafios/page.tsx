import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getChallengeStatus,
  getCivilDateInTimezone,
} from "@/lib/domain/timezone";
import type { ChallengeRow } from "@/lib/supabase/database.types";
import { ChallengesListClient } from "./ChallengesListClient";

export default async function DesafiosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("challenge_members")
    .select("challenge_id, role")
    .eq("user_id", user.id);

  const ids = (memberships ?? []).map((m) => m.challenge_id);
  const roleMap = new Map(
    (memberships ?? []).map((m) => [m.challenge_id, m.role])
  );

  const { data: challenges } =
    ids.length > 0
      ? await supabase
          .from("challenges")
          .select("*")
          .in("id", ids)
          .order("created_at", { ascending: false })
      : { data: [] };

  const enriched = ((challenges ?? []) as ChallengeRow[]).map((c) => {
    const todayInTz = getCivilDateInTimezone(new Date(), c.timezone);
    return {
      ...c,
      role: roleMap.get(c.id) ?? "member",
      status: getChallengeStatus(c.start_date, c.end_date, todayInTz),
    };
  });

  return <ChallengesListClient challenges={enriched} />;
}
