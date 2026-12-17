"use client";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { formatDate, formatToman, toFaDigits } from "@/lib/utils";
import {
  DEAL_STATUS,
  DEAL_TYPE,
  daysSince,
  dealHasIncome,
  dealHasSides,
  dealTotalCommission,
  dealTotalDiscount,
  shiriniParts,
  sideLabels,
  type CommissionDeal,
  type ShareView,
  type Tab,
} from "./accountingShared";

export function CommissionsTab({
  tab,
  commissions,
  unpaid,
  isOwner,
  paidFilter,
  setPaidFilter,
  settlingId,
  toggleSettle,
  openEdit,
  setPreviewDeal,
  taxRate,
  shareSettlingId,
  toggleShareSettle,
}: {
  tab: Tab;
  commissions: CommissionDeal[];
  unpaid: CommissionDeal[];
  isOwner: boolean;
  paidFilter: "all" | "paid" | "unpaid";
  setPaidFilter: (v: "all" | "paid" | "unpaid") => void;
  settlingId: string | null;
  toggleSettle: (deal: CommissionDeal) => void;
  openEdit: (deal: CommissionDeal) => void;
  setPreviewDeal: (deal: CommissionDeal) => void;
  taxRate: number;
  shareSettlingId: string | null;
  toggleShareSettle: (share: ShareView) => void;
}) {
  /** مالیات ارزش افزوده یک معامله = نرخ × کمیسیون کل (ناخالص) — شیرینی و تخفیف در آن نیستند.
   *  نرخ، مهرشدهٔ همان معامله است، وگرنه نرخ جاری (m-16). */
  const taxOf = (d: Pick<CommissionDeal, "commissionToman" | "sellerCommissionToman" | "buyerCommissionToman" | "taxRatePct">): number => {
    return Math.round((Number(dealTotalCommission(d)) * (d.taxRatePct ?? taxRate)) / 100);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tab === "commissions" ? "کمیسیون معامله‌ها" : "پیگیری دریافتی‌ها — کمیسیون‌های پرداخت‌نشده"}</CardTitle>
      </CardHeader>
      {tab === "commissions" && (
        <div className="mb-3 flex flex-wrap gap-2">
          {(
            [
              ["all", "همه"],
              ["paid", "پرداخت‌شده"],
              ["unpaid", "پرداخت‌نشده"],
            ] as const
          ).map(([v, label]) => (
            <Button key={v} size="sm" variant={paidFilter === v ? "primary" : "outline"} onClick={() => setPaidFilter(v)}>
              {label}
            </Button>
          ))}
        </div>
      )}
      {tab === "followups" && unpaid.length === 0 && (
        <p className="text-sm text-[var(--ink-3)]">کمیسیون پرداخت‌نشده‌ای نیست؛ همه دریافت شده‌اند.</p>
      )}
      {(tab === "commissions" ? commissions : unpaid).length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-zinc-500 text-[12px]">
                <th className="py-2 text-right">معامله</th>
                {isOwner && <th className="py-2 text-right">مشاور</th>}
                <th className="py-2">مبلغ معامله</th>
                <th className="py-2">کمیسیون</th>
                {isOwner && <th className="py-2 text-right">سهم‌بندی</th>}
                <th className="py-2">وضعیت</th>
                {tab === "followups" && <th className="py-2">از قرارداد</th>}
                <th className="py-2">تسویه</th>
              </tr>
            </thead>
            <tbody>
              {(tab === "commissions" ? commissions : unpaid).map((d) => (
                <tr key={d.id} className="border-b last:border-0">
                  <td className="py-2.5 pl-2 text-right">
                    <div className="font-medium">{d.property.title}</div>
                    <div className="text-[12px] text-[var(--ink-3)]">
                      {d.customer.name} · {DEAL_TYPE[d.property.dealType] ?? d.property.dealType} · {d.property.region}
                    </div>
                    <div className="text-[12px] text-[var(--ink-3)]">{formatDate(d.contractAt ?? d.createdAt)}</div>
                  </td>
                  {isOwner && <td className="py-2.5 text-right">{d.agent.name}</td>}
                  <td className="py-2.5 text-center">
                    {d.property.dealType === "RENT" ? (
                      <>
                        {formatToman(d.dealDepositToman)}
                        {d.dealMonthlyRentToman && (
                          <span className="block text-[12px] font-normal text-[var(--ink-3)]">
                            اجاره ماهانه {formatToman(d.dealMonthlyRentToman)}
                          </span>
                        )}
                      </>
                    ) : (
                      formatToman(d.dealSalePriceToman)
                    )}
                  </td>
                  <td className="py-2.5 text-center font-bold">
                    {!dealHasIncome(d) ? (
                      <span className="font-normal text-[var(--ink-3)]">تعیین نشده</span>
                    ) : !isOwner ? (
                      <>
                        {d.shares.map((s) => (
                          <span key={s.id ?? s.name} className="block text-[12px] font-normal text-[var(--ink-3)]">
                            سهم من: {toFaDigits(String(s.pct))}٪ کمیسیون · {toFaDigits(String(s.shiriniPct))}٪ شیرینی · {formatToman(s.amount)}
                            <span className="block text-[11px]">
                              کمیسیون {formatToman(s.commissionAmount)} · شیرینی {formatToman(s.shiriniAmount)}
                            </span>
                          </span>
                        ))}
                      </>
                    ) : (
                      <>
                        {formatToman(dealTotalCommission(d))}
                        {dealHasSides(d) ? (
                          <span className="block text-[12px] font-normal text-[var(--ink-3)]">
                            {sideLabels(d.property.dealType).seller} {formatToman(d.sellerCommissionToman)}
                            {" · "}
                            {sideLabels(d.property.dealType).buyer} {formatToman(d.buyerCommissionToman)}
                          </span>
                        ) : (
                          d.commissionPercent != null && (
                            <span className="block text-[12px] font-normal text-[var(--ink-3)]">{toFaDigits(String(d.commissionPercent))}٪</span>
                          )
                        )}
                        {shiriniParts(d, d.property.dealType).length > 0 && (
                          <span className="block text-[12px] font-normal text-[var(--ink-3)]">{shiriniParts(d, d.property.dealType).join(" · ")}</span>
                        )}
                        {dealTotalDiscount(d) > BigInt(0) && (
                          <span className="block text-[12px] font-normal text-[var(--ink-3)]">تخفیف {formatToman(dealTotalDiscount(d))}</span>
                        )}
                        {taxOf(d) > 0 && (
                          <span className="block text-[12px] font-normal text-[var(--ink-3)]">مالیات ({toFaDigits(String(d.taxRatePct ?? taxRate))}٪) {formatToman(taxOf(d))}</span>
                        )}
                      </>
                    )}
                  </td>
                  {isOwner && (
                    <td className="py-2.5 text-right text-[12px]">
                      {!dealHasIncome(d) || d.shares.length === 0 ? (
                        <span className="text-[var(--ink-3)]">—</span>
                      ) : d.shares.some((s) => s.virtual) ? (
                        <span>تقسیم نشده — {d.shares[0]?.name} ۱۰۰٪</span>
                      ) : (
                        <div className="space-y-1">
                          <div>
                            دفتر {toFaDigits(String(d.officePct ?? 0))}٪ کمیسیون
                            {d.officeShiriniPct != null && d.officeShiriniPct !== d.officePct ? ` · ${toFaDigits(String(d.officeShiriniPct))}٪ شیرینی` : ""} · {formatToman(d.officeAmount)}
                            <span className="block text-[11px] text-[var(--ink-3)]">
                              کمیسیون {formatToman(d.officeCommissionAmount)} · شیرینی {formatToman(d.officeShiriniAmount)}
                            </span>
                          </div>
                          {d.shares.map((s) => (
                            <div key={s.id ?? s.name} className="flex items-center justify-between gap-1.5">
                              <span>
                                {s.isExternal ? `تعاون: ${s.name}` : s.name} {toFaDigits(String(s.pct))}٪ کمیسیون · {toFaDigits(String(s.shiriniPct))}٪ شیرینی · {formatToman(s.amount)}
                                <span className="block text-[11px] text-[var(--ink-3)]">
                                  کمیسیون {formatToman(s.commissionAmount)} · شیرینی {formatToman(s.shiriniAmount)}
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-1">
                                <span className={s.settled ? "text-emerald-600 font-bold" : "text-red-600"}>
                                  {s.settled ? "تسویه شد" : "پرداخت‌نشده"}
                                </span>
                                <Button size="sm" variant="outline" disabled={shareSettlingId === s.id} onClick={() => toggleShareSettle(s)}>
                                  {s.settled ? "برگرداندن" : "تسویه"}
                                </Button>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  )}
                  <td className="py-2.5 text-center">{DEAL_STATUS[d.status] ?? d.status}</td>
                  {tab === "followups" && (
                    <td className="py-2.5 text-center">
                      <span className="text-red-600 font-bold">{toFaDigits(String(daysSince(d.contractAt ?? d.createdAt)))} روز</span>
                    </td>
                  )}
                  <td className="py-2.5 text-center">
                    {!dealHasIncome(d) ? (
                      <span className="text-[var(--ink-3)]">—</span>
                    ) : d.commissionPaid ? (
                      <span className="text-emerald-600 font-bold">دریافت شد{isOwner ? ` · ${formatDate(d.commissionPaidAt)}` : ""}</span>
                    ) : (
                      <span className="text-red-600 font-bold">پرداخت‌نشده</span>
                    )}
                    {isOwner && dealHasIncome(d) && (
                      <div className="mt-1">
                        <Button size="sm" variant="outline" disabled={settlingId === d.id} onClick={() => toggleSettle(d)}>
                          {d.commissionPaid ? "برگرداندن" : "دریافت شد"}
                        </Button>
                      </div>
                    )}
                    {isOwner && tab === "commissions" && !dealHasIncome(d) && (
                      <div className="mt-1">
                        <Button size="sm" variant="outline" onClick={() => openEdit(d)}>
                          تعیین کمیسیون
                        </Button>
                      </div>
                    )}
                    {isOwner && tab === "commissions" && dealHasIncome(d) && !d.commissionPaid && (
                      <div className="mt-1">
                        <Button size="sm" variant="outline" onClick={() => openEdit(d)}>
                          ویرایش
                        </Button>
                      </div>
                    )}
                    {isOwner && tab === "commissions" && d.commissionPaid && (
                      <div className="mt-1 text-[11px] text-[var(--ink-3)]">دریافت شده؛ برای تغییر اول دریافت را برگردان</div>
                    )}
                    {isOwner && tab === "commissions" && (
                      <div className="mt-1">
                        <Button size="sm" variant="outline" onClick={() => setPreviewDeal(d)}>
                          جزئیات
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tab === "commissions" && commissions.length === 0 && (
        <p className="text-sm text-[var(--ink-3)]">هنوز معامله‌ای ثبت نشده است.</p>
      )}
      <p className="mt-3 text-[12px] text-[var(--ink-3)]">
        کمیسیون و مالیات هر معامله از هر دو طرف گرفته می‌شود (فروش: فروشنده و خریدار؛ اجاره: مالک و مستاجر) و هر طرف جدا ثبت می‌شود؛
        قیمت، کمیسیون و شیرینی هر معامله را مدیر در همین‌جا نهایی می‌کند؛ تا پیش از تسویه قابل ویرایش است و پس از تسویه قفل می‌شود. سهم‌بندی
        (دفتر، مشاوران و تعاون) روی جمع خالص (کمیسیون دو طرف و شیرینی منهای تخفیف) انجام می‌شود و هر سهم جداگانه تسویه می‌شود؛
        مبلغ هر سهم به کمیسیون و شیرینی تفکیک می‌شود.
      </p>
    </Card>
  );
}
