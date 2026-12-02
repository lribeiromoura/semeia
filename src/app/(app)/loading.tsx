import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function HomeLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando início">
      <header className="space-y-2">
        <Skeleton className="h-4 w-24 rounded-md" />
        <Skeleton className="h-7 w-44 rounded-lg" />
      </header>

      {/* Personal Stats Summary */}
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx} className="p-4 flex flex-col items-center gap-2">
            <Skeleton className="h-3 w-14 rounded-md" />
            <Skeleton className="h-7 w-12 rounded-lg" />
            <Skeleton className="h-3 w-16 rounded-md" />
          </Card>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Skeleton className="h-11 w-full rounded-full" />
        <Skeleton className="h-11 w-full rounded-full" />
      </div>

      {/* Active Challenges */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-40 rounded-md" />
          <Skeleton className="h-7 w-20 rounded-full" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-3xl border border-border/80 bg-card p-4"
            >
              <div className="space-y-2 flex-1">
                <Skeleton className="h-4 w-48 rounded-md" />
                <Skeleton className="h-3 w-28 rounded-md" />
              </div>
              <Skeleton className="h-6 w-20 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      </section>

      {/* Reading History */}
      <section className="space-y-3">
        <Skeleton className="h-5 w-48 rounded-md" />
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3"
            >
              <Skeleton className="h-4 w-40 rounded-md" />
              <Skeleton className="h-5 w-12 rounded-full" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
