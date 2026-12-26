import { prisma } from "./prisma";
import { MATCHING_CONFIG } from "./constants";
import { toFaDigits } from "./utils";

export type MatchCriterionFit = "fit" | "miss" | "na";

export interface MatchBreakdownItem {
  key: "budget" | "size" | "beds" | "dealType" | "type" | "area";
  label: string;
  /** component score 0-100, or null when the customer did not specify it */
  score: number | null;
  /** weighted contribution to the final score (points) */
  points: number;
  weight: number;
  fit: MatchCriterionFit;
}

export interface MatchResult {
  id: string;
  score: number;
  reasons: string[];
  /** per-criterion explanation of the score: which criteria fit, which miss */
  breakdown: MatchBreakdownItem[];
  property?: unknown;
  customer?: unknown;
}

function inRangeScore(value: number | bigint | null, min: number | bigint | null, max: number | bigint | null): number | null {
  if (value == null) return null;
  const v = Number(value);
  const lo = min == null ? 0 : Number(min);
  const hi = max == null ? Infinity : Number(max);
  if (v >= lo && v <= hi) return 100;
  const center = min != null && max != null ? (lo + hi) / 2 : (min != null ? lo : hi === Infinity ? v : hi);
  const range = min != null && max != null ? hi - lo : Math.max(center * 0.2, 1);
  if (!Number.isFinite(range) || range === 0) return v === center ? 100 : 40;
  const dist = Math.abs(v - center);
  return Math.round(Math.max(0, 100 - (dist / range) * 50));
}

export function budgetScore(customerMax: bigint | null, propertyPrice: bigint | null, customerMin?: bigint | null): number | null {
  if (propertyPrice == null) return null;
  // بودجهٔ صفر یعنی بدون سقف/کف — مثل null رفتار می‌شود تا تقسیم بر صفر رخ ندهد
  const effMin = customerMin != null && customerMin > BigInt(0) ? customerMin : null;
  const effMax = customerMax != null && customerMax > BigInt(0) ? customerMax : null;
  // کف بودجه: اگر ملک خیلی ارزان‌تر از حداقل باشد، امتیاز کمی کم می‌شود (نه رد)
  if (effMin != null && propertyPrice < effMin) {
    const under = Number(((effMin - propertyPrice) * BigInt(100)) / effMin);
    if (under > 40) return null;
    return Math.max(40, 80 - under);
  }
  if (effMax == null) {
    // بدون سقف، فقط کف را چک کردیم
    return effMin != null ? 90 : null;
  }
  // بودجه بیشترین وزن را دارد (بهزاد، ۲۵ آبان): اوج ۱۰۰ دقیقاً روی سقف؛
  // بازه [۰٫۹۵ سقف، سقف] ۹۵ تا ۱۰۰؛ بالای سقف تا ۱۰٪ بالاتر از ۹۰ تا ۷۰
  // نزولی؛ زیر ۰٫۹۵ سقف با فاصله از سقف کم می‌شود (درجه دو) تا ملک نصف
  // سقف امتیاز بودجه‌اش حدود ۲۶ بگیرد. بالای ۱۰٪ سقف مثل قبل رد می‌شود.
  const fill = Number((propertyPrice * BigInt(1000)) / effMax) / 10;
  if (fill > 110) return null;
  if (fill > 100) {
    return Math.round(90 - ((fill - 100) / 10) * 20);
  }
  if (fill >= 95) {
    return Math.round(95 + ((fill - 95) / 5) * 5);
  }
  return Math.round(95 * Math.pow(fill / 95, 2));
}

/** امتیاز اجاره: مقایسه ودیعه و اجاره با سقف‌های جدا + معادل ماهانه بازار ایران */
export function rentBudgetScore(
  customerMaxDeposit: bigint | null,
  customerMaxMonthly: bigint | null,
  deposit: bigint | null,
  monthlyRent: bigint | null,
  customerMinDeposit?: bigint | null
): number | null {
  // سقف صفر یعنی بدون سقف — مثل null رفتار می‌شود تا تقسیم بر صفر رخ ندهد
  const effMaxDeposit = customerMaxDeposit != null && customerMaxDeposit > BigInt(0) ? customerMaxDeposit : null;
  const effMaxMonthly = customerMaxMonthly != null && customerMaxMonthly > BigInt(0) ? customerMaxMonthly : null;
  const effMinDeposit = customerMinDeposit != null && customerMinDeposit > BigInt(0) ? customerMinDeposit : null;
  const scores: number[] = [];

  if (deposit != null && effMaxDeposit != null) {
    const s = budgetScore(effMaxDeposit, deposit, effMinDeposit);
    if (s === null && effMaxMonthly == null) return null;
    if (s !== null) scores.push(s);
  } else if (deposit != null && effMinDeposit != null && deposit < effMinDeposit) {
    const under = Number(((effMinDeposit - deposit) * BigInt(100)) / effMinDeposit);
    if (under > 40) return null;
    scores.push(Math.max(40, 80 - under));
  }

  if (monthlyRent != null && effMaxMonthly != null) {
    const s = inRangeScore(monthlyRent, null, effMaxMonthly);
    if (s === null) return null;
    if (monthlyRent > effMaxMonthly) {
      const over = Number(((monthlyRent - effMaxMonthly) * BigInt(100)) / effMaxMonthly);
      if (over > 10) return null;
      scores.push(70);
    } else {
      scores.push(s === null ? 100 : Math.max(70, s));
    }
  }

  // معادل ماهانه: اجاره + ودیعه/۳۰ — اگر فقط سقف ودیعه داریم
  if (deposit != null && monthlyRent != null && effMaxDeposit != null && effMaxMonthly == null) {
    const equivMonthly = monthlyRent + deposit / MATCHING_CONFIG.depositToMonthlyDivisor;
    const capFromDeposit = effMaxDeposit / MATCHING_CONFIG.depositToMonthlyDivisor;
    const softCap = (capFromDeposit * BigInt(120)) / BigInt(100);
    if (equivMonthly > softCap && deposit > effMaxDeposit) return null;
  }

  if (scores.length === 0) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

function sizeScore(
  custMin: number | null, custMax: number | null, propSize: number | null
): number | null {
  if (propSize == null) return null;
  if (custMin == null && custMax == null) return null;
  return inRangeScore(propSize, custMin, custMax);
}

function bedsScore(custBeds: number | null, propBeds: number | null): number | null {
  if (custBeds == null || propBeds == null) return null;
  if (propBeds === custBeds) return 100;
  const diff = Math.abs(propBeds - custBeds);
  return Math.max(0, 100 - diff * 25);
}

function finalScore(parts: { budget: number | null; size: number | null; beds: number | null }): {
  score: number;
  reasons: string[];
  breakdown: MatchBreakdownItem[];
} {
  const weights = [
    { key: "budget" as const, label: "بودجه", w: MATCHING_CONFIG.budgetWeight, v: parts.budget },
    { key: "size" as const, label: "متراژ", w: MATCHING_CONFIG.sizeWeight, v: parts.size },
    { key: "beds" as const, label: "خواب", w: MATCHING_CONFIG.bedsWeight, v: parts.beds },
  ];
  // امتیاز ۷۰ به بالا یعنی معیار «جور درآمده»؛ زیر ۷۰ یعنی امتیاز را پایین کشیده؛
  // null یعنی مشتری آن را مشخص نکرده و در امتیاز نهایی حساب نشده است.
  const breakdown: MatchBreakdownItem[] = weights.map((x) => ({
    key: x.key,
    label: x.label,
    score: x.v,
    points: 0,
    weight: x.w,
    fit: x.v === null ? "na" : x.v >= 70 ? "fit" : "miss",
  }));
  const present = weights.filter((x) => x.v !== null);

  if (present.length === 0) {
    return { score: 80, reasons: ["تطابق منطقه و نوع"], breakdown };
  }

  const totalW = present.reduce((s, x) => s + x.w, 0);
  const score = Math.round(present.reduce((s, x) => s + (x.v as number) * x.w, 0) / totalW);
  const reasons: string[] = [];
  for (const x of present) {
    reasons.push(`${x.label} ${toFaDigits(String(x.v))}٪`);
    const item = breakdown.find((b) => b.key === x.key);
    if (item) item.points = Math.round(((x.v as number) * x.w) / totalW);
  }
  return { score, reasons, breakdown };
}

type CustLike = {
  /** نوع مشتری؛ تطبیق فقط برای سمت تقاضاست (قانون بهزاد، ۴ دی ۱۴۰۵):
   *  خریدار و مستأجر. فروشنده و مالک سمت عرضه‌اند و هرگز تطبیق نمی‌خورند. */
  type?: string | null;
  preferredDealType: string | null;
  preferredType: string | null;
  preferredArea: string | null;
  preferredAreas: string[] | null;
  preferredBeds: number | null;
  preferredSizeMin: number | null;
  preferredSizeMax: number | null;
  budgetMin: bigint | null;
  budgetMax: bigint | null;
  budgetMaxMonthly?: bigint | null;
};

type PropLike = {
  dealType: string;
  type: string;
  region: string;
  salePriceToman: bigint | null;
  depositToman: bigint | null;
  monthlyRentToman: bigint | null;
  sizeSqm: number | null;
  beds: number | null;
};

function effectiveAreas(cust: CustLike): string[] {
  const areas = (cust.preferredAreas ?? []) as string[];
  if (areas.length > 0) return areas;
  return cust.preferredArea ? [cust.preferredArea] : [];
}

export function scorePair(cust: CustLike, prop: PropLike): { score: number; reasons: string[]; breakdown: MatchBreakdownItem[] } | null {
  // قانون بهزاد (۴ دی ۱۴۰۵): تطبیق فقط خریدار و مستأجر؛ فروشنده و مالک نه.
  if (cust.type && cust.type !== "BUYER" && cust.type !== "TENANT") return null;
  if (cust.preferredDealType && cust.preferredDealType !== prop.dealType) return null;
  if (cust.preferredType && cust.preferredType !== prop.type) return null;
  const areas = effectiveAreas(cust);
  if (areas.length > 0 && !areas.includes(prop.region)) return null;

  const budgetMaxMonthly = (cust as { budgetMaxMonthly?: bigint | null }).budgetMaxMonthly ?? null;
  // بودجهٔ صفر یعنی بدون سقف — مثل null رفتار می‌شود (دفاع سوم، بعد از zod و نرمال‌سازی در روت)
  const effBudgetMax = cust.budgetMax != null && cust.budgetMax > BigInt(0) ? cust.budgetMax : null;
  const effBudgetMaxMonthly = budgetMaxMonthly != null && budgetMaxMonthly > BigInt(0) ? budgetMaxMonthly : null;
  const effBudgetMin = cust.budgetMin != null && cust.budgetMin > BigInt(0) ? cust.budgetMin : null;

  let bScore: number | null = null;
  if (prop.dealType === "RENT" || cust.preferredDealType === "RENT") {
    bScore = rentBudgetScore(effBudgetMax, effBudgetMaxMonthly, prop.depositToman, prop.monthlyRentToman, effBudgetMin);
  } else {
    bScore = budgetScore(effBudgetMax, prop.salePriceToman, effBudgetMin);
  }

  // سقف بودجه رد صریح
  if (effBudgetMax != null || effBudgetMaxMonthly != null) {
    if (bScore === null) return null;
  }

  const sScore = sizeScore(cust.preferredSizeMin, cust.preferredSizeMax, prop.sizeSqm);
  const bedScore = bedsScore(cust.preferredBeds, prop.beds);

  const reasons: string[] = [];
  // فیلترهای سخت — حتماً جور درآمده‌اند، وگرنه تا اینجا نمی‌رسیدیم
  const hardFilters: MatchBreakdownItem[] = [];
  if (cust.preferredDealType) {
    reasons.push("نوع معامله ✓");
    hardFilters.push({ key: "dealType", label: "نوع معامله", score: 100, points: 0, weight: 0, fit: "fit" });
  }
  if (cust.preferredType) {
    reasons.push("نوع ملک ✓");
    hardFilters.push({ key: "type", label: "نوع ملک", score: 100, points: 0, weight: 0, fit: "fit" });
  }
  if (areas.length > 0) {
    reasons.push("منطقه ✓");
    hardFilters.push({ key: "area", label: "منطقه", score: 100, points: 0, weight: 0, fit: "fit" });
  }

  // قانون بهزاد (۴ دی ۱۴۰۵): بدون معیار، تطبیق و اعلان نداریم. معیار یعنی
  // بودجه، متراژ، خواب، منطقه یا نوع ملک؛ «خرید یا اجاره» به‌تنهایی معیار
  // نیست. اگر هیچ معیار امتیازداری قابل سنجش نباشد و منطقه/نوع ملک هم
  // مشخص نشده باشد، امتیاز پیش‌فرض ۸۰ داده نمی‌شود.
  const hasHardCriterion = Boolean(cust.preferredType) || areas.length > 0;
  if (bScore === null && sScore === null && bedScore === null && !hasHardCriterion) return null;

  const { score, reasons: scoreReasons, breakdown } = finalScore({ budget: bScore, size: sScore, beds: bedScore });
  reasons.push(...scoreReasons);
  return { score, reasons, breakdown: [...hardFilters, ...breakdown] };
}

/** شناسه فایل‌های RESTRICTED که به این مشاور دسترسی فعال داده شده است. */
async function grantedPropertyIds(userId: string, propertyIds: string[]): Promise<Set<string>> {
  if (propertyIds.length === 0) return new Set();
  const rows = await prisma.propertyAccess.findMany({
    where: {
      userId,
      propertyId: { in: propertyIds },
      revokedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { propertyId: true },
  });
  return new Set(rows.map((r) => r.propertyId));
}

export async function findMatchesForCustomer(customerId: string): Promise<MatchResult[]> {
  // نقد ۷ — فقط فیلدهای لازم برای امتیازدهی خوانده می‌شود
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      id: true, deletedAt: true, type: true, preferredDealType: true, preferredType: true,
      preferredArea: true, preferredAreas: true, preferredBeds: true,
      preferredSizeMin: true, preferredSizeMax: true,
      budgetMin: true, budgetMax: true, budgetMaxMonthly: true, assignedAgentId: true,
    },
  });
  if (!customer || customer.deletedAt) return [];
  // فروشنده و مالک تطبیق نمی‌خورند (قانون بهزاد، ۴ دی ۱۴۰۵)
  if (customer.type !== "BUYER" && customer.type !== "TENANT") return [];

  const where: Record<string, unknown> = {
    deletedAt: null,
    status: "ACTIVE",
  };

  const cust = customer as unknown as CustLike & { preferredDealType: string | null; preferredType: string | null };
  if (cust.preferredDealType) where.dealType = cust.preferredDealType;
  if (cust.preferredType) where.type = cust.preferredType;
  const areas = effectiveAreas(cust);
  if (areas.length > 0) where.region = { in: areas };

  const properties = await prisma.property.findMany({
    where,
    select: {
      id: true, listedById: true, title: true, dealType: true, type: true, region: true,
      salePriceToman: true, depositToman: true, monthlyRentToman: true, sizeSqm: true, beds: true, visibility: true, isOfficeFile: true,
    },
    // سقف نامزدها (مرحله ۴): تازه‌ترین فایل‌ها اول؛ دفتر تک‌شعبه‌ای به این سقف نمی‌رسد
    orderBy: { createdAt: "desc" },
    take: 2000,
  });

  // تطبیق‌های «علاقه‌ای ندارد» از لیست پنهان می‌شوند — داده پاک نمی‌شود
  const dismissed = await prisma.matchDismissal.findMany({
    where: { customerId },
    select: { propertyId: true },
    take: 2000,
  });
  const dismissedIds = new Set(dismissed.map((d) => d.propertyId));

  // فایل RESTRICTED دیگران وارد تطبیق/اعلان نمی‌شود مگر مشاور مشتری
  // ثبت‌کننده‌اش باشد، فایل دفتر باشد یا دسترسی فعال داشته باشد —
  // وگرنه عنوان فایل محدود در اعلان لو می‌رود.
  const restrictedIds = properties
    .filter((p) => p.visibility === "RESTRICTED" && !p.isOfficeFile && p.listedById !== customer.assignedAgentId)
    .map((p) => p.id);
  const granted = await grantedPropertyIds(customer.assignedAgentId, restrictedIds);

  const results: MatchResult[] = [];
  for (const prop of properties) {
    if (dismissedIds.has(prop.id)) continue;
    if (
      prop.visibility === "RESTRICTED" &&
      !prop.isOfficeFile &&
      prop.listedById !== customer.assignedAgentId &&
      !granted.has(prop.id)
    ) continue;
    const scored = scorePair(cust, prop as unknown as PropLike);
    if (!scored) continue;
    if (scored.score >= MATCHING_CONFIG.threshold) {
      results.push({ id: prop.id, score: scored.score, reasons: scored.reasons, breakdown: scored.breakdown, property: prop });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 100);
}

export async function findMatchesForProperty(propertyId: string): Promise<MatchResult[]> {
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    select: {
      id: true, deletedAt: true, dealType: true, type: true, region: true,
      salePriceToman: true, depositToman: true, monthlyRentToman: true, sizeSqm: true, beds: true,
      listedById: true, visibility: true, isOfficeFile: true,
    },
  });
  if (!property || property.deletedAt) return [];

  const prop = property as unknown as PropLike;
  const customers = await prisma.customer.findMany({
    where: {
      deletedAt: null,
      stage: { notIn: ["LOST", "FAILED", "WON"] },
      // فقط سمت تقاضا: خریدار و مستأجر (قانون بهزاد، ۴ دی ۱۴۰۵)
      type: { in: ["BUYER", "TENANT"] },
    },
    select: {
      id: true, assignedAgentId: true, name: true, type: true, preferredDealType: true, preferredType: true,
      preferredArea: true, preferredAreas: true, preferredBeds: true,
      preferredSizeMin: true, preferredSizeMax: true,
      budgetMin: true, budgetMax: true, budgetMaxMonthly: true,
    },
    orderBy: { createdAt: "desc" },
    take: 2000,
  });

  // تطبیق‌های «علاقه‌ای ندارد» از لیست پنهان می‌شوند — داده پاک نمی‌شود
  const dismissed = await prisma.matchDismissal.findMany({
    where: { propertyId },
    select: { customerId: true },
    take: 2000,
  });
  const dismissedIds = new Set(dismissed.map((d) => d.customerId));

  // فایل RESTRICTED فقط با مشتری‌های ثبت‌کننده یا مشاورهای دارای دسترسی
  // تطبیق می‌خورد تا عنوانش در اعلان مشاورهای دیگر نیاید.
  let grantedAgents: Set<string> | null = null;
  if (property.visibility === "RESTRICTED" && !property.isOfficeFile) {
    const rows = await prisma.propertyAccess.findMany({
      where: {
        propertyId,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { userId: true },
    });
    grantedAgents = new Set(rows.map((r) => r.userId));
  }

  const results: MatchResult[] = [];
  for (const cust of customers) {
    if (dismissedIds.has(cust.id)) continue;
    if (grantedAgents && cust.assignedAgentId !== property.listedById && !grantedAgents.has(cust.assignedAgentId)) continue;
    const scored = scorePair(cust as unknown as CustLike, prop);
    if (!scored) continue;
    if (scored.score >= MATCHING_CONFIG.threshold) {
      results.push({ id: cust.id, score: scored.score, reasons: scored.reasons, breakdown: scored.breakdown, customer: cust });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 100);
}

/// رد کردن یک تطبیق («علاقه‌ای ندارد») — فقط ردیف رد ذخیره می‌شود؛
/// مشتری و فایل سر جایشان می‌مانند و با لغو رد، تطبیق دوباره دیده می‌شود.
export async function dismissMatch(customerId: string, propertyId: string, dismissedById: string) {
  await prisma.matchDismissal.upsert({
    where: { customerId_propertyId: { customerId, propertyId } },
    create: { customerId, propertyId, dismissedById },
    update: {},
  });
}

export async function undismissMatch(customerId: string, propertyId: string) {
  await prisma.matchDismissal.deleteMany({ where: { customerId, propertyId } });
}

export async function createMatchNotifications(
  matches: MatchResult[],
  sourceType: "customer" | "property",
  sourceId: string,
  sourceAgentId: string
) {
  // فقط تطبیق‌های قوی (امتیاز ۸۰ به بالا) اعلان می‌شوند؛ تطبیق‌های ضعیف
  // (۷۰ تا ۷۹) فقط در لیست تطبیق فایل/مشتری دیده می‌شوند، نه به‌عنوان اعلان.
  const strong = matches.filter((m) => m.score >= 80);
  if (strong.length === 0) return;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  // نام موجودیت تازه‌ساخته‌شده (منبع تطبیق) یک بار خوانده می‌شود تا متن
  // اعلان، نام مشتری و عنوان فایل را با هم داشته باشد.
  let sourceName: string | null = null;
  if (sourceType === "customer") {
    const src = await prisma.customer.findUnique({ where: { id: sourceId }, select: { name: true } });
    sourceName = src?.name ?? null;
  } else {
    const src = await prisma.property.findUnique({ where: { id: sourceId }, select: { title: true } });
    sourceName = src?.title ?? null;
  }

  // اعلان‌ها به‌ازای هر (کاربر، موجودیت تازه) گروه‌بندی می‌شوند: اگر یک فایل
  // تازه با پنج مشتری تطبیق بخورد، سازندهٔ فایل یک اعلان با هر پنج مورد
  // می‌گیرد، نه پنج اعلان جدا؛ و مشاور هر مشتری هم یک اعلان گروهی می‌گیرد.
  type Group = { userId: string; relatedType: string; relatedId: string; priority: string; kind: "target" | "source"; entries: { label: string; score: number; reasons: string }[] };
  const groups = new Map<string, Group>();
  const sourceRelatedType = sourceType === "customer" ? "Customer" : "Property";
  for (const match of strong) {
    let targetAgentId: string | null = null;
    let custName: string | null = null;
    let propTitle: string | null = null;

    if (sourceType === "customer") {
      custName = sourceName;
      const prop = match.property as { listedById: string; title: string } | undefined;
      if (prop) {
        targetAgentId = prop.listedById;
        propTitle = prop.title;
      }
    } else {
      propTitle = sourceName;
      const cust = match.customer as { assignedAgentId: string; name: string } | undefined;
      if (cust) {
        targetAgentId = cust.assignedAgentId;
        custName = cust.name;
      }
    }

    if (!targetAgentId) continue;
    const score = match.score;
    const reasons = match.reasons.join("، ");
    const priority = score >= 90 ? "HIGH" : "NORMAL";
    // موجودیتِ طرف مقابل، از دید گیرندهٔ اعلان
    const otherLabel = sourceType === "customer"
      ? (propTitle ? `فایل «${propTitle}»` : "فایل")
      : (custName ? `مشتری ${custName}` : "مشتری");

    if (targetAgentId !== sourceAgentId) {
      const key = `${targetAgentId}:${sourceId}:target`;
      let g = groups.get(key);
      if (!g) {
        g = { userId: targetAgentId, relatedType: sourceRelatedType, relatedId: sourceId, priority, kind: "target", entries: [] };
        groups.set(key, g);
      }
      if (score >= 90) g.priority = "HIGH";
      g.entries.push({ label: otherLabel, score, reasons });
    }

    const skey = `${sourceAgentId}:${sourceId}:source`;
    let sg = groups.get(skey);
    if (!sg) {
      sg = { userId: sourceAgentId, relatedType: sourceRelatedType, relatedId: sourceId, priority, kind: "source", entries: [] };
      groups.set(skey, sg);
    }
    if (score >= 90) sg.priority = "HIGH";
    sg.entries.push({ label: otherLabel, score, reasons });
  }
  if (groups.size === 0) return;

  const sourceLabel = sourceType === "customer"
    ? (sourceName ? `مشتری ${sourceName}` : "مشتری")
    : (sourceName ? `فایل «${sourceName}»` : "فایل");
  const rows: { userId: string; type: string; relatedId: string; relatedType: string; priority: string; message: string }[] = [];
  for (const g of groups.values()) {
    const sorted = [...g.entries].sort((a, b) => b.score - a.score);
    const shown = sorted.slice(0, 3).map((e) => `${e.label} (${toFaDigits(String(e.score))}٪ — ${e.reasons})`).join("، ");
    const rest = sorted.length > 3 ? ` و ${toFaDigits(String(sorted.length - 3))} مورد دیگر` : "";
    const message = g.kind === "target"
      ? `برای ${sourceLabel} ${toFaDigits(String(sorted.length))} تطبیق تازه: ${shown}${rest} — برای هماهنگی تماس بگیرید.`
      : `برای ${sourceLabel} ${toFaDigits(String(sorted.length))} تطبیق تازه یافت شد: ${shown}${rest}.`;
    rows.push({ userId: g.userId, type: "MATCH_SUGGESTION", priority: g.priority, relatedType: g.relatedType, relatedId: g.relatedId, message });
  }

  const userIds = [...new Set(rows.map((r) => r.userId))];
  const relatedIds = [...new Set(rows.map((r) => r.relatedId))];
  const existing = await prisma.notification.findMany({
    where: { userId: { in: userIds }, relatedId: { in: relatedIds }, type: "MATCH_SUGGESTION", createdAt: { gte: since } },
    select: { userId: true, relatedId: true },
  });
  const seen = new Set(existing.map((n) => `${n.userId}:${n.relatedId}`));
  const fresh = rows.filter((r) => !seen.has(`${r.userId}:${r.relatedId}`));
  if (fresh.length === 0) return;
  await prisma.notification.createMany({
    data: fresh.map((r) => ({
      userId: r.userId,
      type: "MATCH_SUGGESTION" as never,
      priority: r.priority as never,
      relatedType: r.relatedType,
      relatedId: r.relatedId,
      message: r.message,
    })),
  });
}

type NotificationDeleter = {
  notification: {
    deleteMany: (args: unknown) => Promise<unknown>;
  };
};

/** Delete the match notifications of a file/customer when it is soft-deleted:
 *  the suggestion is meaningless then and its link would 404. */
export async function deleteMatchNotificationsForSource(
  db: NotificationDeleter,
  sourceType: "customer" | "property",
  sourceId: string
) {
  await db.notification.deleteMany({
    where: {
      type: "MATCH_SUGGESTION",
      relatedType: sourceType === "customer" ? "Customer" : "Property",
      relatedId: sourceId,
    },
  });
}

export async function runMatchingForCustomer(customerId: string, agentId: string) {
  // نقد ۷ — تطبیق همگام در مسیر درخواست اجرا می‌شود (بعد از دسته‌ای‌شدن
  // اعلان‌ها و select حداقلی، سریع است). پرچم جعلی MATCHING_ASYNC حذف شد؛
  // صف واقعی (جدول + scheduled function) قدم بعدی است، نه این تغییر.
  const matches = await findMatchesForCustomer(customerId);
  await createMatchNotifications(matches, "customer", customerId, agentId);
  return matches;
}

export async function runMatchingForProperty(propertyId: string, agentId: string) {
  const matches = await findMatchesForProperty(propertyId);
  await createMatchNotifications(matches, "property", propertyId, agentId);
  return matches;
}
