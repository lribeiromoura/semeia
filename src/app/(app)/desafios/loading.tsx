import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function DesafiosLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando desafios">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-32 rounded-lg" />
          <Skeleton className="h-4 w-56 rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-36 rounded-full" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
      </div>

      {/* Tabs bar */}
      <Skeleton className="h-10 w-full rounded-full" />

      {/* Challenge Cards */}
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx}>
            <CardHeader className="pb-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-14 rounded-full" />
                <Skeleton className="h-5 w-28 rounded-full" />
              </div>
              <Skeleton className="h-5 w-56 rounded-md" />
              <Skeleton className="h-4 w-72 max-w-full rounded-md" />
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-4">
              <Skeleton className="h-3.5 w-24 rounded-md" />
              <Skeleton className="h-3.5 w-24 rounded-md" />
              <Skeleton className="h-3.5 w-32 rounded-md" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
