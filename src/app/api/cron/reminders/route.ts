import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidCronSecret } from "@/lib/cronAuth";
import { formatJalaliShort } from "@/lib/jalali";

export const dynamic = "force-dynamic";

/**
 * یادآوری‌های زمان‌بندی‌شدهٔ اعلان‌ها — فقط با رمز کرون سرور فراخوانی می‌شود.
 * GET /api/cron/reminders با هدر x-cron-secret برابر CRON_SECRET
 * - پیگیری‌های سررسیده (گذشته) و امروز مشتریان فعال → FOLLOW_UP_OVERDUE
 * - بازدیدهای ۲ ساعت آینده و بازدیدهای فردا → VIEWING_REMINDER
 * - اجاره‌نامه‌هایی که پایانشان ۲ ماه / ۱ ماه دیگر است → CONTRACT_RENEWAL
 *   برای همهٔ مدیرها و مدیرهای قرارداد (هر یادآوری فقط یک بار)
 * هر مورد در هر روز تقویمی (تهران) فقط یک بار اعلان می‌شود؛ اجرای ساعتی امن است.
 */

// تهران DST ندارد؛ اختلاف ثابت ۳:۳۰+ با UTC
const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;

function tehranDayStart(d: Date): Date {
  const t = new Date(d.getTime() + TEHRAN_OFFSET_MS);
  t.setUTCHours(0, 0, 0, 0);
  return new Date(t.getTime() - TEHRAN_OFFSET_MS);
}

function faDate(d: Date | string): string {
  return formatJalaliShort(d);
}

function faTime(d: Date | string): string {
  return new Date(d).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "یادآوری زمان‌بندی‌شده پیکربندی نشده است" }, { status: 503 });
  if (!isValidCronSecret(req.headers.get("x-cron-secret"), secret)) {
    return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: 401 });
  }

  const now = new Date();
  const todayStart = tehranDayStart(now);
  const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000 - 1);
  const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
  const tomorrowEnd = new Date(tomorrowStart.getTime() + 24 * 60 * 60 * 1000 - 1);
  const soonEnd = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  // اعلان‌های امروز برای جلوگیری از تکرار
  const existing = await prisma.notification.findMany({
    where: {
      type: { in: ["FOLLOW_UP_OVERDUE", "VIEWING_REMINDER"] },
      createdAt: { gte: todayStart },
    },
    select: { userId: true, relatedId: true, type: true, message: true },
  });
  const seen = new Set(
    existing
      .filter((n) => n.message.startsWith("پیگیری مشتری") || n.message.startsWith("بازدید"))
      .map((n) => `${n.userId}:${n.relatedId}:${n.type}`)
  );

  // ۱) پیگیری‌های سررسیده و امروز
  const dueCustomers = await prisma.customer.findMany({
    where: {
      deletedAt: null,
      stage: { in: ["NEW", "INITIAL_CONTACT", "QUALIFIED", "VIEWING", "CONTRACT"] },
      nextFollowUpAt: { lte: todayEnd },
    },
    select: { id: true, name: true, nextFollowUpAt: true, assignedAgentId: true },
  });

  const followUpRows: { userId: string; relatedId: string; priority: string; message: string }[] = [];
  for (const c of dueCustomers) {
    if (!c.assignedAgentId || !c.nextFollowUpAt) continue;
    const key = `${c.assignedAgentId}:${c.id}:FOLLOW_UP_OVERDUE`;
    if (seen.has(key)) continue;
    const overdue = c.nextFollowUpAt < todayStart;
    followUpRows.push({
      userId: c.assignedAgentId,
      relatedId: c.id,
      priority: overdue ? "HIGH" : "NORMAL",
      message: overdue
        ? `پیگیری مشتری «${c.name}» سررسید گذشت (${faDate(c.nextFollowUpAt)}) — تماس بگیرید.`
        : `پیگیری مشتری «${c.name}» امروز سررسید است — تماس بگیرید.`,
    });
  }

  // ۲) بازدیدها: ۲ ساعت آینده و فردا
  const viewings = await prisma.viewing.findMany({
    where: {
      status: "SCHEDULED",
      OR: [
        { startAt: { gt: now, lte: soonEnd } },
        { startAt: { gte: tomorrowStart, lte: tomorrowEnd } },
      ],
    },
    select: {
      id: true,
      agentId: true,
      startAt: true,
      customer: { select: { name: true } },
      property: { select: { title: true } },
    },
  });

  const viewingRows: { userId: string; relatedId: string; priority: string; message: string }[] = [];
  for (const v of viewings) {
    const key = `${v.agentId}:${v.id}:VIEWING_REMINDER`;
    if (seen.has(key)) continue;
    const soon = v.startAt <= soonEnd;
    viewingRows.push({
      userId: v.agentId,
      relatedId: v.id,
      priority: soon ? "HIGH" : "NORMAL",
      message: soon
        ? `بازدید تا ۲ ساعت دیگر (ساعت ${faTime(v.startAt)}): مشتری «${v.customer.name}» — فایل «${v.property.title}».`
        : `بازدید فردا (ساعت ${faTime(v.startAt)}): مشتری «${v.customer.name}» — فایل «${v.property.title}».`,
    });
  }

  const created: { userId: string; type: string; priority: string; relatedType: string; relatedId: string; message: string }[] = [
    ...followUpRows.map((r) => ({ ...r, type: "FOLLOW_UP_OVERDUE" as const, relatedType: "Customer" })),
    ...viewingRows.map((r) => ({ ...r, type: "VIEWING_REMINDER" as const, relatedType: "Viewing" })),
  ];
  if (created.length > 0) {
    await prisma.notification.createMany({
      data: created.map((r) => ({
        userId: r.userId,
        type: r.type as never,
        priority: r.priority as never,
        relatedType: r.relatedType,
        relatedId: r.relatedId,
        message: r.message,
      })),
    });
  }


  // ۳) تمدید اجاره‌نامه‌ها: دو ماه و یک ماه قبل از پایان قرارداد
  const DAY = 24 * 60 * 60 * 1000;
  const in60 = new Date(now.getTime() + 60 * DAY);
  const in30 = new Date(now.getTime() + 30 * DAY);
  const rentContracts = await prisma.contract.findMany({
    where: {
      kind: "RENT",
      archivedAt: null,
      deletedAt: null,
      rentEndAt: { gt: now, lte: in60 },
      OR: [{ reminded2mAt: null }, { reminded1mAt: null }],
    },
    select: {
      id: true, partyAName: true, partyBName: true, rentEndAt: true,
      reminded2mAt: true, reminded1mAt: true,
      property: { select: { code: true, title: true } },
    },
  });
  let renewalNotices = 0;
  if (rentContracts.length > 0) {
    const managers = await prisma.user.findMany({
      where: { active: true, OR: [{ role: "OWNER" }, { isContractManager: true }] },
      select: { id: true },
    });
    for (const c of rentContracts) {
      if (!c.rentEndAt) continue;
      // داخل بازهٔ یک‌ماهه: یادآوری یک‌ماهه (و دو‌ماهه هم انجام‌شده حساب
      // می‌شود تا بعداً جدا نیاید)؛ بین یک تا دو ماه: یادآوری دو‌ماهه.
      const stage = c.rentEndAt <= in30 ? "1m" : "2m";
      if (stage === "1m" && c.reminded1mAt) continue;
      if (stage === "2m" && c.reminded2mAt) continue;
      const parties = [c.partyAName, c.partyBName].filter(Boolean).join(" و ") || "طرفین نامشخص";
      const prop = c.property ? ` — فایل ${c.property.code ?? ""} ${c.property.title}`.trimEnd() : "";
      const when = stage === "1m" ? "یک ماه دیگر" : "دو ماه دیگر";
      const message =
        `موعد تمدید اجاره‌نامه ${parties}${prop} ${when} است ` +
        `(پایان قرارداد: ${faDate(c.rentEndAt)}) — برای تمدید پیگیری و تماس بگیرید.`;
      if (managers.length > 0) {
        await prisma.notification.createMany({
          data: managers.map((m) => ({
            userId: m.id,
            type: "CONTRACT_RENEWAL" as never,
            priority: (stage === "1m" ? "HIGH" : "NORMAL") as never,
            relatedType: "Contract",
            relatedId: c.id,
            message,
          })),
        });
        renewalNotices += managers.length;
      }
      await prisma.contract.update({
        where: { id: c.id },
        data: stage === "1m"
          ? { reminded1mAt: now, reminded2mAt: c.reminded2mAt ?? now }
          : { reminded2mAt: now },
      });
    }
  }

  const viewingSoon = viewingRows.filter((r) => r.priority === "HIGH").length;
  return NextResponse.json({
    ok: true,
    followUps: followUpRows.length,
    viewingSoon,
    viewingTomorrow: viewingRows.length - viewingSoon,
    contractRenewals: renewalNotices,
    skipped: dueCustomers.length + viewings.length - created.length,
  });
}
