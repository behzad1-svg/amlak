"use client";
import { ArrowLeftRight, Eye, Pencil, Phone } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { ACTIVITY_TYPE_LABELS } from "@/lib/constants";
import { formatDateTime, toFaDigits } from "@/lib/utils";
import type { Activity } from "./customerDetailShared";

export function CustomerHistoryCard({ activities }: { activities: Activity[] }) {
  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-[14px]">تاریخچه</h3>
        <span className="rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-2 py-0.5 text-[11px] font-bold">{toFaDigits(String(activities.length))} مورد</span>
      </div>
      {activities.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--line-2)] bg-[var(--paper-2)]/60 px-4 py-8 text-center">
          <p className="text-[13px] font-medium text-[var(--ink-2)]">هنوز چیزی ثبت نشده</p>
          <p className="mt-1 text-[12px] text-[var(--ink-3)]">اولین تماس، بازدید یا یادداشت را بالا اضافه کنید</p>
        </div>
      ) : (
        <div className="relative">
          <div className="absolute start-[11px] top-2 bottom-2 w-px bg-[var(--line)]" />
          <div className="space-y-3">
            {activities.map((a) => (
              <div key={a.id} className="relative flex gap-3 ps-1">
                <span className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-white text-[10px] font-bold ${
                  a.type === "STAGE_CHANGE" ? "border-[var(--amber-line)] bg-[var(--amber-soft)] text-[var(--amber)]"
                  : a.type === "CALL" ? "border-[var(--line)] bg-[var(--sea-soft)] text-[var(--sea)]"
                  : a.type === "VIEWING_DONE" ? "border-[var(--line)] bg-[var(--paper-2)] text-[var(--ink-2)]"
                  : "border-[var(--line)] text-[var(--ink-3)]"
                }`}>
                  {a.type === "CALL" ? <Phone className="h-3.5 w-3.5" /> : a.type === "STAGE_CHANGE" ? <ArrowLeftRight className="h-3.5 w-3.5" /> : a.type === "VIEWING_DONE" ? <Eye className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                </span>
                <div className="flex-1 min-w-0 rounded-[12px] border border-[var(--line)] bg-white px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-2 py-0.5 text-[11px] font-bold">{ACTIVITY_TYPE_LABELS[a.type] ?? a.type}</span>
                    <span className="text-[11px] text-[var(--ink-3)]">{a.agent?.name}</span>
                    <span className="ms-auto text-[11px] text-[var(--ink-3)]">{formatDateTime(a.createdAt)}</span>
                  </div>
                  {a.description && <p className="mt-2 text-[13px] leading-6 text-[var(--ink-2)] whitespace-pre-wrap">{a.description}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
