"use client";
import { BedDouble, Home, MapPin, Ruler, StickyNote, User, Wallet } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { MoneyText } from "@/components/ui/MoneyText";
import { DEAL_TYPE_LABELS, PROPERTY_TYPE_LABELS } from "@/lib/constants";
import { formatDate, toFaDigits } from "@/lib/utils";
import type { Customer } from "./customerDetailShared";

export function CustomerPreferencesCard({ c }: { c: Customer }) {
  return (
    <>
      <Card>
        <h3 className="flex items-center gap-2 text-sm font-semibold mb-3">
          <Home className="h-4 w-4 text-zinc-500" /> خواسته‌ها و ترجیحات
        </h3>
        <dl className="space-y-2.5 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="flex shrink-0 items-center gap-1.5 text-zinc-500"><Wallet className="h-3.5 w-3.5" /> نوع معامله</dt>
            <dd className="font-medium min-w-0 break-words">{c.preferredDealType ? (DEAL_TYPE_LABELS[c.preferredDealType] ?? c.preferredDealType) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="flex shrink-0 items-center gap-1.5 text-zinc-500"><Home className="h-3.5 w-3.5" /> نوع ملک</dt>
            <dd className="font-medium min-w-0 break-words">{c.preferredType ? (PROPERTY_TYPE_LABELS[c.preferredType] ?? c.preferredType) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="flex shrink-0 items-center gap-1.5 text-zinc-500"><MapPin className="h-3.5 w-3.5" /> مناطق</dt>
            <dd className="font-medium flex min-w-0 flex-wrap gap-1 justify-end">{(c.preferredAreas as string[] ?? []).length > 0 ? (c.preferredAreas as string[]).map((a: string) => <span key={a} className="rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-2 py-0.5 text-[11px]">{a}</span>) : (c.preferredArea ? <span>{c.preferredArea}</span> : "—")}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="flex shrink-0 items-center gap-1.5 text-zinc-500"><BedDouble className="h-3.5 w-3.5" /> خواب</dt>
            <dd className="font-medium min-w-0 break-words">{c.preferredBeds != null ? `${toFaDigits(String(c.preferredBeds))} خواب` : "—"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="flex shrink-0 items-center gap-1.5 text-zinc-500"><Ruler className="h-3.5 w-3.5" /> متراژ</dt>
            <dd className="font-medium min-w-0 break-words" dir="ltr">
              {c.preferredSizeMin != null || c.preferredSizeMax != null
                ? `${c.preferredSizeMin != null ? toFaDigits(String(c.preferredSizeMin)) : "—"} – ${c.preferredSizeMax != null ? toFaDigits(String(c.preferredSizeMax)) : "—"} متر`
                : "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="flex shrink-0 items-center gap-1.5 text-zinc-500"><Wallet className="h-3.5 w-3.5" /> بودجه</dt>
            <dd className="font-medium text-start min-w-0 break-words" dir="ltr">
              {c.preferredDealType === "RENT" ? (
                c.budgetMax || (c as { budgetMaxMonthly?: string | null }).budgetMaxMonthly ? (
                  <span className="text-end" dir="rtl">
                    ودیعه {c.budgetMax ? <MoneyText value={c.budgetMax} /> : "—"}
                    {" · "}
                    اجاره {(c as { budgetMaxMonthly?: string | null }).budgetMaxMonthly ? <MoneyText value={(c as { budgetMaxMonthly?: string | null }).budgetMaxMonthly} /> : "—"}
                  </span>
                ) : "—"
              ) : c.budgetMin || c.budgetMax ? (
                <>
                  {c.budgetMin ? <MoneyText value={c.budgetMin} bare /> : "—"} تا {c.budgetMax ? <MoneyText value={c.budgetMax} /> : "—"}
                </>
              ) : "—"}
            </dd>
          </div>
        </dl>
      </Card>

      {(c.description as string) && (
        <Card>
          <h3 className="flex items-center gap-2 text-sm font-semibold mb-2">
            <StickyNote className="h-4 w-4 text-zinc-500" /> توضیحات
          </h3>
          <p className="text-sm leading-6 text-zinc-700 whitespace-pre-wrap">{c.description as string}</p>
        </Card>
      )}

      {c.notes && (
        <Card>
          <h3 className="flex items-center gap-2 text-sm font-semibold mb-2">
            <StickyNote className="h-4 w-4 text-zinc-500" /> یادداشت
          </h3>
          <p className="text-sm leading-6 text-zinc-700 whitespace-pre-wrap">{c.notes}</p>
        </Card>
      )}

      <Card>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-2"><dt className="text-zinc-500 flex shrink-0 items-center gap-1.5"><User className="h-3.5 w-3.5" /> مشاور</dt><dd className="font-medium min-w-0 break-words">{c.assignedAgent?.name ?? "—"}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-zinc-500 shrink-0">تاریخ ثبت</dt><dd className="min-w-0 break-words">{formatDate(c.createdAt)}</dd></div>
        </dl>
      </Card>
    </>
  );
}
