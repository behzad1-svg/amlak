import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { viewingCreateSchema } from "@/lib/validation";
import { VISIT_RATING_LABELS } from "@/lib/constants";
import { serializeBigInt } from "@/lib/utils";
import { canAccessCustomer } from "@/lib/access";
import { hasRestrictedAccess } from "@/lib/access";
import { createAuditLog } from "@/lib/audit";
import { listHeaders, parsePageParams } from "@/lib/pagination";

async function canAccessPropertyForAction(
  user: { id: string; role: string },
  property: { listedById: string; visibility: string; id: string; isOfficeFile?: boolean }
): Promise<boolean> {
  if (user.role === "OWNER") return true;
  if (property.listedById === user.id) return true;
  if (property.isOfficeFile) return true;
  if (property.visibility === "TEAM_VISIBLE") return true;
  return hasRestrictedAccess(prisma as never, property.id, user.id);
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const customerId = searchParams.get("customerId");
  const propertyId = searchParams.get("propertyId");
  const where: Record<string, unknown> = {};
  if (customerId) where.customerId = customerId;
  if (propertyId) where.propertyId = propertyId;

  // مشاور فقط بازدیدهای خودش؛ مدیر (یا ثبت‌کننده فایل) همه بازدیدهای آن فایل را می‌بیند
  if (session.user.role !== "OWNER") {
    if (propertyId) {
      const prop = await prisma.property.findUnique({ where: { id: propertyId }, select: { listedById: true } });
      if (!prop || prop.listedById !== session.user.id) {
        where.agentId = session.user.id;
      }
    } else {
      where.agentId = session.user.id;
    }
  }

  const { limit, skip } = parsePageParams(searchParams, 200, 200);
  const [viewings, total] = await Promise.all([
    prisma.viewing.findMany({
    where,
    include: {
      customer: { select: { id: true, name: true } },
      property: { select: { id: true, title: true, code: true } },
      agent: { select: { id: true, name: true } },
    },
    orderBy: { startAt: "desc" },
    skip,
    take: limit,
    }),
    prisma.viewing.count({ where }),
  ]);
  return NextResponse.json(serializeBigInt(viewings), { headers: listHeaders(total, viewings.length, skip) });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const parsed = viewingCreateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const d = parsed.data;
  if (d.endAt && new Date(d.endAt) <= new Date(d.startAt)) return NextResponse.json({ error: "زمان پایان باید بعد از شروع باشد" }, { status: 400 });
  if (d.status === "DONE" && !d.endAt) return NextResponse.json({ error: "برای بازدید انجام‌شده، زمان پایان الزامی است" }, { status: 400 });
  if (d.rating && d.status !== "DONE") return NextResponse.json({ error: "گزارش بازدید فقط برای بازدید انجام‌شده ثبت می‌شود" }, { status: 400 });

  // نسبت دادن بازدید به مشاور — فقط مدیر
  let agentId = session.user.id;
  if (d.agentId && d.agentId !== session.user.id) {
    if (session.user.role !== "OWNER") {
      return NextResponse.json({ error: "فقط مدیر می‌تواند بازدید را به مشاور دیگر نسبت دهد" }, { status: 403 });
    }
    const agent = await prisma.user.findUnique({ where: { id: d.agentId } });
    if (!agent || !agent.active) return NextResponse.json({ error: "مشاور معتبر نیست" }, { status: 400 });
    agentId = agent.id;
  }

  // وابسته تازه روی مشتری/ملک حذف‌شده ساخته نمی‌شود، برای هیچ نقشی
  const refCustomer = await prisma.customer.findUnique({ where: { id: d.customerId }, select: { deletedAt: true } });
  if (!refCustomer || refCustomer.deletedAt) return NextResponse.json({ error: "مشتری یافت نشد" }, { status: 404 });
  const refProperty = await prisma.property.findUnique({ where: { id: d.propertyId }, select: { deletedAt: true } });
  if (!refProperty || refProperty.deletedAt) return NextResponse.json({ error: "فایل یافت نشد" }, { status: 404 });

  // گارد بین‌مشاوری
  if (session.user.role !== "OWNER") {
    const customer = await prisma.customer.findUnique({ where: { id: d.customerId } });
    if (!customer || !canAccessCustomer(session.user, customer)) return NextResponse.json({ error: "به این مشتری دسترسی ندارید" }, { status: 403 });
    const property = await prisma.property.findUnique({ where: { id: d.propertyId } });
    if (!property || property.deletedAt) return NextResponse.json({ error: "فایل یافت نشد" }, { status: 404 });
    const canAccessProp = await canAccessPropertyForAction(session.user, property);
    if (!canAccessProp) return NextResponse.json({ error: "به این فایل دسترسی ندارید" }, { status: 403 });
  }

  const viewing = await prisma.viewing.create({
    data: {
      customerId: d.customerId,
      propertyId: d.propertyId,
      agentId,
      startAt: new Date(d.startAt),
      endAt: d.endAt ? new Date(d.endAt) : null,
      status: (d.status as never) ?? "SCHEDULED",
      feedback: d.feedback,
      rating: d.status === "DONE" ? ((d.rating as never) ?? null) : null,
      reportComment: d.reportComment ?? null,
      reportedAt: d.rating ? new Date() : null,
    },
  });
  await createAuditLog({
    actorId: session.user.id,
    action: "VIEWING_CREATED",
    entityType: "Viewing",
    entityId: viewing.id,
    newValue: { customerId: d.customerId, propertyId: d.propertyId, agentId } as never,
  });
  // یادداشت در پرونده فایل + مشتری تا فعالیت مشاور دیده شود
  const statusLabel = viewing.status === "DONE" ? "بازدید انجام شد" : "بازدید ثبت شد";
  const ratingLabel = viewing.rating ? VISIT_RATING_LABELS[viewing.rating] ?? viewing.rating : null;
  await prisma.activity.create({
    data: {
      type: viewing.status === "DONE" ? "VIEWING_DONE" : "NOTE",
      agentId,
      customerId: d.customerId,
      propertyId: d.propertyId,
      description:
        d.feedback || ratingLabel
          ? `${statusLabel}${ratingLabel ? ` — ${ratingLabel}` : ""}${d.feedback ? `: ${d.feedback}` : ""}${viewing.reportComment ? ` — «${viewing.reportComment}»` : ""}`
          : statusLabel,
    },
  });
  return NextResponse.json(serializeBigInt(viewing), { status: 201 });
}
