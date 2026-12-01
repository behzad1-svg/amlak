// محاسبه کمیسیون — همان فرمول حسابداری:
// فروش: درصد کمیسیون (پیش‌فرض ۰٫۲۵٪) × قیمت فروش.
// رهن و اجاره: ۲۵٪ اجاره ماهانه + ۲۵٪ از سه‌صدم ودیعه.
// مالیات ارزش افزوده ۱۰٪ فقط روی کمیسیون حساب می‌شود.
import { DEFAULT_TAX_RATE_PCT } from "./constants";

export const DEFAULT_SALE_COMMISSION_PCT = 0.25;
export const RENT_COMMISSION_PCT = 25;

export function calcSaleCommission(priceToman: number, percent: number): number {
  if (!Number.isFinite(priceToman) || !Number.isFinite(percent) || priceToman <= 0 || percent < 0 || percent > 100) return 0;
  return Math.round((priceToman * percent) / 100);
}

export function calcRentCommission(depositToman: number, monthlyRentToman: number): number {
  if (!Number.isFinite(depositToman) || !Number.isFinite(monthlyRentToman) || depositToman < 0 || monthlyRentToman < 0) return 0;
  const base = monthlyRentToman + (depositToman * 3) / 100;
  return Math.round((base * RENT_COMMISSION_PCT) / 100);
}

// تقسیم دریافتی یک طرف معامله (فروشنده یا خریدار؛ اجاره: مالک یا مستاجر):
// کمیسیون همان طرف معلوم است، مالیات ۱۰٪ همیشه روی کمیسیون کامل حساب
// می‌شود، و بقیهٔ دریافتی شیرینی همان طرف است. اگر دریافتی کمتر از
// کمیسیون + مالیات باشد، شیرینی صفر و کمبودِ آن تخفیف همان طرف است —
// تخفیف فقط از کمیسیون کم می‌کند، هرگز از مالیات.
//
// هویت دریافتی (با همان فرمولِ checkSideReceivedIdentity در پایین):
//   دریافتی + تخفیف + کسری = کمیسیون + مالیات + شیرینی
// که «کسری» (shortfall) فقط وقتی بیشتر از صفر است که دریافتی حتی از
// مالیات هم کمتر باشد — یعنی بخشی از مالیات هنوز وصول نشده و دفتر باید
// آن را جداگانه پیگیری کند؛ بی‌صدا گم نمی‌شود (m-12).
export function splitSideReceived(
  commissionToman: number,
  receivedToman: number,
  taxRatePct: number = DEFAULT_TAX_RATE_PCT
): { commission: number; vat: number; shirini: number; discount: number; shortfall: number } {
  const zero = { commission: 0, vat: 0, shirini: 0, discount: 0, shortfall: 0 };
  if (!Number.isFinite(commissionToman) || !Number.isFinite(receivedToman) || commissionToman <= 0 || receivedToman <= 0) {
    return zero;
  }
  const vat = calcVat(commissionToman, taxRatePct);
  const towardCommission = receivedToman - vat;
  if (towardCommission >= commissionToman) {
    return { commission: commissionToman, vat, shirini: towardCommission - commissionToman, discount: 0, shortfall: 0 };
  }
  // دریافتی کمتر از مالیات: تخفیف کل کمیسیون است و مابه‌التفاوت مالیات
  // و دریافتی «کسری» است، نه صفرِ بی‌صدا.
  const shortfall = Math.max(0, vat - receivedToman);
  return { commission: commissionToman, vat, shirini: 0, discount: commissionToman - Math.max(0, towardCommission), shortfall };
}

/** تقسیم دریافتی یک طرف در فروش: کمیسیون همان طرف = درصد × قیمت فروش. */
export function splitSaleSide(
  priceToman: number,
  receivedToman: number,
  percent: number = DEFAULT_SALE_COMMISSION_PCT,
  taxRatePct: number = DEFAULT_TAX_RATE_PCT
): { commission: number; vat: number; shirini: number; discount: number; shortfall: number } {
  return splitSideReceived(calcSaleCommission(priceToman, percent), receivedToman, taxRatePct);
}

/** تقسیم دریافتی یک طرف در اجاره: کمیسیون همان طرف = فرمول رهن و اجاره. */
export function splitRentSide(
  depositToman: number,
  monthlyRentToman: number,
  receivedToman: number,
  taxRatePct: number = DEFAULT_TAX_RATE_PCT
): { commission: number; vat: number; shirini: number; discount: number; shortfall: number } {
  return splitSideReceived(calcRentCommission(depositToman, monthlyRentToman), receivedToman, taxRatePct);
}

export function calcVat(commissionToman: number, taxRatePct: number = DEFAULT_TAX_RATE_PCT): number {
  if (!Number.isFinite(commissionToman) || commissionToman <= 0) return 0;
  return Math.round((commissionToman * taxRatePct) / 100);
}

/** همان calcVat با BigInt و همان گرد کردن نیم‌به‌بالا — برای اعتبارسنجی سمت سرور. */
export function calcVatBigInt(commissionToman: bigint, taxRatePct: number): bigint {
  if (commissionToman <= BigInt(0)) return BigInt(0);
  const bps = BigInt(Math.round(taxRatePct * 100));
  return (commissionToman * bps + BigInt(5000)) / BigInt(10000);
}

export type SideReceivedIdentityInput = {
  commissionToman?: bigint | null;
  receivedToman?: bigint | null;
  discountToman?: bigint | null;
  shiriniToman?: bigint | null;
};

/**
 * اعتبارسنجی هویت دریافتی یک طرف — همان فرمول splitSideReceived، برای سرور (M2):
 *   دریافتی + تخفیف + کسری = کمیسیون + مالیات + شیرینی
 * که مالیات = calcVatBigInt(کمیسیون، نرخ) و کسری = max(0, مالیات − دریافتی)
 * (فقط وقتی دریافتی از مالیات کمتر است؛ m-12).
 * برمی‌گرداند: null یعنی چیزی برای چک نیست (دریافتی ثبت نشده)، وگرنه
 * اختلاف علامت‌دارِ (کمیسیون + مالیات + شیرینی) − (دریافتی + تخفیف + کسری)؛
 * صفر یعنی سازگار. صدا زننده اختلاف را با COMMISSION_AMOUNT_TOLERANCE_TOMAN می‌سنجد.
 */
export function checkSideReceivedIdentity(
  side: SideReceivedIdentityInput,
  taxRatePct: number
): bigint | null {
  const received = side.receivedToman;
  if (received == null) return null;
  const commission = side.commissionToman ?? BigInt(0);
  const discount = side.discountToman ?? BigInt(0);
  const shirini = side.shiriniToman ?? BigInt(0);
  const vat = calcVatBigInt(commission, taxRatePct);
  const shortfall = vat > received ? vat - received : BigInt(0);
  return commission + vat + shirini - (received + discount + shortfall);
}
