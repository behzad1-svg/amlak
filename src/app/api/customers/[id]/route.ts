import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { budgetStringToBigInt, customerUpdateSchema } from "@/lib/validation";
import { serializeBigInt } from "@/lib/utils";
import { canAccessCustomer } from "@/lib/access";
import { deleteMatchNotificationsForSource, runMatchingForCustomer } from "@/lib/matching";
import { createAuditLog, diffSensitiveFields, maskPhoneForAudit } from "@/lib/audit";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const { id } = await params;
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      assignedAgent: { select: { id: true, name: true } },
      ownedProperties: true,
      // سابقه انتقال برای نمایش مبدا و بازگرداندن
      transfers: {
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          fromAgent: { select: { id: true, name: true, active: true } },
          toAgent: { select: { id: true, name: true, active: true } },
          byUser: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!customer) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  if (customer.deletedAt) {
    const allowed = canAccessCustomer(session.user, customer);
    return NextResponse.json({ error: allowed ? "این مشتری حذف شده است" : "یافت نشد" }, { status: 404 });
  }
  if (!canAccessCustomer(session.user, customer)) return NextResponse.json({ error: "دسترسی ندارید" }, { status: 403 });
  return NextResponse.json(serializeBigInt(customer));
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  if (!canAccessCustomer(session.user, existing)) return NextResponse.json({ error: "دسترسی ندارید" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = customerUpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const d = parsed.data;

  // محافظ هم‌زمانی: اگر رکورد از وقتی کاربر آن را دیده عوض شده، ذخیره
  // متوقف می‌شود و مقدار تازه برمی‌گردد تا کاربر دوباره تصمیم بگیرد.
  const expectedUpdatedAt = d.expectedUpdatedAt ? new Date(d.expectedUpdatedAt) : null;
  if (expectedUpdatedAt && existing.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
    return NextResponse.json(
      {
        error: "این مشتری در این فاصله توسط کاربر دیگری تغییر کرده است؛ مقدار تازه را ببینید و دوباره ذخیره کنید",
        code: "CONFLICT",
        current: serializeBigInt(existing),
      },
      { status: 409 }
    );
  }

  // یکتایی تلفن فقط وقتی تلفن عوض می‌شد چک می‌شد؛ تغییر نوع (مثلاً خریدار به
  // مالک) بدون عوض‌کردن تلفن از چک در می‌رفت — یا 500 کنترل‌نشده (P2002)
  // می‌داد یا دو مالک تکراری می‌ساخت. نوع تازه هم باید چک شود.
  const nextType = (d as { type?: string }).type ?? existing.type;
  const phoneChanged = d.phone !== undefined && d.phone !== existing.phone;
  const typeChanged = (d as { type?: string }).type !== undefined && (d as { type?: string }).type !== existing.type;
  if (phoneChanged || typeChanged) {
    const nextIsOwner = nextType === "OWNER";
    const phoneClash = await prisma.customer.findFirst({
      where: { phone: d.phone ?? existing.phone, deletedAt: null, id: { not: id }, ...(nextIsOwner ? { type: "OWNER" } : { type: { not: "OWNER" }, assignedAgentId: existing.assignedAgentId }) },
    });
    if (phoneClash) {
      return NextResponse.json(
        { error: nextIsOwner ? "مالک دیگری با این شماره ثبت شده است" : "مشتری دیگری با این شماره ثبت شده است" },
        { status: 409 }
      );
    }
  }

  // Stage transition guard: terminal stages back to start not allowed directly
  if ((existing.stage === "LOST" || existing.stage === "FAILED") && d.stage === "INITIAL_CONTACT") {
    return NextResponse.json({ error: "بازگشت مستقیم از این مرحله به تماس اولیه مجاز نیست" }, { status: 400 });
  }
  if (d.stage === "LOST" && !d.lostReasonCategory && !existing.lostReasonCategory) {
    return NextResponse.json({ error: "دلیل از دست رفتن الزامی است" }, { status: 400 });
  }

  // مرحله «موفق» فقط از مسیر معامله می‌آید — تغییر مستقیم به WON مجاز نیست
  if (d.stage === "WON" && existing.stage !== "WON") {
    return NextResponse.json(
      { error: "مرحله «موفق» فقط با ثبت معامله قطعی ثبت می‌شود؛ ابتدا معامله را قطعی کنید" },
      { status: 409 }
    );
  }

  const wasNeedsReview = existing.needsManagerReview;
  const nowNeedsReview = d.needsManagerReview;

  const updateData: Record<string, unknown> = {};
  if (d.name !== undefined) updateData.name = d.name;
  if (d.phone !== undefined) updateData.phone = d.phone;
  if (d.type !== undefined) updateData.type = d.type;
  if (d.stage !== undefined) {
    updateData.stage = d.stage;
    if (d.stage === "LOST") {
      updateData.lostAt = new Date();
      updateData.nextFollowUpAt = null;
    }
    if (existing.stage === "LOST" && d.stage !== "LOST") {
      updateData.lostReasonCategory = null;
      updateData.lostReasonDetail = null;
      updateData.lostAt = null;
    }
  }
  if (d.temperature !== undefined) updateData.temperature = d.temperature;
  if (d.source !== undefined) updateData.source = d.source;
  if (d.tags !== undefined) updateData.tags = d.tags;
  if (d.notes !== undefined) updateData.notes = d.notes;
  if (d.description !== undefined) updateData.description = d.description;
  if (d.preferredType !== undefined) updateData.preferredType = d.preferredType;
  if (d.preferredDealType !== undefined) updateData.preferredDealType = d.preferredDealType;
  if (d.preferredArea !== undefined) updateData.preferredArea = d.preferredArea;
  if (d.preferredAreas !== undefined) updateData.preferredAreas = d.preferredAreas;
  if (d.preferredBeds !== undefined) updateData.preferredBeds = d.preferredBeds;
  if (d.preferredSizeMin !== undefined) updateData.preferredSizeMin = d.preferredSizeMin;
  if (d.preferredSizeMax !== undefined) updateData.preferredSizeMax = d.preferredSizeMax;
  if (d.budgetMin !== undefined) updateData.budgetMin = budgetStringToBigInt(d.budgetMin as string);
  if (d.budgetMax !== undefined) updateData.budgetMax = budgetStringToBigInt(d.budgetMax as string);
  if ((d as { budgetMaxMonthly?: string | null }).budgetMaxMonthly !== undefined) {
    const m = (d as { budgetMaxMonthly?: string | null }).budgetMaxMonthly;
    updateData.budgetMaxMonthly = budgetStringToBigInt(m);
  }
  if (d.nextFollowUpAt !== undefined) updateData.nextFollowUpAt = d.nextFollowUpAt ? new Date(d.nextFollowUpAt as string) : null;
  const didSetFollowUp = d.nextFollowUpAt !== undefined;
  if (d.needsManagerReview !== undefined) {
    updateData.needsManagerReview = d.needsManagerReview;
    if (d.needsManagerReview && !wasNeedsReview) {
      updateData.managerReviewRequestedAt = new Date();
    }
    if (!d.needsManagerReview) {
      updateData.managerReviewReason = null;
      updateData.managerReviewRequestedAt = null;
    }
  }
  if (d.managerReviewReason !== undefined) updateData.managerReviewReason = d.managerReviewReason;
  if (d.lostReasonCategory !== undefined) updateData.lostReasonCategory = d.lostReasonCategory;
  if (d.lostReasonDetail !== undefined) updateData.lostReasonDetail = d.lostReasonDetail;

  let customer;
  try {
    // به‌روزرسانی شرطی و اتمیک: فقط اگر رکورد هنوز حذف نشده و (وقتی نسخه
    // دیده‌شده فرستاده شده) از آن نسخه عوض نشده باشد. حذف/ویرایش هم‌زمان
    // دوم اینجا متوقف می‌شود، نه با خواندن قبلی.
    const res = await prisma.customer.updateMany({
      where: {
        id,
        deletedAt: null,
        ...(expectedUpdatedAt ? { updatedAt: expectedUpdatedAt } : {}),
      },
      data: updateData,
    });
    if (res.count === 0) {
      const fresh = await prisma.customer.findUnique({ where: { id } });
      if (!fresh || fresh.deletedAt) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
      return NextResponse.json(
        {
          error: "این مشتری در این فاصله توسط کاربر دیگری تغییر کرده است؛ مقدار تازه را ببینید و دوباره ذخیره کنید",
          code: "CONFLICT",
          current: serializeBigInt(fresh),
        },
        { status: 409 }
      );
    }
    customer = await prisma.customer.findUniqueOrThrow({ where: { id } });
  } catch (e) {
    // مسابقه هم‌زمانی یا ایندکس جزئی (phone, type, assignedAgentId): تداخل یعنی 409، نه 500
    if ((e as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "مشتری دیگری با این شماره ثبت شده است" }, { status: 409 });
    }
    throw e;
  }
  if (didSetFollowUp && d.nextFollowUpAt) {
    try {
      const existingFU = await prisma.followUp.findFirst({ where: { customerId: id, done: false }, orderBy: { dueAt: "asc" } });
      if (existingFU) await prisma.followUp.update({ where: { id: existingFU.id }, data: { dueAt: new Date(d.nextFollowUpAt as string) } });
      else await prisma.followUp.create({ data: { customerId: id, dueAt: new Date(d.nextFollowUpAt as string) } });
    } catch (e) {
      console.error("[followup] sync failed for customer", id, e instanceof Error ? e.message : e);
    }
  }

  // Manager review notification
  if (nowNeedsReview && !wasNeedsReview) {
    const owners = await prisma.user.findMany({ where: { role: "OWNER", active: true } });
    for (const owner of owners) {
      await prisma.notification.create({
        data: { userId: owner.id, type: "FOLLOW_UP_OVERDUE", priority: "HIGH", relatedType: "Customer", relatedId: id, message: `درخواست بررسی مدیر: ${customer.name} — ${d.managerReviewReason ?? ""}` },
      });
    }
  }

  // Stage change activity
  if (d.stage && d.stage !== existing.stage) {
    await prisma.activity.create({ data: { type: "STAGE_CHANGE", agentId: session.user.id, customerId: id, oldValue: existing.stage, newValue: d.stage } });
  }

  const customerDiff = diffSensitiveFields(existing as never, customer as never, [
    "name", "phone", "type", "stage", "temperature", "assignedAgentId",
    "budgetMin", "budgetMax", "budgetMaxMonthly",
  ]);
  await createAuditLog({
    actorId: session.user.id, action: "CUSTOMER_UPDATED", entityType: "Customer", entityId: id,
    oldValue: customerDiff.oldValue, newValue: customerDiff.newValue,
  });

  // Re-run matching if key fields changed
  const matchingFields = ["preferredType", "preferredDealType", "preferredArea", "preferredAreas", "budgetMax", "budgetMin", "preferredSizeMin", "preferredSizeMax"];
  if (matchingFields.some((f) => f in d)) {
    try { await runMatchingForCustomer(id, customer.assignedAgentId); } catch (e) {
      console.error("[matching] runMatchingForCustomer failed for", id, e instanceof Error ? e.message : e);
    }
  }

  return NextResponse.json(serializeBigInt(customer));
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  // فقط مدیر می‌تواند حذف کند
  if (session.user.role !== "OWNER") {
    return NextResponse.json({ error: "فقط مدیر می‌تواند مشتری را حذف کند" }, { status: 403 });
  }
  const { id } = await params;
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  // حذف شرطی: اگر ویرایش/حذف هم‌زمان زودتر رسیده باشد، این حذف دوم
  // بی‌صدا روی آن نمی‌نشیند.
  const delRes = await prisma.customer.updateMany({
    where: { id, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  if (delRes.count === 0) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  await createAuditLog({
    actorId: session.user.id, action: "CUSTOMER_DELETED", entityType: "Customer", entityId: id,
    oldValue: { name: existing.name, phoneMasked: maskPhoneForAudit(existing.phone), type: existing.type, stage: existing.stage },
  });
  try {
    await deleteMatchNotificationsForSource(prisma as never, "customer", id);
  } catch (e) {
    console.error("[matching] deleteMatchNotificationsForSource failed for", id, e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ ok: true });
}
