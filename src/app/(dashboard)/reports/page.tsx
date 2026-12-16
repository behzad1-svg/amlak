"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { DateText } from "@/components/ui/DateText";
import { PageError, PageSkeleton } from "@/components/ui/LoadState";
import { useRole } from "@/hooks/useRole";
import { apiJson, errorMessage } from "@/lib/api";
import { toFaDigits } from "@/lib/utils";

type PerfRow = {
  id: string;
  name: string;
  role: string;
  active: boolean;
  files: number;
  appraisals: number;
  advertised: number;
  sessionCards: number;
  fileFindings: number;
  viewings: number;
  deals: number;
  overdue: number;
};

/** یک ردیفِ قابل بازکردن زیر عدد هر ستون — کد + عنوان + تاریخ، با لینک. */
type ReportItem = {
  agentId: string;
  id: string;
  code: string | null;
  title: string | null;
  date: string | null;
  href: string;
};

type MetricKey = "files" | "appraisals" | "advertised" | "sessionCards" | "fileFindings" | "viewings" | "deals" | "overdue";

const METRIC_EXPAND_TITLE: Record<MetricKey, string> = {
  files: "فایل‌های ثبت‌شده در این بازه:",
  appraisals: "فایل‌های کارشناسی‌شده در این بازه:",
  advertised: "فایل‌های آگهی‌شده در این بازه:",
  sessionCards: "کارت‌های جلسهٔ ثبت‌شده در این بازه:",
  fileFindings: "مشتری‌های فایل‌یابی در این بازه:",
  viewings: "بازدیدها در این بازه:",
  deals: "قراردادهای قطعی در این بازه:",
  overdue: "پیگیری‌های عقب‌افتادهٔ امروز:",
};

type PerfData = {
  range: number;
  since: string;
  users: PerfRow[];
  totals: { files: number; appraisals: number; advertised: number; sessionCards: number; fileFindings: number; viewings: number; deals: number; overdue: number };
  /** فایل‌های آگهی‌شده در بازه — برای بازکردن لیست هر مشاور (کد + عنوان + تاریخ) */
  advertisedItems: { agentId: string; propertyId: string | null; code: string | null; title: string | null; date: string }[];
  fileItems: ReportItem[];
  appraisalItems: ReportItem[];
  sessionCardItems: ReportItem[];
  fileFindingItems: ReportItem[];
  viewingItems: ReportItem[];
  dealItems: ReportItem[];
  overdueItems: ReportItem[];
};

/** لیست موارد هر ستون از روی دادهٔ گزارش — «آگهی» شکل قدیمی خودش را دارد و اینجا یک‌شکل می‌شود. */
function itemsForMetric(d: PerfData, metric: MetricKey): ReportItem[] {
  switch (metric) {
    case "files": return d.fileItems ?? [];
    case "appraisals": return d.appraisalItems ?? [];
    case "advertised":
      return (d.advertisedItems ?? []).map((it) => ({
        agentId: it.agentId,
        id: it.propertyId ?? "",
        code: it.code,
        title: it.title,
        date: it.date,
        href: it.propertyId ? `/properties/${it.propertyId}` : "",
      }));
    case "sessionCards": return d.sessionCardItems ?? [];
    case "fileFindings": return d.fileFindingItems ?? [];
    case "viewings": return d.viewingItems ?? [];
    case "deals": return d.dealItems ?? [];
    case "overdue": return d.overdueItems ?? [];
  }
}

/** سلول عدد یک ستون — اگر عدد بیشتر از صفر باشد، با زدن رویش لیست موارد همان مشاور باز می‌شود. */
function MetricCell({
  value,
  metric,
  agentId,
  expanded,
  onToggle,
  className,
}: {
  value: number;
  metric: MetricKey;
  agentId: string;
  expanded: { metric: MetricKey; agentId: string } | null;
  onToggle: (metric: MetricKey, agentId: string) => void;
  className?: string;
}) {
  const open = expanded?.metric === metric && expanded?.agentId === agentId;
  return (
    <td className={`px-2 text-center whitespace-nowrap tabular-nums ${className ?? ""}`}>
      {value > 0 ? (
        <button
          type="button"
          onClick={() => onToggle(metric, agentId)}
          aria-expanded={open}
          title="نمایش موارد"
          className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-4 hover:opacity-80"
        >
          {metric === "overdue" && (
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[var(--pomegranate)]" />
          )}
          {toFaDigits(String(value))} {open ? <ChevronUp className="size-4 shrink-0" /> : <ChevronDown className="size-4 shrink-0" />}
        </button>
      ) : (
        toFaDigits("0")
      )}
    </td>
  );
}

const METRICS = [
  { key: "files" as const, label: "فایل ثبت‌شده", color: "bg-[var(--sea)]" },
  { key: "appraisals" as const, label: "کارشناسی", color: "bg-[var(--sea)]" },
  { key: "advertised" as const, label: "آگهی", color: "bg-[var(--sea)]" },
  { key: "sessionCards" as const, label: "کارت جلسه", color: "bg-[var(--sea)]" },
  { key: "fileFindings" as const, label: "فایل‌یابی", color: "bg-[var(--sea)]" },
  { key: "viewings" as const, label: "بازدید", color: "bg-[var(--sea)]" },
  { key: "deals" as const, label: "قرارداد", color: "bg-[var(--pomegranate)]" },
] as const;

// پله‌های عرض نوار پیشرفت (۵٪) — کلاس‌ها به‌صورت literal آمده‌اند تا Tailwind آن‌ها را بسازد؛
// جایگزین style={{ width }} شد تا style-src-attr از CSP حذف شود.
const BAR_WIDTH_STEPS = ["w-0", "w-[5%]", "w-[10%]", "w-[15%]", "w-[20%]", "w-[25%]", "w-[30%]", "w-[35%]", "w-[40%]", "w-[45%]", "w-[50%]", "w-[55%]", "w-[60%]", "w-[65%]", "w-[70%]", "w-[75%]", "w-[80%]", "w-[85%]", "w-[90%]", "w-[95%]", "w-full"];

function barWidthClass(value: number, max: number): string {
  const pct = (value / max) * 100;
  const step = value > 0 ? Math.max(1, Math.round(pct / 5)) : 0;
  return BAR_WIDTH_STEPS[Math.min(20, step)];
}

function BarChart({ title, rows, valueKey, color }: { title: string; rows: PerfRow[]; valueKey: (typeof METRICS)[number]["key"]; color: string }) {
  const sorted = [...rows].sort((a, b) => b[valueKey] - a[valueKey]);
  const max = Math.max(1, ...sorted.map((r) => r[valueKey]));
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      {sorted.length === 0 || sorted.every((r) => r[valueKey] === 0) ? (
        <p className="text-sm text-[var(--ink-3)]">در این بازه موردی ثبت نشده است.</p>
      ) : (
        <div className="space-y-2.5">
          {sorted.map((r) => (
            <div key={r.id} className="flex items-center gap-2 text-[13px]">
              <span className="w-28 shrink-0 truncate font-medium">{r.name}{r.role === "OWNER" ? " (مدیر)" : ""}{r.active === false ? " (غیرفعال)" : ""}</span>
              <div className="h-5 flex-1 overflow-hidden rounded-full bg-[var(--paper-2)]">
                <div className={`h-full rounded-full ${color} ${barWidthClass(r[valueKey], max)}`} />
              </div>
              <span className="w-8 shrink-0 text-end font-bold tabular-nums">{toFaDigits(String(r[valueKey]))}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function ReportsPage() {
  const { isOwner, loading: roleLoading } = useRole();
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<PerfData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** ستون و مشاوری که لیست مواردش باز است (فقط یکی هم‌زمان) */
  const [expanded, setExpanded] = useState<{ metric: MetricKey; agentId: string } | null>(null);
  const toggleExpanded = (metric: MetricKey, agentId: string) =>
    setExpanded((cur) => (cur?.metric === metric && cur?.agentId === agentId ? null : { metric, agentId }));

  const load = useCallback(async (r: number) => {
    setLoading(true);
    setLoadError(null);
    try {
      const d = await apiJson<PerfData>(`/api/reports/performance?range=${r}`);
      setData(d);
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch the report only after the role is known — otherwise every visit
  // would fire an extra request.
  useEffect(() => {
    if (roleLoading) return;
    void (async () => {
      await load(range);
    })();
  }, [range, roleLoading, load]);

  if (roleLoading) return <PageSkeleton rows={4} />;
  if (loading) return <PageSkeleton rows={4} />;
  if (loadError || !data) return <PageError message={loadError ?? "داده بارگذاری نشد."} onRetry={() => load(range)} />;

  const t = data.totals;
  return (
    <div>
      <Header
        title="گزارش عملکرد"
        subtitle={isOwner ? `عملکرد مشاوران در ${toFaDigits(String(data.range))} روز گذشته — به تفکیک هر مشاور` : `عملکرد شما در ${toFaDigits(String(data.range))} روز گذشته`}
        action={
          <div className="flex gap-2">
            {([7, 30, 90] as const).map((r) => (
              <Button key={r} size="sm" variant={range === r ? "primary" : "outline"} onClick={() => setRange(r)}>
                {toFaDigits(String(r))} روز
              </Button>
            ))}
          </div>
        }
      />
      <div className="p-4 sm:p-6 space-y-6 max-w-[1200px]">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {([
            ["فایل ثبت‌شده", t.files],
            ["کارشناسی", t.appraisals],
            ["آگهی", t.advertised],
            ["کارت جلسه", t.sessionCards],
            ["فایل‌یابی", t.fileFindings],
            ["بازدید", t.viewings],
            ["قرارداد", t.deals],
            ["پیگیری عقب‌افتاده", t.overdue],
          ] as const).map(([label, n]) => {
            const isOverdue = label === "پیگیری عقب‌افتاده";
            const overdueActive = isOverdue && n > 0;
            return (
              <div key={label} className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
                <div className={`flex items-center gap-1.5 text-[11px] ${overdueActive ? "font-medium text-[var(--pomegranate)]" : "text-[var(--ink-3)]"}`}>
                  {overdueActive && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[var(--pomegranate)]" />}
                  {label}
                </div>
                <div className={`text-[20px] font-extrabold tabular-nums ${overdueActive ? "text-[var(--pomegranate)]" : ""}`}>{toFaDigits(String(n))}</div>
              </div>
            );
          })}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {METRICS.map((m) => (
            <BarChart key={m.key} title={m.label} rows={data.users} valueKey={m.key} color={m.color} />
          ))}
        </div>

        <Card>
          <CardHeader><CardTitle>جزئیات به تفکیک مشاور</CardTitle></CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b whitespace-nowrap text-[var(--ink-3)] text-[12px]">
                  <th className="py-2 ps-2 text-start">مشاور</th>
                  <th className="px-2 py-2">فایل ثبت‌شده</th>
                  <th className="px-2 py-2">کارشناسی</th>
                  <th className="px-2 py-2">آگهی</th>
                  <th className="px-2 py-2">کارت جلسه</th>
                  <th className="px-2 py-2">فایل‌یابی</th>
                  <th className="px-2 py-2">بازدید</th>
                  <th className="px-2 py-2">قرارداد</th>
                  <th className="px-2 py-2">پیگیری عقب‌افتاده</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <Fragment key={u.id}>
                    <tr className="border-b last:border-0">
                      <td className="py-2.5 pe-2 font-medium whitespace-nowrap text-start">{u.name} {u.role === "OWNER" ? "(مدیر)" : ""}{u.active === false ? " (غیرفعال)" : ""}</td>
                      <MetricCell value={u.files} metric="files" agentId={u.id} expanded={expanded} onToggle={toggleExpanded} />
                      <MetricCell value={u.appraisals} metric="appraisals" agentId={u.id} expanded={expanded} onToggle={toggleExpanded} className="font-bold text-[var(--sea)]" />
                      <MetricCell value={u.advertised} metric="advertised" agentId={u.id} expanded={expanded} onToggle={toggleExpanded} className="font-bold text-[var(--sea)]" />
                      <MetricCell value={u.sessionCards} metric="sessionCards" agentId={u.id} expanded={expanded} onToggle={toggleExpanded} className="font-bold text-[var(--sea)]" />
                      <MetricCell value={u.fileFindings} metric="fileFindings" agentId={u.id} expanded={expanded} onToggle={toggleExpanded} />
                      <MetricCell value={u.viewings} metric="viewings" agentId={u.id} expanded={expanded} onToggle={toggleExpanded} />
                      <MetricCell value={u.deals} metric="deals" agentId={u.id} expanded={expanded} onToggle={toggleExpanded} className="font-bold" />
                      <MetricCell value={u.overdue} metric="overdue" agentId={u.id} expanded={expanded} onToggle={toggleExpanded} className={u.overdue > 0 ? "text-[var(--pomegranate)] font-bold" : ""} />
                    </tr>
                    {expanded?.agentId === u.id && (
                      <tr className="border-b bg-[var(--paper-2)]">
                        <td colSpan={9} className="py-2 pe-2">
                          <div className="text-[12px] font-medium">{METRIC_EXPAND_TITLE[expanded.metric]}</div>
                          {itemsForMetric(data, expanded.metric).filter((it) => it.agentId === u.id).length === 0 ? (
                            <p className="mt-1 text-[12px] text-[var(--ink-3)]">موردی ثبت نشده است.</p>
                          ) : (
                            <ul className="mt-1 space-y-1">
                              {itemsForMetric(data, expanded.metric)
                                .filter((it) => it.agentId === u.id)
                                .map((it, i) => (
                                  <li key={`${it.id}-${it.date ?? ""}-${i}`} className="flex flex-wrap items-center gap-2 text-[13px]">
                                    {expanded.metric === "overdue" && (
                                      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[var(--pomegranate)]" />
                                    )}
                                    <DateText value={it.date} withTime={expanded.metric === "overdue"} />
                                    {it.href ? (
                                      <Link href={it.href} className="font-medium text-[var(--sea)] hover:underline">
                                        {it.code ? `${toFaDigits(it.code)} — ${it.title ?? "بدون عنوان"}` : (it.title ?? "بدون عنوان")}
                                      </Link>
                                    ) : (
                                      <span>{it.title ?? "بدون عنوان"}</span>
                                    )}
                                  </li>
                                ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
                <tr className="font-bold tabular-nums bg-[var(--paper-2)]">
                  <td className="py-2.5 pe-2 text-start">جمع کل</td>
                  <td className="text-center">{toFaDigits(String(t.files))}</td>
                  <td className="text-center">{toFaDigits(String(t.appraisals))}</td>
                  <td className="text-center">{toFaDigits(String(t.advertised))}</td>
                  <td className="text-center">{toFaDigits(String(t.sessionCards))}</td>
                  <td className="text-center">{toFaDigits(String(t.fileFindings))}</td>
                  <td className="text-center">{toFaDigits(String(t.viewings))}</td>
                  <td className="text-center">{toFaDigits(String(t.deals))}</td>
                  <td className="text-center">{toFaDigits(String(t.overdue))}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[12px] text-[var(--ink-3)]">
            «قرارداد» یعنی معامله قطعی‌شده؛ «بازدید» بازدیدهای لغونشده در بازه است؛ «پیگیری عقب‌افتاده» وضعیت امروز است، نه مربوط به بازه. «آگهی» تعداد دفعاتی است که مشاور در بازه فایلی را آگهی کرده است (هر فایل در هر روز یک بار). «کارت جلسه» تعداد کارت‌های جلسه‌ای است که مشاور در بازه ثبت کرده است (به نام سازندهٔ کارت). روی عدد هر ستون بزنید تا موارد همان مشاور دیده شود — برای «پیگیری عقب‌افتاده»، پیگیری‌های عقب‌افتادهٔ امروز همان مشاور با تاریخ سررسید نشان داده می‌شود.
          </p>
        </Card>
      </div>
    </div>
  );
}
