// نقد ۱ و ۹ — اسکلت بارگذاری؛ بارگذاری هرگز شبیه «خالی» نیست.
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-[12px] bg-[var(--paper-3)] ${className}`} aria-hidden="true" />;
}

export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-[1120px]" aria-label="در حال بارگذاری">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-24 w-full" />
      ))}
    </div>
  );
}

// اسکلت هم‌شکل لیست (specs/microinteractions) — ردیف‌هایی شبیه لیست واقعی
// (دایره آواتار + دو خط عنوان/زیرعنوان + برچسب) تا هنگام آمدن داده صفحه نپرد.
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-label="در حال بارگذاری">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-[12px] border border-[var(--line)] bg-white px-3 py-3" aria-hidden="true">
          <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}
