import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createAuditLog } from "@/lib/audit";
import { contractAuditDiff, contractAuditSnapshot } from "@/lib/contractAudit";
import { CONTRACT_INCLUDE, parseContractPayload, requireContractAccess, validateContractReferences } from "@/lib/contracts";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const AUDIT_SELECT = {
  id: true,
  kind: true,
  data: true,
  partyAName: true,
  partyBName: true,
  customerAId: true,
  customerBId: true,
  propertyId: true,
  rentEndAt: true,
  archivedAt: true,
  archivedById: true,
  deletedAt: true,
  deletedById: true,
} as const;

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const { id } = await params;
  const contract = await prisma.contract.findFirst({ where: { id, createdById: session.user.id, deletedAt: null }, include: CONTRACT_INCLUDE });
  if (!contract) return NextResponse.json({ error: "قرارداد پیدا نشد" }, { status: 404 });
  return NextResponse.json({ contract });
}

/** ویرایش قرارداد ذخیره‌شده؛ اگر تاریخ پایان اجاره عوض شود، یادآوری‌های تمدید از نو حساب می‌شوند. ویرایش و Audit در یک تراکنش‌اند. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const { id } = await params;
  const existing = await prisma.contract.findFirst({
    where: { id, createdById: session.user.id, deletedAt: null, archivedAt: null },
    select: AUDIT_SELECT,
  });
  if (!existing) return NextResponse.json({ error: "قرارداد پیدا نشد" }, { status: 404 });
  const parsed = parseContractPayload(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const refError = await validateContractReferences(prisma as never, session.user, parsed.payload);
  if (refError) return NextResponse.json({ error: refError }, { status: 403 });
  const rentEndChanged =
    (existing.rentEndAt?.getTime() ?? null) !== (parsed.payload.rentEndAt?.getTime() ?? null);
  const contract = await prisma.$transaction(async (tx) => {
    const updated = await tx.contract.update({
      where: { id },
      data: {
        ...parsed.payload,
        data: parsed.payload.data as never,
        ...(rentEndChanged ? { reminded2mAt: null, reminded1mAt: null } : {}),
      },
      include: CONTRACT_INCLUDE,
    });
    const diff = contractAuditDiff(existing, updated);
    await createAuditLog({
      actorId: session.user.id,
      action: "CONTRACT_UPDATED",
      entityType: "Contract",
      entityId: id,
      oldValue: diff.oldValue,
      newValue: diff.newValue,
      client: tx,
    });
    return updated;
  });
  return NextResponse.json({ contract });
}

/**
 * بایگانی و برگرداندن از بایگانی — فقط قرارداد خود کاربر؛ هر دو داخل
 * تراکنش و با Audit. قرارداد بایگانی‌شده از فهرست اصلی بیرون است و
 * یادآوری پایان اجاره‌اش تا وقتی بایگانی است متوقف می‌ماند (کرون
 * reminders آن را نمی‌بیند).
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  const action = body?.action;
  if (action !== "archive" && action !== "restore") {
    return NextResponse.json({ error: "عملیات معتبر نیست" }, { status: 400 });
  }
  const existing = await prisma.contract.findFirst({
    where: {
      id,
      createdById: session.user.id,
      deletedAt: null,
      archivedAt: action === "archive" ? null : { not: null },
    },
    select: AUDIT_SELECT,
  });
  if (!existing) return NextResponse.json({ error: "قرارداد پیدا نشد" }, { status: 404 });
  const now = new Date();
  const contract = await prisma.$transaction(async (tx) => {
    const updated = await tx.contract.update({
      where: { id },
      data: action === "archive"
        ? { archivedAt: now, archivedById: session.user.id }
        : { archivedAt: null, archivedById: null },
      include: CONTRACT_INCLUDE,
    });
    await createAuditLog({
      actorId: session.user.id,
      action: action === "archive" ? "CONTRACT_ARCHIVED" : "CONTRACT_RESTORED",
      entityType: "Contract",
      entityId: id,
      oldValue: contractAuditSnapshot(existing),
      newValue: contractAuditSnapshot(updated),
      client: tx,
    });
    return updated;
  });
  return NextResponse.json({ contract });
}

/**
 * حذف نرم — فقط مدیر قرارداد، و فقط قرارداد خودش. حذف فیزیکی وجود
 * ندارد: رکورد با deletedAt/deletedById می‌ماند، در هیچ فهرستی دیده
 * نمی‌شود و Audit حذف با انجام‌دهنده داخل همان تراکنش ثبت می‌شود.
 */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  if (!session.user.isContractManager) {
    return NextResponse.json({ error: "حذف قرارداد فقط برای مدیر قرارداد است" }, { status: 403 });
  }
  const { id } = await params;
  const existing = await prisma.contract.findFirst({
    where: { id, createdById: session.user.id, deletedAt: null },
    select: AUDIT_SELECT,
  });
  if (!existing) return NextResponse.json({ error: "قرارداد پیدا نشد" }, { status: 404 });
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const deleted = await tx.contract.update({
      where: { id },
      data: { deletedAt: now, deletedById: session.user.id },
      select: AUDIT_SELECT,
    });
    await createAuditLog({
      actorId: session.user.id,
      action: "CONTRACT_DELETED",
      entityType: "Contract",
      entityId: id,
      oldValue: contractAuditSnapshot(existing),
      newValue: contractAuditSnapshot(deleted),
      client: tx,
    });
  });
  return NextResponse.json({ ok: true });
}
