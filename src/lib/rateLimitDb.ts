// نقد ۱۳ — محدودیت نرخ ورود با پشتوانهٔ دیتابیس (جدول RateLimitHit).
// اگر جدول نباشد، به محدودیت درون‌حافظه‌ای برمی‌گردد تا ورود هیچ‌وقت قفل نشود.
// پنجره: ۱۵ دقیقه؛ سقف: ۲۰ تلاش ناموفق برای هر IP (دفتر مشترک) و ۵ تلاش برای هر شماره تماس از هر IP.
// فقط تلاش های ناموفق شمرده می شوند: اول سطل ها چک می شوند (بدون ثبت)،
// و فقط در صورت شکست احراز هویت یک ضربه ثبت می شود.
// سطل تلفن ترکیبی است (شماره + IP) تا تلاش ناموفق از یک IP، شماره یک مشاور
// را برای بقیه قفل نکند؛ سطل صرف IP تنگ نمی شود (دفتر یک IP مشترک دارد).
// جدا از آن، یک سطل صرف تلفن (login:phone-only:<phone>، سقف ۵۰) هم چک می‌شود
// تا چرخش IP نتواند با ۵ تلاش تازه برای هر IP یک شماره را بی‌نهایت حدس بزند؛
// سقفش عمداً بالاست تا استفادهٔ عادی دفتر مشترک هرگز قفل نشود.
import { prisma } from "@/lib/prisma";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_IP = 20;
const MAX_ATTEMPTS_PHONE = 5;
const MAX_ATTEMPTS_PHONE_ONLY = 50;
// SEC-03: سطل صرف تلفن برای بازیابی رمز سقف جداگانهٔ ۵ دارد — هر درخواست
// کد یک پیامک هزینه‌دار است، پس سقف ۵۰ لاگین اینجا اعمال نمی‌شود.
const MAX_FORGOT_PHONE_ONLY = 5;

/** سقف هر کلید: IP بیست تلاش، سطل صرف تلفن لاگین پنجاه تلاش، سطل صرف تلفن بازیابی رمز پنج تلاش، بقیه (شماره تماس، ساده یا ترکیبی با IP) پنج تلاش. */
export function rateLimitForKey(key: string): number {
  if (key.startsWith("login:phone-only:")) return MAX_ATTEMPTS_PHONE_ONLY;
  if (key.startsWith("forgot:phone-only:")) return MAX_FORGOT_PHONE_ONLY;
  if (key.startsWith("login:ip:") || key.startsWith("forgot:ip:")) return MAX_ATTEMPTS_IP;
  return MAX_ATTEMPTS_PHONE;
}

/** کلید سطل IP برای بازیابی رمز: forgot:ip:<ip> — سقف ۲۰. */
export function forgotIpRateLimitKey(ip: string): string {
  return `forgot:ip:${ip}`;
}

/** کلید سطل تلفن برای بازیابی رمز: ترکیبی با IP — forgot:phone:<phone>:<ip>؛
 *  وقتی IP در دسترس نیست، به کلید صرف تلفن برمی‌گردد. سقف ۵. */
export function forgotPhoneRateLimitKey(phone: string, ip: string | null): string {
  return ip ? `forgot:phone:${phone}:${ip}` : `forgot:phone:${phone}`;
}

/** کلید سطل صرف تلفن برای بازیابی رمز: forgot:phone-only:<phone> — مستقل
 *  از IP، سقف ۵ (SEC-03)؛ تا چرخش IP نتواند سقف ۵ تایی شماره را دور بزند. */
export function forgotPhoneOnlyRateLimitKey(phone: string): string {
  return `forgot:phone-only:${phone}`;
}

/** کلید سطل IP: login:ip:<ip> — سقف ۲۰؛ دفتر یک IP مشترک دارد و تنگ نمی شود. */
export function ipRateLimitKey(ip: string): string {
  return `login:ip:${ip}`;
}

/**
 * کلید سطل تلفن: ترکیبی با IP — login:phone:<phone>:<ip> — تا تلاش های ناموفق
 * از یک IP، شماره همان مشاور را برای بقیه قفل نکند. وقتی IP در دسترس نیست
 * (TRUSTED_PROXY خاموش)، به کلید صرف تلفن برمی گردد.
 */
export function phoneRateLimitKey(phone: string, ip: string | null): string {
  return ip ? `login:phone:${phone}:${ip}` : `login:phone:${phone}`;
}

/**
 * کلید سطل صرف تلفن: login:phone-only:<phone> — مستقل از IP، سقف ۵۰.
 * جدا از سطل ترکیبی چک و ثبت می‌شود تا چرخش IP نتواند سقف ۵ تایی
 * هر شماره را دور بزند؛ سقف ۵۰ آن‌قدر بالاست که استفادهٔ عادی
 * (چند مشاور پشت یک IP مشترک، چند خطای تایپی) هرگز قفل نشود.
 */
export function phoneOnlyRateLimitKey(phone: string): string {
  return `login:phone-only:${phone}`;
}

// Fallback درون‌حافظه‌ای — فقط وقتی جدول در دسترس نیست
const mem = new Map<string, { count: number; resetAt: number }>();

// جاروکنندهٔ دوره‌ای ورودی‌های منقضی — تا fallback در غیاب جدول بی‌مرز رشد نکند.
const memSweeper = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of mem) if (now > v.resetAt) mem.delete(k);
}, 60_000);
// unref تا تایمر پروسه را باز نگه ندارد
if (typeof (memSweeper as unknown as { unref?: unknown }).unref === "function") {
  (memSweeper as unknown as { unref: () => void }).unref();
}

function memCheck(key: string): boolean {
  const now = Date.now();
  const cur = mem.get(key);
  if (!cur || now > cur.resetAt) return true;
  return cur.count < rateLimitForKey(key);
}

/** ثبت در حافظه و برگرداندن تعداد تازه. */
function memRecord(key: string, windowMs: number = WINDOW_MS): { count: number; resetAt: number } {
  const now = Date.now();
  const cur = mem.get(key);
  if (!cur || now > cur.resetAt) {
    const rec = { count: 1, resetAt: now + windowMs };
    mem.set(key, rec);
    return rec;
  }
  cur.count += 1;
  return cur;
}

/** چک بدون ثبت: آیا این کلید هنوز زیر سقف است؟ */
export async function checkRateLimitDb(key: string): Promise<boolean> {
  try {
    const rec = await prisma.rateLimitHit.findUnique({ where: { key } });
    if (!rec) return true;
    if (Date.now() - rec.windowStart.getTime() > WINDOW_MS) return true;
    return rec.count < rateLimitForKey(key);
  } catch (e) {
    console.error("[rate-limit] DB check fallback to memory:", e instanceof Error ? e.message : "");
    return memCheck(key);
  }
}

/** ثبت یک تلاش ناموفق (فقط در صورت شکست احراز هویت صدا می‌شود) و برگرداندن تعداد تازه. */
async function upsertRateLimitHit(
  key: string,
  windowMs: number,
): Promise<{ count: number; windowStart: Date }> {
  const now = new Date();
  try {
    // یک دستور اتمیک INSERT ... ON CONFLICT: در پنجرهٔ زنده +۱،
    // در پنجرهٔ منقضی شمارش از ۱ شروع می‌شود — دو درخواست هم‌زمان دیگر
    // نمی‌توانند هر دو پنجرهٔ تازه با تعداد ۱ بسازند و یک ضربه گم شود.
    const threshold = new Date(now.getTime() - windowMs);
    // ستون‌ها timestamp بدون منطقه‌اند؛ زمان صریح UTC نوشته می‌شود تا تبدیل منطقهٔ نشست دیتابیس پنجره و زمان تلاش دوباره را جابه‌جا نکند
    const rows = await prisma.$queryRaw<{ count: number; windowStart: Date }[]>`
      INSERT INTO "RateLimitHit" ("key", "windowStart", "count", "updatedAt")
      VALUES (${key}, ${now}::timestamptz AT TIME ZONE 'UTC', 1, ${now}::timestamptz AT TIME ZONE 'UTC')
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimitHit"."windowStart" >= ${threshold}::timestamptz AT TIME ZONE 'UTC'
          THEN "RateLimitHit"."count" + 1 ELSE 1 END,
        "windowStart" = CASE WHEN "RateLimitHit"."windowStart" >= ${threshold}::timestamptz AT TIME ZONE 'UTC'
          THEN "RateLimitHit"."windowStart" ELSE ${now}::timestamptz AT TIME ZONE 'UTC' END,
        "updatedAt" = ${now}::timestamptz AT TIME ZONE 'UTC'
      RETURNING "count", "windowStart"
    `;
    if (rows[0]) return { count: rows[0].count, windowStart: new Date(rows[0].windowStart) };
    throw new Error("rate limit upsert returned no row");
  } catch (e) {
    console.error("[rate-limit] DB record fallback to memory:", e instanceof Error ? e.message : "");
    const rec = memRecord(key, windowMs);
    return { count: rec.count, windowStart: new Date(rec.resetAt - windowMs) };
  }
}

/** ثبت یک تلاش ناموفق (فقط در صورت شکست احراز هویت صدا می‌شود) و برگرداندن تعداد تازه. */
export async function recordRateLimitDb(key: string): Promise<number> {
  return (await upsertRateLimitHit(key, WINDOW_MS)).count;
}

/**
 * مصرف یک واحد از سطل عمومی مسیرهای احرازشده (مرحله ۴ سخت‌سازی).
 * پنجره ثابت از اولین درخواست شروع می‌شود؛ درخواست ردشده هم شمرده می‌شود
 * ولی پنجره را تمدید نمی‌کند. کلید باید یکتا برای هر سطل+کاربر باشد.
 */
export async function consumeRateLimitDb(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; count: number; retryAfterSeconds: number }> {
  const { count, windowStart } = await upsertRateLimitHit(key, windowMs);
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowStart.getTime() + windowMs - Date.now()) / 1000),
  );
  return { allowed: count <= limit, count, retryAfterSeconds };
}

/** پاک‌سازی دوره‌ای ردیف‌های منقضی‌شدهٔ جدول — فرصت‌طلبانه روی ورود موفق صدا می‌شود
 *  تا جدول با کلیدهای مرده بی‌مرز رشد نکند (هر کلید یک ردیف دارد، ولی کلیدهای
 *  ناموفقِ همیشگی برای همیشه می‌ماندند). */
export async function cleanupExpiredRateLimitDb(): Promise<void> {
  try {
    await prisma.rateLimitHit.deleteMany({ where: { windowStart: { lt: new Date(Date.now() - 2 * 60 * 60 * 1000) } } });
  } catch (e) {
    console.error("[rate-limit] DB cleanup failed:", e instanceof Error ? e.message : "");
  }
}

/** پاک‌کردن شمارندهٔ تلاش‌های ناموفق — بعد از ورود موفق صدا می‌شود. */
export async function clearRateLimitDb(...keys: string[]): Promise<void> {
  for (const key of keys) mem.delete(key);
  if (keys.length === 0) return;
  try {
    await prisma.rateLimitHit.deleteMany({ where: { key: { in: keys } } });
  } catch (e) {
    console.error("[rate-limit] DB clear failed:", e instanceof Error ? e.message : "");
  }
}
