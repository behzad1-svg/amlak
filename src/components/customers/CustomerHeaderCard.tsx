"use client";
import { AlertTriangle, Check, Phone, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import {
  CUSTOMER_SOURCE_LABELS,
  CUSTOMER_STAGE_LABELS,
  CUSTOMER_TYPE_BADGE,
  CUSTOMER_TYPE_LABELS,
  LOST_REASON_LABELS,
  TEMPERATURE_COLORS,
  TEMPERATURE_LABELS,
} from "@/lib/constants";
import { toFaDigits } from "@/lib/utils";
import type { Customer } from "./customerDetailShared";

export function CustomerHeaderCard({ c, stageColor }: { c: Customer; stageColor: string }) {
  return (
    <Card>
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--pomegranate)] text-lg font-bold text-white">
          {c.name.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-bold leading-tight truncate">{c.name}</h2>
          <a href={`tel:${c.phone}`} dir="ltr" className="mt-1 flex items-center gap-1.5 text-sm text-zinc-600 hover:text-[var(--pomegranate)]">
            <Phone className="h-4 w-4 shrink-0" /> {toFaDigits(c.phone)}
          </a>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge className={stageColor}>{CUSTOMER_STAGE_LABELS[c.stage] ?? c.stage}</Badge>
            <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium">
              <span className={`h-2 w-2 rounded-full ${TEMPERATURE_COLORS[c.temperature] ?? "bg-zinc-300"}`} />
              {TEMPERATURE_LABELS[c.temperature] ?? c.temperature}
            </span>
            <Badge className={CUSTOMER_TYPE_BADGE[c.type] ?? ""}>{CUSTOMER_TYPE_LABELS[c.type] ?? c.type}</Badge>
            {c.source && <Badge className="border-zinc-200 bg-white">{CUSTOMER_SOURCE_LABELS[c.source] ?? c.source}</Badge>}
          </div>
          {(c.tags as string[] ?? []).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {(c.tags as string[]).map((t: string) => (
                <span key={t} className="rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-2 py-0.5 text-[11px] text-[var(--ink-2)]">{t}</span>
              ))}
            </div>
          )}
        </div>
      </div>
      {c.stage === "WON" && <div className="mt-3 flex items-center gap-1.5 rounded-[12px] border border-[var(--sea)] bg-[var(--sea-soft)] px-3 py-2.5 text-sm font-medium text-[var(--sea)]"><Check className="h-4 w-4 shrink-0" /> موفق — معامله به سرانجام رسید</div>}
      {c.stage === "FAILED" && <div className="mt-3 flex items-center gap-1.5 rounded-[12px] border border-[var(--pomegranate-line)] bg-[var(--pomegranate-soft)] px-3 py-2.5 text-sm"><X className="h-4 w-4 shrink-0 text-[var(--pomegranate)]" /><span className="font-medium text-[var(--pomegranate)]">ناموفق</span>{c.lostReasonDetail ? <span className="text-[var(--pomegranate)]"> — {c.lostReasonDetail as string}</span> : null}</div>}
      {c.needsManagerReview && (
        <div className="mt-4 flex gap-2 rounded-[12px] border border-[var(--amber-line)] bg-[var(--amber-soft)] px-3 py-2.5 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--amber)] mt-0.5" />
          <div>
            <span className="font-medium text-[var(--amber)]">نیاز به بررسی مدیر</span>
            {c.managerReviewReason && <p className="mt-1 text-[var(--amber)]">{c.managerReviewReason}</p>}
          </div>
        </div>
      )}
      {c.stage === "LOST" && (
        <div className="mt-3 rounded-[12px] border border-[var(--pomegranate-line)] bg-[var(--pomegranate-soft)] px-3 py-2.5 text-sm">
          <span className="font-medium text-[var(--pomegranate)]">بایگانی</span>
          <span className="text-[var(--pomegranate)]"> — {LOST_REASON_LABELS[c.lostReasonCategory as string] ?? c.lostReasonCategory} {c.lostReasonDetail ? `— ${c.lostReasonDetail as string}` : ""}</span>
        </div>
      )}
    </Card>
  );
}
