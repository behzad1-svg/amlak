import { formatToman } from "@/lib/utils";

export type Summary = {
  isOwner: boolean;
  cashboxBalance: string | null;
  cashboxIn: string;
  cashboxOut: string;
  commissionTotal: string;
  commissionPaid: string;
  commissionUnpaid: string;
  /** فقط مدیر؛ برای مشاور null است */
  shiriniTotal: string | null;
  /** نرخ مالیات ارزش افزوده (٪) */
  taxRatePct: number;
  /** فقط مدیر؛ برای مشاور null است */
  taxTotal: string | null;
  unpaidCount: number;
  dealsCompleted: number;
  dealsWithCommission: number;
  officeTotal: string | null;
  /** فقط مدیر؛ تفکیک سهم دفتر به کمیسیون و شیرینی */
  officeCommissionTotal: string | null;
  officeShiriniTotal: string | null;
  debtToAgents: string | null;
  /** فقط مدیر؛ تفکیک بدهی به مشاوران به کمیسیون و شیرینی */
  debtToAgentsCommission: string | null;
  debtToAgentsShirini: string | null;
};

export type ShareView = {
  id: string | null;
  userId: string | null;
  name: string;
  pct: number;
  /** سهم از شیرینی (٪) — همیشه عدد است؛ خالی ذخیره‌شده یعنی همان pct */
  shiriniPct: number;
  settled: boolean;
  settledAt: string | null;
  isExternal: boolean;
  amount: string;
  /** تفکیک مبلغ سهم: چقدرش کمیسیون و چقدرش شیرینی */
  commissionAmount: string;
  shiriniAmount: string;
  virtual: boolean;
};

export type CommissionDeal = {
  id: string;
  status: string;
  contractAt: string | null;
  createdAt: string;
  updatedAt: string;
  commissionToman: string | null;
  commissionPercent: number | null;
  /** نرخ مالیات مهرشدهٔ معامله (٪)؛ خالی یعنی نرخ جاری — از API کمیسیون‌ها می‌آید */
  taxRatePct: number | null;
  sellerCommissionToman: string | null;
  sellerCommissionPercent: number | null;
  buyerCommissionToman: string | null;
  buyerCommissionPercent: number | null;
  sellerReceivedToman: string | null;
  buyerReceivedToman: string | null;
  sellerShiriniToman: string | null;
  buyerShiriniToman: string | null;
  discountToman: string | null;
  sellerDiscountToman: string | null;
  buyerDiscountToman: string | null;
  commissionPaid: boolean;
  /** درآمد تعیین شده است یا نه؛ برای غیر مدیر مبلغ‌ها ماسک‌اند و این پرچم می‌ماند */
  hasIncome?: boolean;
  commissionPaidAt: string | null;
  dealSalePriceToman: string | null;
  dealDepositToman: string | null;
  dealMonthlyRentToman: string | null;
  officePct: number | null;
  /** سهم دفتر از شیرینی (٪)؛ خالی یعنی همان officePct */
  officeShiriniPct: number | null;
  officeAmount: string | null;
  officeCommissionAmount: string | null;
  officeShiriniAmount: string | null;
  shares: ShareView[];
  customer: { id: string; name: string; phone: string | null };
  property: { id: string; title: string; dealType: string; region: string; salePriceToman: string | null; depositToman: string | null; monthlyRentToman: string | null };
  agent: { id: string; name: string };
};

export type CashboxEntry = {
  id: string;
  type: "IN" | "OUT";
  amount: string;
  title: string;
  note: string | null;
  occurredAt: string;
  createdBy: { id: string; name: string };
  // ساخت‌یافته از سرور (از dealId/shareId حل می‌شود) — دستی‌ها null/عنوان‌اند
  dealCode: string | null;
  dealTitle: string | null;
  personName: string | null;
  purpose: string;
};

export type AgentRow = {
  id: string;
  name: string;
  role: string;
  dealsCompleted: number;
  dealsWithCommission: number;
  saleVolume: string;
  commissionTotal: string;
  /** تفکیک مجموع سهم مشاور به کمیسیون و شیرینی */
  commissionPart: string;
  shiriniPart: string;
  commissionPaid: string;
  commissionUnpaid: string;
};

export type AgentsData = {
  users: AgentRow[];
  totals: {
    dealsCompleted: number;
    dealsWithCommission: number;
    saleVolume: string;
    commissionTotal: string;
    commissionPart: string;
    shiriniPart: string;
    commissionPaid: string;
    commissionUnpaid: string;
    officeTotal: string;
    officeCommissionTotal: string;
    officeShiriniTotal: string;
    externalTotal: string;
    externalCommissionTotal: string;
    externalShiriniTotal: string;
    commissionGrandTotal: string;
    grandTotalCommission: string;
    grandTotalShirini: string;
  };
};

export const DEAL_STATUS: Record<string, string> = {
  PENDING: "در جریان",
  COMPLETED: "قطعی",
  CANCELED: "لغوشده",
};

export const DEAL_TYPE: Record<string, string> = { SALE: "فروش", RENT: "اجاره" };

export type Tab = "summary" | "commissions" | "followups" | "cashbox" | "agents";

export const TABS: { key: Tab; label: string; ownerOnly: boolean }[] = [
  { key: "summary", label: "خلاصه", ownerOnly: false },
  { key: "commissions", label: "کمیسیون‌ها", ownerOnly: false },
  { key: "followups", label: "پیگیری دریافتی‌ها", ownerOnly: false },
  { key: "cashbox", label: "صندوق دفتر", ownerOnly: true },
  { key: "agents", label: "گزارش مشاوران", ownerOnly: true },
];

export type EditShare = {
  key: string;
  userId: string | null;
  name: string;
  pct: string;
  /** سهم از شیرینی (٪) — جدا از سهم از کمیسیون */
  shiriniPct: string;
  isExternal: boolean;
};

/** تقسیم مساوی (۱۰۰ − سهم دفتر) بین n سهم، با دقت صدم درصد و جمع دقیق. */
export function equalSplit(officePct: number, count: number): number[] {
  if (count <= 0) return [];
  const totalHundredths = Math.round((100 - officePct) * 100);
  const per = Math.floor(totalHundredths / count);
  const rem = totalHundredths - per * count;
  return Array.from({ length: count }, (_, i) => (per + (i < rem ? 1 : 0)) / 100);
}

export function daysSince(iso: string | null): number {
  if (!iso) return 0;
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / (24 * 60 * 60 * 1000)));
}

/** مبلغ BigInt از رشته عددی API؛ خالی یا نامعتبر یعنی صفر. */
export function bigNum(v: string | null): bigint {
  if (!v) return BigInt(0);
  try {
    return BigInt(v);
  } catch {
    return BigInt(0);
  }
}

/** معامله درآمد قابل‌تقسیم دارد؟ کمیسیون یا هر شیرینی بیشتر از صفر باشد. */
export function dealHasIncome(
  d: Pick<CommissionDeal, "commissionToman" | "sellerCommissionToman" | "buyerCommissionToman" | "sellerShiriniToman" | "buyerShiriniToman" | "hasIncome">,
): boolean {
  if (d.hasIncome != null) return d.hasIncome;
  return dealTotalCommission(d) > BigInt(0) || bigNum(d.sellerShiriniToman) > BigInt(0) || bigNum(d.buyerShiriniToman) > BigInt(0);
}

/** برچسب طرف‌های معامله بر اساس نوع آن: فروش → فروشنده/خریدار؛ اجاره → مالک/مستاجر. */
export function sideLabels(dealType: string): { seller: string; buyer: string } {
  return dealType === "RENT" ? { seller: "مالک", buyer: "مستاجر" } : { seller: "فروشنده", buyer: "خریدار" };
}

/** کمیسیون کل معامله: جمع دو طرف وقتی دست‌کم یک طرف ثبت شده، وگرنه تک‌کمیسیون قدیمی. */
export function dealTotalCommission(
  d: Pick<CommissionDeal, "commissionToman" | "sellerCommissionToman" | "buyerCommissionToman">,
): bigint {
  if (d.sellerCommissionToman != null || d.buyerCommissionToman != null) {
    return bigNum(d.sellerCommissionToman) + bigNum(d.buyerCommissionToman);
  }
  return bigNum(d.commissionToman);
}

/** تخفیف کل معامله: جمع تخفیف دو طرف، وگرنه تخفیف تک‌فیلدی قدیمی. */
export function dealTotalDiscount(
  d: Pick<CommissionDeal, "discountToman" | "sellerDiscountToman" | "buyerDiscountToman">,
): bigint {
  if (d.sellerDiscountToman != null || d.buyerDiscountToman != null) {
    return bigNum(d.sellerDiscountToman) + bigNum(d.buyerDiscountToman);
  }
  return bigNum(d.discountToman);
}

/** آیا معامله دوطرفه ثبت شده است (دست‌کم یک فیلد طرفی دارد)؟ */
export function dealHasSides(
  d: Pick<CommissionDeal, "sellerCommissionToman" | "buyerCommissionToman" | "sellerReceivedToman" | "buyerReceivedToman" | "sellerDiscountToman" | "buyerDiscountToman">,
): boolean {
  return (
    d.sellerCommissionToman != null ||
    d.buyerCommissionToman != null ||
    d.sellerReceivedToman != null ||
    d.buyerReceivedToman != null ||
    d.sellerDiscountToman != null ||
    d.buyerDiscountToman != null
  );
}

/** برچسب شیرینی‌های بیشتر از صفر برای ردیف معامله، مثل «شیرینی فروشنده ۵٬۰۰۰٬۰۰۰ تومان». */
export function shiriniParts(d: Pick<CommissionDeal, "sellerShiriniToman" | "buyerShiriniToman">, dealType: string): string[] {
  const labels = sideLabels(dealType);
  const parts: string[] = [];
  if (bigNum(d.sellerShiriniToman) > BigInt(0)) parts.push(`شیرینی ${labels.seller} ${formatToman(d.sellerShiriniToman)}`);
  if (bigNum(d.buyerShiriniToman) > BigInt(0)) parts.push(`شیرینی ${labels.buyer} ${formatToman(d.buyerShiriniToman)}`);
  return parts;
}

