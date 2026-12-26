import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import {
  IDLE_TIMEOUT_MS,
  SERVER_ACTIVITY_THROTTLE_MS,
  isIdleExpired,
  shouldRecordActivity,
} from "./idleTimeout";
import {
  COOKIE_NAME,
  JWTPayload,
  authCookieOptions,
  clearAuthCookieOptions,
  signToken,
  verifyToken,
} from "./jwt";

export type { JWTPayload };
export { signToken, verifyToken, clearAuthCookieOptions, COOKIE_NAME as COOKIE_NAME_EXPORT };

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function validateSession(token: string | undefined | null) {
  if (!token) return null;
  const payload = await verifyToken(token);
  if (!payload) return null;
  // فقط فیلدهای لازم برای بررسی جلسه — هرگز passwordHash خوانده نمی‌شود
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, name: true, role: true, active: true, tokenVersion: true, permissions: true, lastActivityAt: true, isContractManager: true, rulesAcceptedAt: true },
  });
  if (!user || !user.active) return null;
  if (user.tokenVersion !== payload.tokenVersion) return null;
  // SEC-01: بی‌فعالیتی سمت سرور — نشستِ بیش از ۲۰ دقیقه بی‌فعالیت
  // (همان سقف کلاینت، IDLE_TIMEOUT_MS) رد می‌شود، حتی اگر توکن ۲۴ ساعته
  // هنوز معتبر باشد. lastActivityAt خالی یعنی ورود تازه/پیش از مهاجرت —
  // منقضی حساب نمی‌شود تا کاربر بی‌دلیل بیرون انداخته نشود.
  const now = Date.now();
  if (user.lastActivityAt && isIdleExpired(user.lastActivityAt.getTime(), now, IDLE_TIMEOUT_MS)) return null;
  // ثبت فعالیت سمت سرور — فقط وقتی throttle پنج‌دقیقه‌ای رد شده، تا هر
  // درخواست یک نوشتن در دیتابیس نشود؛ خرابی‌اش جلسه را خراب نمی‌کند.
  if (shouldRecordActivity(user.lastActivityAt?.getTime() ?? null, now, SERVER_ACTIVITY_THROTTLE_MS)) {
    await prisma.user
      .update({ where: { id: user.id }, data: { lastActivityAt: new Date(now) } })
      .catch(() => {});
  }
  return { user, payload };
}

export async function getSessionFromCookies() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return validateSession(token);
}

export async function setAuthCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, authCookieOptions());
}

export async function clearAuthCookie() {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, "", clearAuthCookieOptions());
}

/** Invalidate all outstanding JWTs for this user (logout, password change, deactivate). */
export async function invalidateUserTokens(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
  });
}
