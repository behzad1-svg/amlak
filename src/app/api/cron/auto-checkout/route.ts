import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidCronSecret } from "@/lib/cronAuth";
import { getAttendanceSettings } from "@/lib/settings";
import {
  isAutoCheckoutDue,
  sessionEndInstant,
  type AttendanceSessionKey,
} from "@/lib/attendance";

export const dynamic = "force-dynamic";

/**
 * خروج خودکار — فقط با رمز کرون سرور فراخوانی می‌شود.
 * GET /api/cron/auto-checkout با هدر x-cron-secret برابر CRON_SECRET
 * رکوردهای بازی که ورود دارند و خروج ندارند و مهلت خروجشان (یک ساعت پس
 * از پایان شیفت) گذشته است را می‌بندد: ساعت خروجِ ثبت‌شده پایان شیفت
 * است (۱۳:۰۰ صبح / ۲۱:۰۰ عصر) و checkOutBySystem = true تا در جدول و
 * گزارش معلوم باشد سیستم بسته، نه خود مشاور. رکوردهای روزهای گذشته هم
 * بسته می‌شوند (جبرانِ اجرا نشدن کرون)؛ اجرای دوباره چیزی را عوض
 * نمی‌کند چون فقط رکوردهای بدون خروج لمس می‌شوند. مرخصی و روزی که
 * اصلاً ورود ثبت نشده رکورد بازی ندارند و دست نمی‌خورند.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "خروج خودکار زمان‌بندی‌شده پیکربندی نشده است" }, { status: 503 });
  }
  if (!isValidCronSecret(req.headers.get("x-cron-secret"), secret)) {
    return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: 401 });
  }

  const settings = await getAttendanceSettings();
  const now = new Date();
  const open = await prisma.attendance.findMany({
    where: { checkInAt: { not: null }, checkOutAt: null },
    select: { id: true, userId: true, date: true, session: true },
  });

  const due: { id: string; userId: string; date: Date; session: AttendanceSessionKey; checkOutAt: Date }[] = [];
  for (const r of open) {
    const session = r.session as AttendanceSessionKey;
    const end = sessionEndInstant(r.date, session, settings);
    if (end === null) continue;
    if (!isAutoCheckoutDue(now, r.date, session, settings)) continue;
    due.push({ id: r.id, userId: r.userId, date: r.date, session, checkOutAt: end });
  }

  const names = new Map<string, string>();
  if (due.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: [...new Set(due.map((d) => d.userId))] } },
      select: { id: true, name: true },
    });
    for (const u of users) names.set(u.id, u.name);
    for (const d of due) {
      await prisma.attendance.update({
        where: { id: d.id },
        data: { checkOutAt: d.checkOutAt, checkOutBySystem: true },
      });
    }
  }

  return NextResponse.json({
    ok: true,
    closed: due.length,
    skipped: open.length - due.length,
    closedRecords: due.map((d) => ({
      user: names.get(d.userId) ?? d.userId,
      date: d.date.toISOString().slice(0, 10),
      session: d.session,
      checkOutAt: d.checkOutAt.toISOString(),
    })),
  });
}
