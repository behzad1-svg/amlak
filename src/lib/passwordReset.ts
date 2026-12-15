// بازیابی رمز با پیامک — ثابت‌ها و کمک‌های مشترک سه مسیر forgot-password
// (درخواست کد، بررسی کد، تنظیم رمز تازه).
import { randomInt } from "node:crypto";
import {
  checkRateLimitDb,
  forgotIpRateLimitKey,
  forgotPhoneOnlyRateLimitKey,
  forgotPhoneRateLimitKey,
  rateLimitForKey,
  recordRateLimitDb,
} from "./rateLimitDb";

/** اعتبار کد بازیابی: ۱۰ دقیقه. */
export const RESET_CODE_TTL_MS = 10 * 60 * 1000;
/** پس از این‌قدر تلاش ناموفق برای یک کد، کد باطل می‌شود. */
export const RESET_CODE_MAX_ATTEMPTS = 5;

/** کد ۶ رقمی تصادفی — صفر اول ندارد (۱۰۰۰۰۰ تا ۹۹۹۹۹۹). */
export function generateResetCode(): string {
  return String(randomInt(100000, 1000000));
}

export interface ForgotRateLimitKeys {
  ipKey: string | null;
  phoneKey: string;
  phoneOnlyKey: string;
}

export function forgotRateLimitKeys(phone: string, ip: string | null): ForgotRateLimitKeys {
  return {
    ipKey: ip ? forgotIpRateLimitKey(ip) : null,
    phoneKey: forgotPhoneRateLimitKey(phone, ip),
    phoneOnlyKey: forgotPhoneOnlyRateLimitKey(phone),
  };
}

/** چک بدون ثبت: آیا هر سه سطل هنوز زیر سقف‌اند؟ */
export async function checkForgotRateLimit(keys: ForgotRateLimitKeys): Promise<boolean> {
  const [ipAllowed, phoneAllowed, phoneOnlyAllowed] = await Promise.all([
    keys.ipKey ? checkRateLimitDb(keys.ipKey) : Promise.resolve(true),
    checkRateLimitDb(keys.phoneKey),
    checkRateLimitDb(keys.phoneOnlyKey),
  ]);
  return ipAllowed && phoneAllowed && phoneOnlyAllowed;
}

/** ثبت یک ضربه در هر سه سطل؛ true یعنی دست‌کم یک سطل از سقف رد شد. */
export async function recordForgotAttempt(keys: ForgotRateLimitKeys): Promise<boolean> {
  const [ipCount, phoneCount, phoneOnlyCount] = await Promise.all([
    keys.ipKey ? recordRateLimitDb(keys.ipKey) : Promise.resolve(0),
    recordRateLimitDb(keys.phoneKey),
    recordRateLimitDb(keys.phoneOnlyKey),
  ]);
  return (
    (keys.ipKey ? ipCount > rateLimitForKey(keys.ipKey) : false) ||
    phoneCount > rateLimitForKey(keys.phoneKey) ||
    phoneOnlyCount > rateLimitForKey(keys.phoneOnlyKey)
  );
}

export const FORGOT_RATE_LIMIT_MESSAGE = "تعداد تلاش بیش از حد مجاز است، لطفاً ۱۵ دقیقهٔ دیگر تلاش کنید";


type ResetCodeDb = {
  passwordResetCode: {
    updateMany: (args: unknown) => Promise<{ count: number }>;
  };
};

/**
 * ادعای اتمیک یک تلاش برای کد بازیابی — پیش از مقایسه کد.
 * یک updateMany شرطی در دیتابیس: فقط اگر همان کد (codeHash) هنوز معتبر
 * است و تلاش‌ها زیر سقف‌اند، شمارنده یکی زیاد می‌شود. درخواست‌های موازی
 * هر کدام یا ادعا را می‌برند یا count=0 می‌گیرند، پس موج هم‌زمان از سقف
 * ۵ تلاش رد نمی‌شود. خروجی true یعنی این درخواست حق مقایسه کد دارد.
 */
export async function claimResetCodeAttempt(
  db: ResetCodeDb,
  phone: string,
  codeHash: string,
  opts: { requireVerified?: boolean } = {}
): Promise<boolean> {
  const { count } = await db.passwordResetCode.updateMany({
    where: {
      phone,
      codeHash,
      attempts: { lt: RESET_CODE_MAX_ATTEMPTS },
      expiresAt: { gt: new Date() },
      ...(opts.requireVerified ? { verifiedAt: { not: null } } : {}),
    },
    data: { attempts: { increment: 1 } },
  });
  return count === 1;
}
