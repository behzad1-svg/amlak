// آی‌پی‌های یادگرفته‌شدهٔ دفتر — ذخیره و خواندن از جدول LearnedOfficeIp.
// منطق خالصِ تطبیق/انقضا در src/lib/attendance.ts است؛ اینجا فقط دیتابیس است.
import { isIP } from "node:net";
import { prisma } from "./prisma";
import { LEARNED_OFFICE_IP_TTL_MS, unexpiredLearnedIps, type LearnedOfficeIpEntry, type LearnedOfficeIpSource } from "./attendance";

export interface LearnedOfficeIpView extends LearnedOfficeIpEntry {
  learnedAt: Date;
  learnedFromUserName: string | null;
  source: string;
}

/** آی‌پی را به شکل یکتا دربیاور — trim + حروف کوچک (برای IPv6). */
function normalizeIp(ip: string): string {
  return ip.trim().toLowerCase();
}

/**
 * فهرست آی‌پی‌های یادگرفته‌شدهٔ هنوز معتبر، تازه‌ترین اول، با نامِ یادگیرنده.
 * منقضی‌شده‌ها همان موقع حذف می‌شوند (هرسِ تنبل — بدون کرون).
 */
export async function getLearnedOfficeIps(now: Date = new Date()): Promise<LearnedOfficeIpView[]> {
  await prisma.learnedOfficeIp.deleteMany({ where: { expiresAt: { lte: now } } });
  const rows = await prisma.learnedOfficeIp.findMany({
    where: { expiresAt: { gt: now } },
    orderBy: { learnedAt: "desc" },
    include: { learnedFromUser: { select: { name: true } } },
  });
  return unexpiredLearnedIps(
    rows.map((r) => ({ ip: r.ip, expiresAt: r.expiresAt })),
    now
  ).map((e) => {
    const row = rows.find((r) => r.ip === e.ip)!;
    return {
      ip: row.ip,
      expiresAt: row.expiresAt,
      learnedAt: row.learnedAt,
      learnedFromUserName: row.learnedFromUser?.name ?? null,
      source: row.source,
    };
  });
}

/**
 * یادگیری یک آی‌پی: اگر از پیش هست، اعتبارش از همین لحظه ۴۸ ساعت تازه
 * می‌شود؛ اگر نیست، ساخته می‌شود. آی‌پی نامعتبر خطا می‌دهد — مسیرِ ورود
 * فقط آی‌پیِ خوانده‌شده از هدر را می‌دهد، پس نامعتبر نمی‌رسد.
 */
export async function learnOfficeIp(ip: string, userId: string, now: Date = new Date(), source: LearnedOfficeIpSource = "GPS"): Promise<void> {
  const clean = normalizeIp(ip);
  if (isIP(clean) === 0) throw new Error("آی‌پی معتبر نیست.");
  const expiresAt = new Date(now.getTime() + LEARNED_OFFICE_IP_TTL_MS);
  await prisma.learnedOfficeIp.upsert({
    where: { ip: clean },
    update: { learnedAt: now, expiresAt, learnedFromUserId: userId, source },
    create: { ip: clean, learnedAt: now, expiresAt, learnedFromUserId: userId, source },
  });
}

/** حذف یک آی‌پیِ یادگرفته‌شده (مدیر) — بود یا نبود، true یعنی ردیفی حذف شد. */
export async function removeLearnedOfficeIp(ip: string): Promise<boolean> {
  const clean = normalizeIp(ip);
  if (!clean) return false;
  const r = await prisma.learnedOfficeIp.deleteMany({ where: { ip: clean } });
  return r.count > 0;
}
