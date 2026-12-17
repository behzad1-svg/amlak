// خروجی PDF ورود و خروج — فقط مدیر (OWNER)؛ مشاور ۴۰۳ می‌گیرد.
// بازه تاریخ شمسی است: ?from=1405-09-01&to=1405-09-30 (حداکثر ۹۳ روز).
// دادهٔ همهٔ کاربران فعال: ورود/خروج هر شیفت، تاخیر، مرخصی و دلیلش،
// غیبت و جمع ساعت — تجمیع در src/lib/attendanceExport.ts.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { getAttendanceSettings } from "@/lib/settings";
import { getTodayJalali, jalaliToGregorian } from "@/lib/jalali";
import { buildAttendanceExport, parseExportMode, parseJalaliDateParam, validateExportRange } from "@/lib/attendanceExport";
import { enforceApiRateLimit } from "@/lib/apiRateLimit";

function dateOnly(j: { jy: number; jm: number; jd: number }): Date {
  const g = jalaliToGregorian(j.jy, j.jm, j.jd);
  return new Date(Date.UTC(g.getFullYear(), g.getMonth(), g.getDate()));
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  if (session.user.role !== "OWNER") {
    return NextResponse.json({ error: "خروجی ورود و خروج فقط برای مدیر است." }, { status: 403 });
  }
  const limited = await enforceApiRateLimit("attendance-export", session.user.id);
  if (limited) return limited;

  const from = parseJalaliDateParam(req.nextUrl.searchParams.get("from"));
  const to = parseJalaliDateParam(req.nextUrl.searchParams.get("to"));
  if (!from || !to) {
    return NextResponse.json({ error: "بازهٔ تاریخ شمسی معتبر نیست؛ مثل ۱۴۰۵/۰۹/۰۱ تا ۱۴۰۵/۰۹/۳۰." }, { status: 400 });
  }
  const range = validateExportRange(from, to);
  if (!range.ok) return NextResponse.json({ error: range.message }, { status: 400 });
  const mode = parseExportMode(req.nextUrl.searchParams.get("mode"));
  if (!mode) {
    return NextResponse.json({ error: "حالت خروجی معتبر نیست؛ detail (تفکیکی) یا overall (کلی یکجا)." }, { status: 400 });
  }

  const settings = await getAttendanceSettings();
  const users = await prisma.user.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const ids = users.map((u) => u.id);
  const fromDate = dateOnly(from);
  const toDate = dateOnly(to);
  const [records, leaves] = await Promise.all([
    prisma.attendance.findMany({
      where: { userId: { in: ids }, date: { gte: fromDate, lte: toDate } },
      select: {
        userId: true,
        date: true,
        session: true,
        checkInAt: true,
        checkOutAt: true,
        lateMinutes: true,
        checkOutBySystem: true,
      },
    }),
    prisma.leave.findMany({
      where: { userId: { in: ids }, date: { gte: fromDate, lte: toDate } },
      select: { userId: true, date: true, scope: true, reason: true },
    }),
  ]);

  const data = buildAttendanceExport({
    users,
    records: records.map((r) => ({ ...r, date: r.date.toISOString().slice(0, 10) })),
    leaves: leaves.map((l) => ({ ...l, date: l.date.toISOString().slice(0, 10) })),
    from,
    to,
    settings,
    today: getTodayJalali(),
    mode,
  });
  return NextResponse.json(data);
}
