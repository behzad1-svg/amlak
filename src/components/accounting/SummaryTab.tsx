"use client";
import { formatToman, toFaDigits } from "@/lib/utils";
import type { Summary } from "./accountingShared";

export function SummaryTab({ summary, isOwner }: { summary: Summary; isOwner: boolean }) {
  return (
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {isOwner && (
          <>
            <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
              <div className="text-[11px] text-[var(--ink-3)]">موجودی صندوق</div>
              <div className="text-[20px] font-extrabold">{formatToman(summary.cashboxBalance)}</div>
            </div>
            <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
              <div className="text-[11px] text-[var(--ink-3)]">ورودی صندوق</div>
              <div className="text-[20px] font-extrabold text-emerald-600">{formatToman(summary.cashboxIn)}</div>
            </div>
            <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
              <div className="text-[11px] text-[var(--ink-3)]">خروجی صندوق</div>
              <div className="text-[20px] font-extrabold text-red-600">{formatToman(summary.cashboxOut)}</div>
            </div>
          </>
        )}
        <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
          <div className="text-[11px] text-[var(--ink-3)]">مجموع کمیسیون</div>
          <div className="text-[20px] font-extrabold">{formatToman(summary.commissionTotal)}</div>
        </div>
        {isOwner && summary.shiriniTotal != null && (
          <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
            <div className="text-[11px] text-[var(--ink-3)]">مجموع شیرینی</div>
            <div className="text-[20px] font-extrabold">{formatToman(summary.shiriniTotal)}</div>
          </div>
        )}
        {isOwner && summary.taxTotal != null && (
          <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
            <div className="text-[11px] text-[var(--ink-3)]">مالیات ارزش افزوده</div>
            <div className="text-[20px] font-extrabold">{formatToman(summary.taxTotal)}</div>
          </div>
        )}
        <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
          <div className="text-[11px] text-[var(--ink-3)]">کمیسیون پرداخت‌شده</div>
          <div className="text-[20px] font-extrabold text-emerald-600">{formatToman(summary.commissionPaid)}</div>
        </div>
        <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
          <div className="text-[11px] text-[var(--ink-3)]">کمیسیون پرداخت‌نشده</div>
          <div className="text-[20px] font-extrabold text-red-600">{formatToman(summary.commissionUnpaid)}</div>
          <div className="text-[12px] text-[var(--ink-3)]">{toFaDigits(String(summary.unpaidCount))} مورد در انتظار دریافت</div>
        </div>
        <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
          <div className="text-[11px] text-[var(--ink-3)]">معامله قطعی</div>
          <div className="text-[20px] font-extrabold">{toFaDigits(String(summary.dealsCompleted))}</div>
        </div>
        <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
          <div className="text-[11px] text-[var(--ink-3)]">معامله با کمیسیون</div>
          <div className="text-[20px] font-extrabold">{toFaDigits(String(summary.dealsWithCommission))}</div>
        </div>
        {isOwner && (
          <>
            <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
              <div className="text-[11px] text-[var(--ink-3)]">سهم دفتر</div>
              <div className="text-[20px] font-extrabold">{formatToman(summary.officeTotal)}</div>
              {summary.officeCommissionTotal != null && summary.officeShiriniTotal != null && (
                <div className="text-[12px] text-[var(--ink-3)]">
                  کمیسیون {formatToman(summary.officeCommissionTotal)} · شیرینی {formatToman(summary.officeShiriniTotal)}
                </div>
              )}
            </div>
            <div className="rounded-[12px] border border-[var(--line)] bg-white px-3 py-2">
              <div className="text-[11px] text-[var(--ink-3)]">بدهی به مشاوران</div>
              <div className="text-[20px] font-extrabold text-red-600">{formatToman(summary.debtToAgents)}</div>
              <div className="text-[12px] text-[var(--ink-3)]">سهم‌های تسویه‌نشده</div>
              {summary.debtToAgentsCommission != null && summary.debtToAgentsShirini != null && (
                <div className="text-[12px] text-[var(--ink-3)]">
                  کمیسیون {formatToman(summary.debtToAgentsCommission)} · شیرینی {formatToman(summary.debtToAgentsShirini)}
                </div>
              )}
            </div>
          </>
        )}
      </div>
  );
}
