"use client";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatToman, toFaDigits } from "@/lib/utils";
import {
  DEAL_TYPE,
  bigNum,
  dealHasIncome,
  dealHasSides,
  dealTotalCommission,
  dealTotalDiscount,
  sideLabels,
  type CommissionDeal,
} from "./accountingShared";

export function CommissionPreviewModal({
  previewDeal,
  taxRate,
  onClose,
}: {
  previewDeal: CommissionDeal;
  taxRate: number;
  onClose: () => void;
}) {
    /** جزئیات پیش‌نمایش کمیسیون — فقط از مقادیر ذخیره‌شده خوانده می‌شود؛ چیزی ذخیره نمی‌کند. */
    const previewTotalCommission = previewDeal ? Number(dealTotalCommission(previewDeal)) : 0;
    const previewSellerCommission = previewDeal ? Number(bigNum(previewDeal.sellerCommissionToman)) : 0;
    const previewBuyerCommission = previewDeal ? Number(bigNum(previewDeal.buyerCommissionToman)) : 0;
    const previewHasSides = previewDeal ? dealHasSides(previewDeal) : false;
    const previewSellerShirini = previewDeal ? Number(previewDeal.sellerShiriniToman) || 0 : 0;
    const previewBuyerShirini = previewDeal ? Number(previewDeal.buyerShiriniToman) || 0 : 0;
    const previewDiscountTotal = previewDeal ? Number(dealTotalDiscount(previewDeal)) : 0;
    const previewSellerDiscount = previewDeal ? Number(previewDeal.sellerDiscountToman) || 0 : 0;
    const previewBuyerDiscount = previewDeal ? Number(previewDeal.buyerDiscountToman) || 0 : 0;
    // m-16: پیش‌نمایش مالیات با نرخ مهرشدهٔ همان معامله، وگرنه نرخ جاری —
    // نه با نرخ جاریِ خلاصه، تا با «مجموع مالیات» خلاصه دو عدد نشود.
    const previewTaxRate = previewDeal?.taxRatePct ?? taxRate;
    const previewSellerVat = Math.round((previewSellerCommission * previewTaxRate) / 100);
    const previewBuyerVat = Math.round((previewBuyerCommission * previewTaxRate) / 100);
    const previewTax = Math.round((previewTotalCommission * previewTaxRate) / 100);
    const previewTotal = previewTotalCommission + previewSellerShirini + previewBuyerShirini - previewDiscountTotal + previewTax;
    const previewSellerReceived = previewDeal ? Number(bigNum(previewDeal.sellerReceivedToman)) : 0;
    const previewBuyerReceived = previewDeal ? Number(bigNum(previewDeal.buyerReceivedToman)) : 0;
    // دریافتی نقدی فقط وقتی «دریافت شد» زده شده است؛ مبلغ‌های توافقی هر طرف
    // (دریافتی از فروشنده/خریدار) پولِ گرفته‌شده نیستند — فقط در خط‌های جداگانه
    // نشان داده می‌شوند و روی دریافتی کل یا مانده اثر نمی‌گذارند.
    const previewReceived = previewDeal?.commissionPaid ? previewTotal : 0;
    const previewOutstanding = previewTotal - previewReceived;
  return (
    <Modal onClose={onClose} ariaLabel="جزئیات کمیسیون">
      <h3 className="text-[15px] font-extrabold">جزئیات کمیسیون</h3>
      <p className="mt-1 text-[12px] text-[var(--ink-3)]">
        {previewDeal.property.title} · {previewDeal.customer.name} · {DEAL_TYPE[previewDeal.property.dealType] ?? previewDeal.property.dealType}
      </p>
      {!dealHasIncome(previewDeal) ? (
        <p className="mt-4 text-[13px] text-[var(--ink-3)]">برای این معامله هنوز کمیسیون تعیین نشده است.</p>
      ) : (
        <div className="mt-4 rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] p-3 text-[13px] space-y-1">
          <div>
            قیمت معامله:{" "}
            {previewDeal.property.dealType === "SALE"
              ? formatToman(previewDeal.dealSalePriceToman)
              : `${formatToman(previewDeal.dealDepositToman)} · اجاره ماهانه ${formatToman(previewDeal.dealMonthlyRentToman)}`}
          </div>
          {previewHasSides ? (
            <>
              <div>
                کمیسیون {sideLabels(previewDeal.property.dealType).seller}
                {previewDeal.sellerCommissionPercent != null ? ` (${toFaDigits(String(previewDeal.sellerCommissionPercent))}٪)` : ""}:{" "}
                {formatToman(previewSellerCommission)} · مالیات: {formatToman(previewSellerVat)}
              </div>
              <div>
                کمیسیون {sideLabels(previewDeal.property.dealType).buyer}
                {previewDeal.buyerCommissionPercent != null ? ` (${toFaDigits(String(previewDeal.buyerCommissionPercent))}٪)` : ""}:{" "}
                {formatToman(previewBuyerCommission)} · مالیات: {formatToman(previewBuyerVat)}
              </div>
              {previewSellerShirini > 0 && (
                <div>شیرینی {sideLabels(previewDeal.property.dealType).seller}: {formatToman(previewDeal.sellerShiriniToman)}</div>
              )}
              {previewBuyerShirini > 0 && (
                <div>شیرینی {sideLabels(previewDeal.property.dealType).buyer}: {formatToman(previewDeal.buyerShiriniToman)}</div>
              )}
              {previewSellerDiscount > 0 && (
                <div>تخفیف {sideLabels(previewDeal.property.dealType).seller}: {formatToman(previewDeal.sellerDiscountToman)}</div>
              )}
              {previewBuyerDiscount > 0 && (
                <div>تخفیف {sideLabels(previewDeal.property.dealType).buyer}: {formatToman(previewDeal.buyerDiscountToman)}</div>
              )}
            </>
          ) : (
            <>
              <div>
                کمیسیون{previewDeal.commissionPercent != null ? ` (${toFaDigits(String(previewDeal.commissionPercent))}٪)` : ""}:{" "}
                {formatToman(previewDeal.commissionToman)}
              </div>
              {previewSellerShirini > 0 && (
                <div>شیرینی {sideLabels(previewDeal.property.dealType).seller}: {formatToman(previewDeal.sellerShiriniToman)}</div>
              )}
              {previewBuyerShirini > 0 && (
                <div>شیرینی {sideLabels(previewDeal.property.dealType).buyer}: {formatToman(previewDeal.buyerShiriniToman)}</div>
              )}
              {previewDiscountTotal > 0 && <div>تخفیف: {formatToman(previewDiscountTotal)}</div>}
            </>
          )}
          <div>مالیات ارزش افزوده ({toFaDigits(String(previewTaxRate))}٪ روی کمیسیون): {formatToman(previewTax)}</div>
          <div className="font-bold">جمع دریافتی از مشتری (با مالیات): {formatToman(previewTotal)}</div>
          {previewHasSides && (
            <>
              <div>دریافتی از {sideLabels(previewDeal.property.dealType).seller}: {formatToman(previewSellerReceived)}</div>
              <div>دریافتی از {sideLabels(previewDeal.property.dealType).buyer}: {formatToman(previewBuyerReceived)}</div>
            </>
          )}
          <div>
            دریافتی: {formatToman(previewReceived)} {previewDeal.commissionPaid ? "· دریافت شد" : "· پرداخت‌نشده"}
          </div>
          <div className={previewOutstanding > 0 ? "font-bold text-red-600" : ""}>مانده: {formatToman(previewOutstanding)}</div>
        </div>
      )}
      {/* سهم‌بندی — فقط مدیر؛ مثل جدول: دو درصد جدا (کمیسیون و شیرینی) با مبلغ هر بخش */}
      {dealHasIncome(previewDeal) && previewDeal.shares.length > 0 && (
        <div className="mt-3 rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] p-3 text-[13px] space-y-1">
          <b>سهم‌بندی</b>
          {previewDeal.shares.some((s) => s.virtual) ? (
            <div className="text-[var(--ink-3)]">تقسیم نشده — {previewDeal.shares[0]?.name} ۱۰۰٪</div>
          ) : (
            <>
              {previewDeal.officeAmount != null && previewDeal.officePct != null && (
                <div>
                  دفتر {toFaDigits(String(previewDeal.officePct))}٪ کمیسیون ·{" "}
                  {toFaDigits(String(previewDeal.officeShiriniPct ?? previewDeal.officePct))}٪ شیرینی · {formatToman(previewDeal.officeAmount)}
                  <span className="block text-[11px] text-[var(--ink-3)]">
                    کمیسیون {formatToman(previewDeal.officeCommissionAmount)} · شیرینی {formatToman(previewDeal.officeShiriniAmount)}
                  </span>
                </div>
              )}
              {previewDeal.shares.map((s) => (
                <div key={s.id ?? s.name}>
                  {s.isExternal ? `تعاون: ${s.name}` : s.name} {toFaDigits(String(s.pct))}٪ کمیسیون · {toFaDigits(String(s.shiriniPct))}٪ شیرینی ·{" "}
                  {formatToman(s.amount)}
                  {s.settled ? " · تسویه شد" : ""}
                  <span className="block text-[11px] text-[var(--ink-3)]">
                    کمیسیون {formatToman(s.commissionAmount)} · شیرینی {formatToman(s.shiriniAmount)}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      )}
      <div className="flex gap-2 pt-3">
        <Button type="button" variant="ghost" onClick={onClose}>
          بستن
        </Button>
      </div>
    </Modal>
  );
}
