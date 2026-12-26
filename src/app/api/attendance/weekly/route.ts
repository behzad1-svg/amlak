// گزارش هفتگی ساعت حضور — مدیر همه را می‌بیند، مشاور فقط خودش را.
// هفتهٔ شمسی است؛ پارامتر week یک تاریخ شمسی (YYYY-MM-DD) است و به شنبهٔ
// همان هفته چسبانده می‌شود؛ پیش‌فرض هفتهٔ جاری. جمعه در هفته نیست.
// هر مشاور: جمع ساعت هفته (خروج − ورود هر شیفت)، شمار شیفت‌های غایب،
// جمع دقیقه‌های تاخیر — مرتب از پرساعت‌ترین به کم‌ساعت‌ترین؛ اگر ساعت
// برابر بود کم‌غیبت‌ترین، بعد کم‌تاخیرترین اول است.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import {
  getTodayJalali,
  isValidJalaliDate,
  jalaliToGregorian,
  MONTH_NAMES,
  toPersianDigits,
} from "@/lib/jalali";
import {
  aggregateWeeklyHours,
  getWeekSaturday,
  jalaliWeekDays,
  sortReportUsers,
  tehranDateOnly,
  WEEKDAY_NAMES_SAT_FIRST,
  type LeaveScope,
} from "@/lib/attendance";

export async function GET(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const now = new Date();
  const todayJ = getTodayJalali(now);

  const weekParam = req.nextUrl.searchParams.get("week");
  const m = weekParam ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekParam) : null;
  let weekJ = todayJ;
  if (m) {
    const jy = Number(m[1]);
    const jm = Number(m[2]);
    const jd = Number(m[3]);
    if (!isValidJalaliDate(jy, jm, jd)) {
      return NextResponse.json({ error: "هفته معتبر نیست." }, { status: 400 });
    }
    weekJ = { jy, jm, jd };
  }
  const saturday = getWeekSaturday(weekJ);
  const weekDays = jalaliWeekDays(saturday);
  const weekStart = jalaliToGregorian(saturday.jy, saturday.jm, saturday.jd);
  const weekStartDate = new Date(Date.UTC(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate()));
  const weekEndDate = new Date(weekStartDate.getTime() + 5 * 24 * 60 * 60 * 1000);
  const todayStr = tehranDateOnly(now).toISOString().slice(0, 10);

  const isOwner = session.user.role === "OWNER";
  const users = isOwner
    ? await prisma.user.findMany({
        where: { active: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    : [{ id: session.user.id, name: session.user.name }];
  const ids = users.map((u) => u.id);

  const [records, leaves] = await Promise.all([
    prisma.attendance.findMany({
      where: { userId: { in: ids }, date: { gte: weekStartDate, lte: weekEndDate }, checkInAt: { not: null } },
      select: { userId: true, date: true, session: true, checkInAt: true, checkOutAt: true, lateMinutes: true },
    }),
    prisma.leave.findMany({
      where: { userId: { in: ids }, date: { gte: weekStartDate, lte: weekEndDate } },
      select: { userId: true, date: true, scope: true },
    }),
  ]);

  const daysOut = weekDays.map((j, i) => {
    const g = new Date(weekStartDate.getTime() + i * 24 * 60 * 60 * 1000);
    return {
      date: g.toISOString().slice(0, 10),
      jalali: j,
      weekday: WEEKDAY_NAMES_SAT_FIRST[i],
    };
  });

  const usersOut = users.map((u) => {
    const mine = records
      .filter((r) => r.userId === u.id)
      .map((r) => ({
        userId: r.userId,
        date: r.date.toISOString().slice(0, 10),
        session: r.session,
        checkInAt: r.checkInAt,
        checkOutAt: r.checkOutAt,
        lateMinutes: r.lateMinutes,
      }));
    const leaveScopes = new Map<string, LeaveScope>();
    for (const l of leaves.filter((x) => x.userId === u.id)) {
      const key = l.date.toISOString().slice(0, 10);
      const scope = l.scope as LeaveScope;
      const prev = leaveScopes.get(key);
      // مرخصی صبح + عصر یک روز = روز کامل؛ یکی نباید دیگری را بپوشاند
      leaveScopes.set(key, prev && prev !== scope ? "FULL_DAY" : scope);
    }
    const agg = aggregateWeeklyHours(mine, daysOut, leaveScopes, todayStr);
    return {
      id: u.id,
      name: u.name,
      totalMinutes: agg.totalMinutes,
      presentDays: agg.presentDays,
      missingCheckouts: agg.missingCheckouts,
      absentSessions: agg.absentSessions,
      totalLateMinutes: agg.totalLateMinutes,
      days: agg.days,
    };
  });

  const sorted = sortReportUsers(usersOut);

  const start = weekDays[0];
  const end = weekDays[5];
  const weekLabel =
    start.jm === end.jm
      ? toPersianDigits(`${start.jd} تا ${end.jd} ${MONTH_NAMES[end.jm - 1]} ${end.jy}`)
      : toPersianDigits(`${start.jd} ${MONTH_NAMES[start.jm - 1]} تا ${end.jd} ${MONTH_NAMES[end.jm - 1]} ${end.jy}`);

  return NextResponse.json({
    week: `${saturday.jy}-${String(saturday.jm).padStart(2, "0")}-${String(saturday.jd).padStart(2, "0")}`,
    weekLabel,
    days: daysOut,
    users: sorted,
  });
}
