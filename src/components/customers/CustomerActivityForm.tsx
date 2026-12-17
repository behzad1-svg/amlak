"use client";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DateText } from "@/components/ui/DateText";
import { Input, Select } from "@/components/ui/Input";
import { QUICK_CALLS, isoInDays, type Customer } from "./customerDetailShared";

export function CustomerActivityForm({
  c,
  activityType,
  setActivityType,
  activityText,
  setActivityText,
  addActivity,
  savingActivity,
  quickSaving,
  quickCall,
}: {
  c: Customer;
  activityType: string;
  setActivityType: (v: string) => void;
  activityText: string;
  setActivityText: (v: string) => void;
  addActivity: () => void;
  savingActivity: boolean;
  quickSaving: string | null;
  quickCall: (q: (typeof QUICK_CALLS)[number]) => void;
}) {
  return (
    <Card>
      <h3 className="font-semibold mb-3 flex items-center gap-2"><Plus className="h-4 w-4" /> ثبت فعالیت / یادداشت</h3>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select value={activityType} onChange={(e) => setActivityType(e.target.value)} className="w-full sm:w-36 sm:shrink-0">
          <option value="NOTE">یادداشت</option>
          <option value="CALL">تماس</option>
          <option value="MESSAGE">پیام</option>
          <option value="MEETING">جلسه</option>
          <option value="VIEWING_DONE">بازدید</option>
          <option value="APPRAISAL">کارشناسی</option>
          <option value="OTHER">سایر</option>
        </Select>
        <Input
          value={activityText}
          onChange={(e) => setActivityText(e.target.value)}
          placeholder="چی شد؟ چی گفتی؟ نتیجه چی بود..."
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), addActivity())}
          className="flex-1"
        />
        <Button onClick={addActivity} disabled={savingActivity || !activityText.trim()} className="w-full sm:w-auto">ثبت</Button>
      </div>
      {c.stage !== "WON" && c.stage !== "FAILED" && c.stage !== "LOST" && (
        <div className="mt-3 border-t border-[var(--line)] pt-3">
          <div className="mb-2 text-[12px] font-bold text-[var(--ink-2)]">نتیجه تماس — ثبت سریع</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {QUICK_CALLS.map((q) => (
              <button
                key={q.key}
                type="button"
                disabled={quickSaving !== null}
                onClick={() => quickCall(q)}
                className="rounded-[12px] border border-[var(--line)] bg-white px-2 py-2 text-start hover:bg-[var(--paper-2)] disabled:opacity-50"
              >
                <span className="block text-[13px] font-bold">{q.label}{quickSaving === q.key ? " ..." : ""}</span>
                <span className="block text-[11px] text-[var(--ink-3)]">پیگیری <DateText value={isoInDays(q.days)} /></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
