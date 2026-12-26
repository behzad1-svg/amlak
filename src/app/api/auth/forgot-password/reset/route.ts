// بازیابی رمز با پیامک — مرحلهٔ ۳: تنظیم رمز تازه با کد تاییدشده.
// کد یک بار مصرف است؛ پس از تنظیم رمز، همهٔ نشست‌های قبلی کاربر با
// افزایش tokenVersion بی‌اعتبار می‌شوند (مثل ریست رمز توسط مدیر).
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, invalidateUserTokens, verifyPassword } from "@/lib/auth";
import { forgotPasswordResetSchema } from "@/lib/validation";
import { clientIpFromHeaders } from "@/lib/clientIp";
import { toEnDigits } from "@/lib/utils";
import { createAuditLog } from "@/lib/audit";
import {
  FORGOT_RATE_LIMIT_MESSAGE,
  RESET_CODE_MAX_ATTEMPTS,
  checkForgotRateLimit,
  claimResetCodeAttempt,
  forgotRateLimitKeys,
  recordForgotAttempt,
} from "@/lib/passwordReset";

const NOT_VERIFIED_MESSAGE = "کد تایید نشده یا منقضی شده است — دوباره درخواست بدهید.";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (body && typeof body.phone === "string") body.phone = toEnDigits(body.phone);
  const parsed = forgotPasswordResetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const { phone, code, newPassword } = parsed.data;

  const keys = forgotRateLimitKeys(phone, clientIpFromHeaders(req.headers));
  if (!(await checkForgotRateLimit(keys))) {
    return NextResponse.json({ error: FORGOT_RATE_LIMIT_MESSAGE }, { status: 429 });
  }

  const fail = async () => {
    if (await recordForgotAttempt(keys)) {
      return NextResponse.json({ error: FORGOT_RATE_LIMIT_MESSAGE }, { status: 429 });
    }
    return NextResponse.json({ error: NOT_VERIFIED_MESSAGE }, { status: 400 });
  };

  const row = await prisma.passwordResetCode.findUnique({ where: { phone } });
  if (!row || !row.verifiedAt || row.expiresAt.getTime() <= Date.now()) {
    if (row) await prisma.passwordResetCode.delete({ where: { phone } }).catch((e) => console.error("[forgot-password] cleanup of expired reset code failed:", e));
    return fail();
  }
  // کدِ تأییدشده (verifiedAt) حتی اگر تلاش پنجم بوده باشد معتبر است؛
  // سقف تلاش برای حدس‌زدن است، نه برای کد درستِ تأییدشده.
  if (!row.verifiedAt && row.attempts >= RESET_CODE_MAX_ATTEMPTS) {
    await prisma.passwordResetCode.delete({ where: { phone } }).catch((e) => console.error("[forgot-password] cleanup of max-attempt reset code failed:", e));
    return fail();
  }
  // ادعای اتمیک تلاش پیش از مقایسه — موج موازی از سقف رد نمی‌شود
  const claimed = await claimResetCodeAttempt(prisma as never, phone, row.codeHash, { requireVerified: true });
  if (!claimed) {
    return fail();
  }
  const ok = await verifyPassword(code, row.codeHash);
  if (!ok) {
    if (row.attempts + 1 >= RESET_CODE_MAX_ATTEMPTS) {
      await prisma.passwordResetCode.deleteMany({ where: { phone, codeHash: row.codeHash, attempts: { gte: RESET_CODE_MAX_ATTEMPTS } } }).catch((e) => console.error("[forgot-password] cleanup of max-attempt reset code failed:", e));
    }
    return fail();
  }

  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user || !user.active) {
    await prisma.passwordResetCode.delete({ where: { phone } }).catch((e) => console.error("[forgot-password] cleanup of reset code for unknown/inactive user failed:", e));
    return fail();
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword) },
  });
  await invalidateUserTokens(user.id);
  await prisma.passwordResetCode.delete({ where: { phone } }).catch((e) => console.error("[forgot-password] cleanup of used reset code failed:", e));
  await createAuditLog({
    actorId: user.id,
    action: "PASSWORD_RESET_VIA_SMS",
    entityType: "User",
    entityId: user.id,
  });
  return NextResponse.json({ ok: true, message: "رمز عبور تغییر کرد — حالا وارد شوید." });
}
