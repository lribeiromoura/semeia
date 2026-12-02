import { BADGE_META, type BadgeCode } from "@/lib/domain/scoring";

interface StreakBadgesProps {
  badges: BadgeCode[];
  compact?: boolean;
}

export function StreakBadges({ badges, compact = false }: StreakBadgesProps) {
  if (badges.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((code) => {
        const meta = BADGE_META[code];
        return (
          <span
            key={code}
            title={meta.description}
            className="inline-flex items-center gap-1 rounded-full border border-streak/30 bg-streak/15 px-2.5 py-0.5 text-xs font-medium text-foreground"
          >
            <span aria-hidden="true">{meta.emoji}</span>
            {!compact ? <span>{meta.label}</span> : null}
          </span>
        );
      })}
    </div>
  );
}
