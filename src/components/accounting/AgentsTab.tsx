"use client";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/LoadState";
import { formatToman, toFaDigits } from "@/lib/utils";
import type { AgentsData } from "./accountingShared";

export function AgentsTab({ agents, tabLoading }: { agents: AgentsData | null; tabLoading: boolean }) {
  return (
      <Card>
        <CardHeader><CardTitle>گزارش مشاوران — کمیسیون و فروش</CardTitle></CardHeader>
        {tabLoading && !agents ? (
          <PageSkeleton rows={3} />
        ) : agents ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-zinc-500 text-[12px]">
                  <th className="py-2 text-right">مشاور</th>
                  <th className="py-2">قرارداد قطعی</th>
                  <th className="py-2">حجم فروش قطعی</th>
                  <th className="py-2">مجموع کمیسیون</th>
                  <th className="py-2">پرداخت‌شده</th>
                  <th className="py-2">پرداخت‌نشده</th>
                </tr>
              </thead>
              <tbody>
                {agents.users.map((u) => (
                  <tr key={u.id} className="border-b last:border-0">
                    <td className="py-2.5 pr-2 font-medium text-right">{u.name} {u.role === "OWNER" ? "(مدیر)" : ""}</td>
                    <td className="text-center">{toFaDigits(String(u.dealsCompleted))}</td>
                    <td className="text-center">{formatToman(u.saleVolume)}</td>
                    <td className="text-center font-bold">
                      {formatToman(u.commissionTotal)}
                      <span className="block text-[11px] font-normal text-[var(--ink-3)]">
                        کمیسیون {formatToman(u.commissionPart)} · شیرینی {formatToman(u.shiriniPart)}
                      </span>
                    </td>
                    <td className="text-center text-emerald-600">{formatToman(u.commissionPaid)}</td>
                    <td className="text-center">
                      <span className={BigInt(u.commissionUnpaid) > BigInt(0) ? "text-red-600 font-bold" : ""}>{formatToman(u.commissionUnpaid)}</span>
                    </td>
                  </tr>
                ))}
                <tr className="font-bold bg-[var(--paper-2)]">
                  <td className="py-2.5 pr-2 text-right">جمع کل</td>
                  <td className="text-center">{toFaDigits(String(agents.totals.dealsCompleted))}</td>
                  <td className="text-center">{formatToman(agents.totals.saleVolume)}</td>
                  <td className="text-center">
                    {formatToman(agents.totals.commissionTotal)}
                    <span className="block text-[11px] font-normal text-[var(--ink-3)]">
                      کمیسیون {formatToman(agents.totals.commissionPart)} · شیرینی {formatToman(agents.totals.shiriniPart)}
                    </span>
                  </td>
                  <td className="text-center">{formatToman(agents.totals.commissionPaid)}</td>
                  <td className="text-center">{formatToman(agents.totals.commissionUnpaid)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[12px] text-[var(--ink-3)]">
            سهم دفتر: {formatToman(agents.totals.officeTotal)} (کمیسیون {formatToman(agents.totals.officeCommissionTotal)} · شیرینی{" "}
            {formatToman(agents.totals.officeShiriniTotal)}) · تعاون (بیرونی): {formatToman(agents.totals.externalTotal)} (کمیسیون{" "}
            {formatToman(agents.totals.externalCommissionTotal)} · شیرینی {formatToman(agents.totals.externalShiriniTotal)}) · جمع کل درآمد (کمیسیون +{" "}
            شیرینی − تخفیف): {formatToman(agents.totals.commissionGrandTotal)} (کمیسیون {formatToman(agents.totals.grandTotalCommission)} · شیرینی{" "}
            {formatToman(agents.totals.grandTotalShirini)})
          </p>
          </>
        ) : null}
    </Card>
  );
}
