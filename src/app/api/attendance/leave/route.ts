// مرخصی حضور و غیاب — بدون تایید مدیر؛ مشاور خودش ثبت می‌کند.
// قانون بهزاد: یا روز قبل (یا زودتر)، یا در خودِ روز حداکثر تا یک ساعت
// پس از شروع شیفت؛ پس از آن سیستم اجازه نمی‌دهد.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { getAttendanceSettings } from "@/lib/settings";
import { formatJalali, jalaliToGregorianParts, toJalali, toPersianDigits } from "@/lib/jalali";
import { getMainManagerPhone } from "@/lib/sessionCards";
import { sendLeaveSms } from "@/lib/sms";
import {
  canRequestLeave,
  planLeaveRange,
  leaveScopesOverlap,
  LEAVE_REASON_MAX,
  LEAVE_SCOPE_LABELS,
  tehranDateOnly,
  type AttendanceSessionKey,
  type LeaveScope,
} from "@/lib/attendance";
import { z } from "zod";
import { isTruncated, parsePageParams } from "@/lib/pagination";
import { enforceApiRateLimit } from "@/lib/apiRateLimit";

const leaveSchema = z.object({
  // dateIso = از تاریخ؛ toDateIso = تا تاریخ (نبودنش یعنی تک‌روزه)
  dateIso: z.string({ error: "تاریخ معتبر نیست" }).min(1, "تاریخ معتبر نیست"),
  toDateIso: z.string({ error: "تاریخ پایان معتبر نیست" }).min(1, "تاریخ پایان معتبر نیست").optional(),
  scope: z.enum(["MORNING", "EVENING", "FULL_DAY"], { error: "بازهٔ مرخصی معتبر نیست" }),
  reason: z.string().trim().max(LEAVE_REASON_MAX, "دلیل مرخصی خیلی طولانی است").optional(),
});

/** تاریخ میلادی نیمه‌شب UTC برای یک روز شمسی — برای ستون @db.Date. */
function gregorianDateOnly(j: { jy: number; jm: number; jd: number }): Date {
  const { gy, gm, gd } = jalaliToGregorianParts(j.jy, j.jm, j.jd);
  return new Date(Date.UTC(gy, gm - 1, gd));
}

// فهرست مرخصی‌های پیش‌رو — مشاور فقط خودش را می‌بیند، مدیر همه را.
export async function GET(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const today = tehranDateOnly(new Date());
  const isOwner = session.user.role === "OWNER";
  const { page, limit, skip } = parsePageParams(req.nextUrl.searchParams, 500, 500);
  const where = { date: { gte: today }, ...(isOwner ? {} : { userId: session.user.id }) };
  const [leaves, total] = await Promise.all([
    prisma.leave.findMany({
      where,
      include: { user: { select: { name: true } } },
      orderBy: [{ date: "asc" }, { scope: "asc" }],
      skip,
      take: limit,
    }),
    prisma.leave.count({ where }),
  ]);
  return NextResponse.json({
    leaves: leaves.map((l) => ({
      id: l.id,
      userId: l.userId,
      userName: l.user.name,
      date: l.date.toISOString(),
      scope: l.scope,
      scopeLabel: LEAVE_SCOPE_LABELS[l.scope as LeaveScope],
      reason: l.reason,
      // ساعت دقیق ثبت مرخصی — کنار هر مرخصی نشان داده می‌شود
      createdAt: l.createdAt.toISOString(),
    })),
    total,
    page,
    limit,
    truncated: isTruncated(total, leaves.length, skip),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  // هر ثبت مرخصی پیامک به مدیر می‌فرستد — سقف روزانه جلوی اسپم پیامکی را می‌گیرد
  const limited = await enforceApiRateLimit("leave-create", session.user.id);
  if (limited) return limited;
  const settings = await getAttendanceSettings();
  const now = new Date();

  const body = await req.json().catch(() => null);
  const parsed = leaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const { scope, reason } = parsed.data;
  const jFrom = toJalali(parsed.data.dateIso);
  const jTo = toJalali(parsed.data.toDateIso ?? parsed.data.dateIso);
  if (!jFrom || !jTo) {
    return NextResponse.json({ error: "تاریخ معتبر نیست." }, { status: 400 });
  }
  const fromDate = gregorianDateOnly(jFrom);
  const toDate = gregorianDateOnly(jTo);

  // بازهٔ «از تا تا»: روزهای غیرکاری (جمعه) خودکار رد می‌شوند.
  const plan = planLeaveRange(fromDate, toDate, settings);
  if (!plan.ok) {
    return NextResponse.json({ error: plan.message }, { status: 400 });
  }
  if (plan.workingDays.length === 0) {
    return NextResponse.json({ error: "در این بازه هیچ روز کاری نیست." }, { status: 400 });
  }

  // قانون مهلت ثبت برای اولین روز کاری بازه اعمال می‌شود.
  const deadline = canRequestLeave(now, settings, plan.workingDays[0], scope);
  if (!deadline.ok) {
    return NextResponse.json({ error: deadline.message }, { status: 400 });
  }

  // تداخل جزئی: روزهای سالم ثبت می‌شوند و روزهای تداخل‌دار با دلیل
  // گزارش می‌شوند؛ کل بازه به‌خاطر یک روز رد نمی‌شود.
  const sessions: AttendanceSessionKey[] = scope === "FULL_DAY" ? ["MORNING", "EVENING"] : [scope];
  const [existing, checkedIns] = await Promise.all([
    prisma.leave.findMany({
      where: { userId: session.user.id, date: { gte: fromDate, lte: toDate } },
      select: { date: true, scope: true },
    }),
    prisma.attendance.findMany({
      where: {
        userId: session.user.id,
        date: { gte: fromDate, lte: toDate },
        session: { in: sessions },
        checkInAt: { not: null },
      },
      select: { date: true, session: true },
    }),
  ]);
  const dayKey = (d: Date) => d.toISOString().slice(0, 10);
  const skipped: { date: string; dateLabel: string; reason: string }[] = plan.nonWorkingDays.map((d) => ({
    date: dayKey(d),
    dateLabel: formatJalali(d),
    reason: "روز غیرکاری است",
  }));
  const toCreate: Date[] = [];
  for (const day of plan.workingDays) {
    const key = dayKey(day);
    if (existing.some((e) => dayKey(e.date) === key && leaveScopesOverlap(e.scope as LeaveScope, scope))) {
      skipped.push({ date: key, dateLabel: formatJalali(day), reason: "برای این روز قبلا مرخصی ثبت شده است" });
    } else if (checkedIns.some((a) => dayKey(a.date) === key)) {
      skipped.push({ date: key, dateLabel: formatJalali(day), reason: "ورود این روز قبلا ثبت شده است" });
    } else {
      toCreate.push(day);
    }
  }
  skipped.sort((a, b) => a.date.localeCompare(b.date));
  if (toCreate.length === 0) {
    return NextResponse.json(
      {
        error: `هیچ روزی ثبت نشد: ${skipped.map((x) => `${x.dateLabel} (${x.reason})`).join("، ")}`,
        createdCount: 0,
        skipped,
      },
      { status: 409 }
    );
  }

  const created: { id: string }[] = [];
  for (const day of toCreate) {
    created.push(
      await prisma.leave.create({
        data: { userId: session.user.id, date: day, scope, reason: reason?.trim() || null },
      })
    );
  }
  // اعلان و پیامک مدیر: یک بار برای کل بازه، نه برای هر روز؛ و هرگز
  // مانع ثبت مرخصی نمی‌شوند.
  const scopeLabel = LEAVE_SCOPE_LABELS[scope];
  const rangeLabel =
    toCreate.length === 1 && dayKey(fromDate) === dayKey(toDate)
      ? formatJalali(fromDate)
      : `از ${formatJalali(fromDate)} تا ${formatJalali(toDate)} (${toPersianDigits(String(created.length))} روز)`;
  const reasonText = reason?.trim() ? ` — دلیل: ${reason.trim()}` : "";
  try {
    const owners = await prisma.user.findMany({
      where: { role: "OWNER", active: true, id: { not: session.user.id } },
      select: { id: true },
    });
    if (owners.length > 0) {
      await prisma.notification.createMany({
        data: owners.map((o) => ({
          userId: o.id,
          type: "LEAVE" as never,
          priority: "HIGH" as never,
          relatedType: "Leave",
          relatedId: created[0].id,
          message: `مرخصی تازه: ${session.user.name} — ${rangeLabel} — ${scopeLabel}${reasonText}`,
        })),
      });
    }
  } catch (e) {
    console.error("[leave-notification] failed:", e instanceof Error ? e.message : "");
  }
  try {
    const mainManager = await prisma.user.findUnique({
      where: { phone: getMainManagerPhone() },
      select: { id: true, phone: true, active: true },
    });
    // اگر خودِ مدیر اصلی مرخصی گرفته، پیامک برای خودش نمی‌رود.
    if (mainManager?.active && mainManager.phone && mainManager.id !== session.user.id) {
      await sendLeaveSms(mainManager.phone, session.user.name, rangeLabel, scopeLabel);
    }
  } catch (e) {
    console.error("[leave-sms] failed:", e instanceof Error ? e.message : "");
  }
  return NextResponse.json(
    {
      id: created[0].id,
      ids: created.map((c) => c.id),
      createdCount: created.length,
      skipped,
      message:
        skipped.length > 0
          ? `${toPersianDigits(String(created.length))} روز مرخصی ثبت شد؛ ${skipped
              .map((x) => `${x.dateLabel} رد شد (${x.reason})`)
              .join("، ")}.`
          : `${toPersianDigits(String(created.length))} روز مرخصی ثبت شد.`,
    },
    { status: 201 }
  );
}

// لغو مرخصی — مشاور فقط خودش، مدیر هر کسی را؛ فقط برای امروز و آینده.
export async function DELETE(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "مرخصی مشخص نیست." }, { status: 400 });
  const leave = await prisma.leave.findUnique({ where: { id } });
  if (!leave) return NextResponse.json({ error: "مرخصی پیدا نشد." }, { status: 404 });
  const isOwner = session.user.role === "OWNER";
  if (!isOwner && leave.userId !== session.user.id) {
    return NextResponse.json({ error: "اجازهٔ لغو این مرخصی را ندارید." }, { status: 403 });
  }
  if (leave.date < tehranDateOnly(new Date())) {
    return NextResponse.json({ error: "مرخصیِ روز گذشته قابل لغو نیست." }, { status: 400 });
  }
  await prisma.leave.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
