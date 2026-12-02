import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function ChallengeDetailLoading() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Carregando detalhes do desafio"
    >
      {/* Header Banner */}
      <div className="rounded-3xl border border-border/80 bg-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-14 rounded-full" />
              <Skeleton className="h-5 w-28 rounded-full" />
            </div>
            <Skeleton className="h-7 w-64 max-w-full rounded-lg" />
            <Skeleton className="h-4 w-80 max-w-full rounded-md" />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secondary/45 p-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-1.5">
              <Skeleton className="h-3 w-14 rounded-md" />
              <Skeleton className="h-6 w-12 rounded-md" />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 flex-1 min-w-36 rounded-full" />
          <Skeleton className="h-10 flex-1 min-w-36 rounded-full" />
        </div>
      </div>

      {/* Mobile Tabs Skeleton */}
      <div className="space-y-4 lg:hidden">
        <Skeleton className="h-10 w-full rounded-full" />
        {Array.from({ length: 2 }).map((_, idx) => (
          <Card key={idx}>
            <CardHeader className="pb-3 flex flex-row items-center gap-3">
              <Skeleton className="size-10 rounded-full shrink-0" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-4 w-32 rounded-md" />
                <Skeleton className="h-3 w-44 rounded-md" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Skeleton className="h-4 w-full rounded-md" />
              <Skeleton className="h-4 w-4/5 rounded-md" />
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Desktop 2-Column Skeleton */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(0,680px)_340px] lg:items-start lg:gap-6">
        <section className="space-y-4">
          <Skeleton className="h-4 w-32 rounded-md" />
          {Array.from({ length: 2 }).map((_, idx) => (
            <Card key={idx}>
              <CardHeader className="pb-3 flex flex-row items-center gap-3">
                <Skeleton className="size-10 rounded-full shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-36 rounded-md" />
                  <Skeleton className="h-3 w-48 rounded-md" />
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                <Skeleton className="h-4 w-full rounded-md" />
                <Skeleton className="h-4 w-5/6 rounded-md" />
              </CardContent>
            </Card>
          ))}
        </section>

        <aside className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <Skeleton className="h-5 w-28 rounded-md" />
            </CardHeader>
            <CardContent className="space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-2.5">
                  <Skeleton className="size-8 rounded-full shrink-0" />
                  <Skeleton className="h-4 flex-1 rounded-md" />
                  <Skeleton className="h-4 w-10 rounded-md" />
                </div>
              ))}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
