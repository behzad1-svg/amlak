// مشاور همکار (تعاون) در کارت جلسه — حداکثر ۳ نفر
export const MAX_SESSION_CARD_CO_ADVISORS = 3;

/** سقف ساخت کارت جلسه در روز: ۲۰ کارت برای هر سازنده در هر روز تقویمی تهران (SEC-02) — هر کارت تا ۲ پیامک هزینه‌دار می‌فرستد. */
export const MAX_SESSION_CARDS_PER_DAY = 20;

/**
 * شمارهٔ مدیر اصلی (محمد ادیم) — پیامک کارت جلسه همیشه به او هم می‌رود.
 * از متغیر محیطی MAIN_MANAGER_PHONE خوانده می‌شود (SEC-05)؛ نبودنش
 * استارت سرور (instrumentation) و ساخت کارت جلسه را با خطای واضح متوقف
 * می‌کند تا پیامک بی‌صدا قطع نشود.
 */
export function getMainManagerPhone(): string {
  const phone = process.env.MAIN_MANAGER_PHONE?.trim();
  if (!phone) {
    throw new Error(
      "MAIN_MANAGER_PHONE is not set — set the main manager's mobile in .env.local (session-card SMS recipient)",
    );
  }
  return phone;
}

/// یکتاسازی فهرست مشاورهای همکار: خالی‌ها و سازنده کارت حذف، ترتیب حفظ.
/// سقف ۳ نفر اینجا اعمال نمی‌شود — بعد از یکتاسازی با
/// validateSessionCardParticipants چک می‌شود (یافته m-17).
export function normalizeCoAdvisorIds(input: unknown, creatorId?: string): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of input) {
    if (typeof v !== "string") continue;
    const id = v.trim();
    if (!id || id === creatorId || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * اعتبارسنجی شرکت‌کننده‌های کارت جلسه — بعد از یکتاسازی (یافته m-17):
 * - سقف ۳ مشاور همکار روی فهرست یکتاشده شمرده می‌شود، نه آرایهٔ خام؛
 * - مدیر قرارداد نه سازندهٔ کارت است، نه یکی از مشاورهای همکار.
 * null یعنی معتبر؛ در غیر این صورت پیام خطای فارسی.
 */
export function validateSessionCardParticipants(
  creatorId: string,
  cooperatingAdvisorIds: readonly string[],
  contractManagerId: string | null | undefined
): string | null {
  if (cooperatingAdvisorIds.length > MAX_SESSION_CARD_CO_ADVISORS) {
    return "حداکثر ۳ مشاور همکار";
  }
  if (contractManagerId) {
    if (contractManagerId === creatorId) return "مدیر قرارداد نمی‌تواند سازندهٔ کارت باشد";
    if (cooperatingAdvisorIds.includes(contractManagerId))
      return "مدیر قرارداد نمی‌تواند مشاور همکار باشد";
  }
  return null;
}

/// نتیجه جلسه — فیلتر بخش «کارت‌های جلسه» در صفحه معامله‌ها
export type SessionCardOutcomeFilter = "all" | "SUCCESSFUL" | "UNSUCCESSFUL" | "none";

export type SessionCardListItem = {
  id: string;
  customer: { id: string; name: string } | null;
  property: { id: string; title: string; code: string | null } | null;
  advisor: { id: string; name: string } | null;
  scheduledAt: string;
  status: string;
  outcome: string | null;
};

/// فیلتر کارت‌ها بر اساس نتیجه جلسه؛ «none» یعنی هنوز نتیجه‌ای ثبت نشده.
export function filterSessionCardsByOutcome<T extends { outcome?: string | null }>(
  cards: T[],
  filter: SessionCardOutcomeFilter,
): T[] {
  if (filter === "all") return cards;
  if (filter === "none") return cards.filter((c) => !c.outcome);
  return cards.filter((c) => c.outcome === filter);
}

/// دیده‌شدن کارت‌ها در صفحه معامله‌ها: مدیر همه را می‌بیند؛ مشاور فقط کارت‌هایی که خودش سازنده‌شان است.
/// (ای‌پی‌آی کارت جلسه برای مشاور کارت‌های همکار/مدیر قرارداد را هم برمی‌گرداند؛ اینجا باریک‌تر می‌شود.)
export function visibleSessionCardsForDeals<T extends { advisor?: { id: string } | null }>(
  cards: T[],
  isOwner: boolean,
  myId: string,
): T[] {
  if (isOwner) return cards;
  return cards.filter((c) => c.advisor?.id === myId);
}
