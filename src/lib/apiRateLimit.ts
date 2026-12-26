// مرحله ۴ سخت‌سازی — Rate Limit مسیرهای سنگینِ کاربر واردشده.
// سقف‌ها برای دفتر ۱۵ تا ۲۰ نفره و استفادهٔ عادی تنظیم شده‌اند: آن‌قدر بالا
// که مشاور در کار روزمره به آن نرسد، ولی حلقهٔ اشتباهی یا سوءاستفاده از
// یک حساب متوقف شود. سطل برای هر کاربر جداست تا یک نفر بقیه را قفل نکند.
// مسیرهای ورود/فراموشی رمز سطل‌های حساس خودشان را در rateLimitDb دارند و
// اینجا دست نمی‌خورند.
import { NextResponse } from "next/server";
import { consumeRateLimitDb } from "@/lib/rateLimitDb";
import { toFaDigits } from "@/lib/utils";

export type ApiRateBucket =
  | "admin-export"
  | "admin-backup"
  | "attendance-export"
  | "performance-report"
  | "accounting-read"
  | "matching"
  | "image-upload"
  | "customer-search"
  | "property-search"
  | "phonebook-search"
  | "handover-write"
  | "change-password"
  | "leave-create"
  | "customer-create";

/** سقف هر سطل در یک ساعت برای هر کاربر. */
export const API_RATE_LIMITS: Record<ApiRateBucket, { limit: number; windowMs: number }> = {
  // خروجی CSV کامل مشتری/ملک — مدیر در روز چند بار بیشتر نمی‌گیرد
  "admin-export": { limit: 10, windowMs: 60 * 60 * 1000 },
  // بکاپ دستی pg_dump — علاوه بر قفل تک‌اجرای موجود
  "admin-backup": { limit: 5, windowMs: 60 * 60 * 1000 },
  // خروجی ورود و خروج تا ۹۳ روز
  "attendance-export": { limit: 30, windowMs: 60 * 60 * 1000 },
  // گزارش عملکرد: چند کوئری تجمیعی و جزئیات ۹۰ روزه
  "performance-report": { limit: 120, windowMs: 60 * 60 * 1000 },
  // خواندن‌های حسابداری (خلاصه/کمیسیون/مشاوران) — صفحه هر بار چندتایی می‌خواند
  "accounting-read": { limit: 300, windowMs: 60 * 60 * 1000 },
  // تطبیق مشتری/ملک روی کل مجموعهٔ فعال حساب می‌کند
  matching: { limit: 300, windowMs: 60 * 60 * 1000 },
  // آپلود و پردازش عکس (هر درخواست تا ۱۰ عکس ۱۰ مگابایتی)
  "image-upload": { limit: 60, windowMs: 60 * 60 * 1000 },
  // جست‌وجوهای تایپی — سقف بالا تا تایپ و فیلتر عادی گیر نکند
  "customer-search": { limit: 1200, windowMs: 60 * 60 * 1000 },
  "property-search": { limit: 1200, windowMs: 60 * 60 * 1000 },
  "phonebook-search": { limit: 1200, windowMs: 60 * 60 * 1000 },
  // ثبت/ویرایش صورت‌جلسه با عکس — سقف ضد حلقه و DoS حافظه
  "handover-write": { limit: 60, windowMs: 60 * 60 * 1000 },
  // تلاش رمز فعلی هنگام تغییر رمز — ضد حدس رمز
  "change-password": { limit: 10, windowMs: 60 * 60 * 1000 },
  // ثبت مرخصی (هر ثبت پیامک به مدیر می‌فرستد) — سقف روزانهٔ عملی
  "leave-create": { limit: 20, windowMs: 24 * 60 * 60 * 1000 },
  // ساخت مشتری — محدودکردن شمارش شمارهٔ مالک‌ها (اوراکل یکتایی)
  "customer-create": { limit: 120, windowMs: 60 * 60 * 1000 },
};

export function apiRateLimitKey(bucket: ApiRateBucket, userId: string): string {
  return `api:${bucket}:${userId}`;
}

/**
 * اگر کاربر از سقف سطل گذشته باشد پاسخ ۴۲۹ فارسی برمی‌گرداند، وگرنه null.
 * در مسیر، بعد از احراز هویت و بررسی دسترسی صدا زده شود تا درخواست
 * بی‌اجازه سهمیهٔ کاربر را مصرف نکند.
 */
export async function enforceApiRateLimit(
  bucket: ApiRateBucket,
  userId: string,
): Promise<NextResponse | null> {
  const { limit, windowMs } = API_RATE_LIMITS[bucket];
  const { allowed, retryAfterSeconds } = await consumeRateLimitDb(
    apiRateLimitKey(bucket, userId),
    limit,
    windowMs,
  );
  if (allowed) return null;
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return NextResponse.json(
    {
      error: `درخواست‌های این بخش بیش از حد شده است؛ حدود ${toFaDigits(String(minutes))} دقیقه دیگر دوباره تلاش کنید.`,
      retryAfterSeconds,
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}
