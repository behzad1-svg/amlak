"use client";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { convertEventDigitsToFa, NumberInput } from "@/components/ui/Input";
import { PageSkeleton } from "@/components/ui/LoadState";
import { formatDate, formatToman, toEnDigits, toFaDigits } from "@/lib/utils";
import type { CashboxEntry } from "./accountingShared";

export function CashboxTab({
  cashbox,
  tabLoading,
  entryType,
  setEntryType,
  entryAmount,
  setEntryAmount,
  entryTitle,
  setEntryTitle,
  entryDate,
  setEntryDate,
  entryDateError,
  setEntryDateError,
  entryNote,
  setEntryNote,
  savingEntry,
  submitEntry,
  loadMoreCashbox,
  cashboxLoadingMore,
}: {
  cashbox: { entries: CashboxEntry[]; balance: string; total?: number; truncated?: boolean } | null;
  tabLoading: boolean;
  entryType: "IN" | "OUT";
  setEntryType: (v: "IN" | "OUT") => void;
  entryAmount: string;
  setEntryAmount: (v: string) => void;
  entryTitle: string;
  setEntryTitle: (v: string) => void;
  entryDate: string;
  setEntryDate: (v: string) => void;
  entryDateError: string;
  setEntryDateError: (v: string) => void;
  entryNote: string;
  setEntryNote: (v: string) => void;
  savingEntry: boolean;
  submitEntry: (e: React.FormEvent) => void;
  loadMoreCashbox: () => Promise<void>;
  cashboxLoadingMore: boolean;
}) {
  return (
      <>
        <Card>
          <CardHeader><CardTitle>ثبت ورودی / خروجی صندوق</CardTitle></CardHeader>
          <form onSubmit={submitEntry} className="space-y-3">
            <div className="flex gap-2">
              <Button type="button" size="sm" variant={entryType === "IN" ? "primary" : "outline"} onClick={() => setEntryType("IN")}>
                ورودی
              </Button>
              <Button type="button" size="sm" variant={entryType === "OUT" ? "primary" : "outline"} onClick={() => setEntryType("OUT")}>
                خروجی
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-[13px]">
                مبلغ (تومان)
                <NumberInput
                  className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(e.target.value)}
                  placeholder="مثلاً ۵۰۰۰۰۰۰"
                  required
                />
              </label>
              <label className="block text-[13px]">
                عنوان
                <input
                  className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                  value={entryTitle}
                  onChange={(e) => setEntryTitle(convertEventDigitsToFa(e.target))}
                  placeholder="مثلاً دریافت کمیسیون معامله…"
                  required
                />
              </label>
              <label className="block text-[13px]">
                تاریخ (اختیاری — پیش‌فرض امروز)
                <input
                  className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                  inputMode="numeric"
                  dir="ltr"
                  value={toFaDigits(entryDate)}
                  onChange={(e) => {
                    setEntryDate(toEnDigits(e.target.value).replace(/[^0-9/]/g, ""));
                    setEntryDateError("");
                  }}
                  placeholder="۱۴۰۵/۰۸/۲۵"
                />
                {entryDateError && <span className="mt-1 block text-[12px] text-red-600">{entryDateError}</span>}
              </label>
            </div>
            <label className="block text-[13px]">
              توضیح (اختیاری)
              <input
                className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                value={entryNote}
                onChange={(e) => setEntryNote(convertEventDigitsToFa(e.target))}
              />
            </label>
            <Button type="submit" disabled={savingEntry}>
              {savingEntry ? "در حال ثبت…" : "ثبت در صندوق"}
            </Button>
          </form>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>گردش صندوق {cashbox ? `— موجودی: ${formatToman(cashbox.balance)}` : ""}</CardTitle>
          </CardHeader>
          {tabLoading && !cashbox ? (
            <PageSkeleton rows={3} />
          ) : cashbox && cashbox.entries.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-zinc-500 text-[12px]">
                    <th className="py-2 text-right">بابت</th>
                    <th className="py-2 text-right">معامله</th>
                    <th className="py-2 text-right">مبدا / مقصد</th>
                    <th className="py-2">نوع</th>
                    <th className="py-2">مبلغ</th>
                    <th className="py-2">تاریخ</th>
                    <th className="py-2 text-right">ثبت‌کننده</th>
                  </tr>
                </thead>
                <tbody>
                  {cashbox.entries.map((e) => (
                    <tr key={e.id} className="border-b last:border-0">
                      <td className="py-2.5 pl-2 text-right">
                        <div className="font-medium">{e.purpose}</div>
                        {e.note && <div className="text-[12px] text-[var(--ink-3)]">{e.note}</div>}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        {e.dealTitle ? (
                          <div>{e.dealCode ? `${toFaDigits(e.dealCode)} — ` : ""}{e.dealTitle}</div>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        {e.personName ?? <span className="text-zinc-400">—</span>}
                      </td>
                      <td className="py-2.5 text-center">
                        <span className={e.type === "IN" ? "text-emerald-600 font-bold" : "text-red-600 font-bold"}>
                          {e.type === "IN" ? "ورودی" : "خروجی"}
                        </span>
                      </td>
                      <td className="py-2.5 text-center font-bold">{formatToman(e.amount)}</td>
                      <td className="py-2.5 text-center">{formatDate(e.occurredAt)}</td>
                      <td className="py-2.5 text-right">{e.createdBy.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-[var(--ink-3)]">هنوز ورودی یا خروجی‌ای در صندوق ثبت نشده است — صندوق از صفر شروع می‌شود.</p>
          )}
          {cashbox?.truncated && (
            <div className="mt-3 flex justify-center">
              <Button variant="outline" size="sm" onClick={() => void loadMoreCashbox()} disabled={cashboxLoadingMore}>
                {cashboxLoadingMore
                  ? "در حال بارگذاری…"
                  : `نمایش بیشتر (${toFaDigits(String(cashbox.entries.length))} از ${toFaDigits(String(cashbox.total ?? cashbox.entries.length))})`}
              </Button>
            </div>
          )}
        </Card>
      </>
  );
}
