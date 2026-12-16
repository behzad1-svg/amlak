// منطق خالص لیست معامله‌ها — بدون وابستگی به React تا مستقیم تست شود.
// مبلغ‌ها از API به‌صورت رشته می‌آیند (serializeBigInt)؛ پس ورودی‌ها
// string | number | null هستند و جمع‌ها با BigInt حساب می‌شوند تا دقت
// تومان‌ها (تا ده‌ها میلیارد) از دست نرود.

import { getTodayJalali, jalaliToGregorian, MONTH_NAMES, toPersianDigits } from "./jalali";
import { dealTotalCommission } from "./shares";
import { normalizeDigitsForSearch } from "./utils";

export type DealListItem = {
  id: string;
  status: string;
  contractAt?: string | null;
  createdAt: string;
  dealSalePriceToman?: string | number | null;
  dealDepositToman?: string | number | null;
  dealMonthlyRentToman?: string | number | null;
  commissionToman?: string | number | null;
  sellerCommissionToman?: string | number | null;
  buyerCommissionToman?: string | number | null;
  sellerReceivedToman?: string | number | null;
  buyerReceivedToman?: string | number | null;
  customer?: { id: string; name: string } | null;
  property?: { id: string; code?: string | null; title: string; dealType: string } | null;
  agent?: { id: string; name: string } | null;
};

function toBigInt(value: string | number | null | undefined): bigint {
  if (value == null || value === "") return BigInt(0);
  try {
    return BigInt(value);
  } catch {
    return BigInt(0);
  }
}

/** مبلغ قرارداد معامله: فروش → قیمت فروش، اجاره → ودیعه. */
export function dealContractAmount(deal: DealListItem): bigint {
  const isRent = deal.property?.dealType === "RENT";
  return isRent
    ? toBigInt(deal.dealDepositToman)
    : toBigInt(deal.dealSalePriceToman);
}

function toBigIntOrNull(value: string | number | null | undefined): bigint | null {
  if (value == null || value === "") return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

/** کمیسیون کل معامله — همان تعریف واحدِ dealTotalCommission در shares.ts:
 *  جمع دو طرف وقتی دست‌کم یک طرف ثبت شده، وگرنه کمیسیون تک‌فیلدی قدیمی.
 *  این تابع فقط ورودی رشته/عددِ لیست را به آن تبدیل می‌کند تا صفحه معامله‌ها،
 *  خلاصه حسابداری و تقسیم سهم‌ها یک عدد ببینند (m-11). */
export function dealCommissionTotal(deal: DealListItem): bigint {
  return dealTotalCommission({
    commissionToman: toBigIntOrNull(deal.commissionToman),
    sellerCommissionToman: toBigIntOrNull(deal.sellerCommissionToman),
    buyerCommissionToman: toBigIntOrNull(deal.buyerCommissionToman),
  });
}

/** دریافتی کل معامله: جمع دریافتی دو طرف. */
export function dealReceivedTotal(deal: DealListItem): bigint {
  return toBigInt(deal.sellerReceivedToman) + toBigInt(deal.buyerReceivedToman);
}

/** آیا معامله کمیسیونی دارد که بشود نشان داد؟ */
export function hasCommission(deal: DealListItem): boolean {
  return dealCommissionTotal(deal) > BigInt(0);
}

/** آیا معامله دریافتی‌ای دارد که بشود نشان داد؟ */
export function hasReceived(deal: DealListItem): boolean {
  return dealReceivedTotal(deal) > BigInt(0);
}

export type DealFilters = {
  search: string;
  status: string;
  dealType: string;
  agentId: string;
};

/** فیلتر سمت کاربر روی معامله‌های دیده‌شده: جستجو با کد فایل یا نام مشتری. */
export function filterDeals(deals: DealListItem[], filters: DealFilters): DealListItem[] {
  const q = normalizeDigitsForSearch(filters.search.trim());
  return deals.filter((d) => {
    if (filters.status && d.status !== filters.status) return false;
    if (filters.dealType && d.property?.dealType !== filters.dealType) return false;
    if (filters.agentId && d.agent?.id !== filters.agentId) return false;
    if (!q) return true;
    const code = normalizeDigitsForSearch(d.property?.code ?? "");
    const title = normalizeDigitsForSearch(d.property?.title ?? "");
    const customer = normalizeDigitsForSearch(d.customer?.name ?? "");
    return code.includes(q) || title.includes(q) || customer.includes(q);
  });
}

export type MonthBounds = { start: Date; end: Date; label: string };

/** بازه ماه شمسی جاری (به وقت تهران) برای خلاصه بالای لیست. */
export function getCurrentJalaliMonthBounds(now: Date = new Date()): MonthBounds {
  const today = getTodayJalali(now);
  const start = jalaliToGregorian(today.jy, today.jm, 1);
  const nextMonth = today.jm === 12
    ? { jy: today.jy + 1, jm: 1 }
    : { jy: today.jy, jm: today.jm + 1 };
  const end = jalaliToGregorian(nextMonth.jy, nextMonth.jm, 1);
  return { start, end, label: `${MONTH_NAMES[today.jm - 1]} ${toPersianDigits(String(today.jy))}` };
}

export type MonthSummary = {
  contractTotal: bigint;
  commissionTotal: bigint;
  count: number;
};

/** قانون مشترک خلاصه ماه: «قرارداد شده» با تاریخ قرارداد (وگرنه ثبت) داخل ماه. */
function isMonthCompleted(d: DealListItem, bounds: MonthBounds): boolean {
  if (d.status !== "COMPLETED") return false;
  const at = new Date(d.contractAt ?? d.createdAt);
  if (Number.isNaN(at.getTime())) return false;
  return at >= bounds.start && at < bounds.end;
}

/**
 * خلاصه ماه جاری: فقط معامله‌های «قرارداد شده» که تاریخ قراردادشان
 * (contractAt وگرنه createdAt) داخل ماه شمسی جاری است.
 */
export function summarizeMonth(deals: DealListItem[], bounds: MonthBounds): MonthSummary {
  let contractTotal = BigInt(0);
  let commissionTotal = BigInt(0);
  let count = 0;
  for (const d of deals) {
    if (!isMonthCompleted(d, bounds)) continue;
    contractTotal += dealContractAmount(d);
    commissionTotal += dealCommissionTotal(d);
    count += 1;
  }
  return { contractTotal, commissionTotal, count };
}

export type AgentMonthSummary = {
  agentId: string;
  agentName: string;
  count: number;
  contractTotal: bigint;
  commissionTotal: bigint;
};

/**
 * خلاصه ماه جاری به تفکیک مشاور: همان قانون summarizeMonth،
 * گروه‌بندی‌شده بر اساس مشاور معامله. نام از نقشه نام‌های داده‌شده
 * (فهرست مشاورهای مدیر) می‌آید وگرنه از نام همراه معامله؛
 * مشاور بدون معامله در همین ماه اصلا ردیفی ندارد.
 * مرتب‌شده بر اساس جمع قرارداد نزولی.
 */
export function summarizeMonthByAgent(
  deals: DealListItem[],
  bounds: MonthBounds,
  names: Record<string, string> = {}
): AgentMonthSummary[] {
  const byAgent = new Map<string, AgentMonthSummary>();
  for (const d of deals) {
    if (!isMonthCompleted(d, bounds)) continue;
    const agentId = d.agent?.id ?? "";
    const row = byAgent.get(agentId) ?? {
      agentId,
      agentName: names[agentId] ?? d.agent?.name ?? "نامشخص",
      count: 0,
      contractTotal: BigInt(0),
      commissionTotal: BigInt(0),
    };
    row.count += 1;
    row.contractTotal += dealContractAmount(d);
    row.commissionTotal += dealCommissionTotal(d);
    byAgent.set(agentId, row);
  }
  return [...byAgent.values()].sort((a, b) => {
    if (a.contractTotal !== b.contractTotal) return a.contractTotal > b.contractTotal ? -1 : 1;
    if (a.count !== b.count) return b.count - a.count;
    return a.agentName < b.agentName ? -1 : a.agentName > b.agentName ? 1 : 0;
  });
}
