import { Users } from "lucide-react";
import { Progress } from "@/components/ui/progress";

interface CollectiveGoalBarProps {
  currentChapters: number;
  targetChapters: number;
  percent: number;
}

export function CollectiveGoalBar({
  currentChapters,
  targetChapters,
  percent,
}: CollectiveGoalBarProps) {
  return (
    <div className="space-y-2 rounded-3xl border border-primary/20 bg-accent/35 p-4">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <Users className="size-4 text-primary" />
          Meta coletiva do grupo
        </span>
        <span className="font-semibold tabular-nums text-primary">
          {percent}%
        </span>
      </div>
      <Progress value={percent} className="h-2.5" />
      <p className="text-xs text-muted-foreground tabular-nums">
        <strong>{currentChapters}</strong> de <strong>{targetChapters}</strong>{" "}
        capítulos lidos juntos
      </p>
    </div>
  );
}
