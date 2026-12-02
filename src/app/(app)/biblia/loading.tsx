import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function BibliaLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando Bíblia">
      <header className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-24 rounded-lg" />
          <Skeleton className="h-4 w-44 rounded-md" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </header>

      <Card className="border-primary/20 bg-accent/20">
        <CardHeader className="pb-3 space-y-2">
          <Skeleton className="h-4 w-44 rounded-md" />
          <Skeleton className="h-6 w-32 rounded-md" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-10 w-40 rounded-full" />
        </CardContent>
      </Card>

      <section className="space-y-3">
        <Skeleton className="h-4 w-40 rounded-md" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Array.from({ length: 12 }).map((_, idx) => (
            <Skeleton key={idx} className="h-10 w-full rounded-2xl" />
          ))}
        </div>
      </section>
    </div>
  );
}
