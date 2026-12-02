import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminApprovalsLoading() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Carregando aprovações"
    >
      <header className="space-y-2">
        <Skeleton className="h-6 w-48 rounded-full" />
        <Skeleton className="h-7 w-56 rounded-lg" />
        <Skeleton className="h-4 w-80 max-w-full rounded-md" />
      </header>

      <Skeleton className="h-10 w-full rounded-full" />

      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx}>
            <CardHeader className="pb-2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-40 rounded-md" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
              <Skeleton className="h-4 w-56 rounded-md" />
            </CardHeader>
            <CardContent className="flex gap-2">
              <Skeleton className="h-9 w-28 rounded-full" />
              <Skeleton className="h-9 w-28 rounded-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
