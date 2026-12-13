import { cn } from "@/lib/utils";

// گذار نرم حالت خالی لیست‌ها (specs/microinteractions) — fade + translate
// کوتاه با کلاس globals.css؛ متن و چیدمان هر صفحه همان قبلی می‌ماند و فقط
// این پوسته دور آن می‌نشیند. prefers-reduced-motion در globals.css رعایت می‌شود.
export function EmptyState({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("empty-state-in", className)}>{children}</div>;
}
