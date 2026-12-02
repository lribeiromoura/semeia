import { Skeleton } from "@/components/ui/skeleton";

export default function BibleChapterLoading() {
  return (
    <div
      className="space-y-6 pb-16"
      aria-busy="true"
      aria-label="Carregando capítulo bíblico"
    >
      {/* Reader Header Controls */}
      <div className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-2 border-b border-border/70 bg-background/95 px-4 py-3 backdrop-blur-md sm:mx-0 sm:rounded-3xl sm:border">
        <Skeleton className="h-9 w-36 rounded-full" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-full" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
      </div>

      {/* Chapter Content */}
      <article className="mx-auto max-w-[65ch] space-y-6">
        <header className="flex flex-col items-center space-y-2">
          <Skeleton className="h-3.5 w-40 rounded-md" />
          <Skeleton className="h-9 w-48 rounded-lg" />
          <Skeleton className="h-3.5 w-72 max-w-full rounded-md" />
        </header>

        <div className="space-y-3 py-4">
          {Array.from({ length: 10 }).map((_, idx) => (
            <Skeleton
              key={idx}
              className={`h-5 rounded-lg ${idx % 3 === 2 ? "w-4/5" : "w-full"}`}
            />
          ))}
        </div>
      </article>
    </div>
  );
}
