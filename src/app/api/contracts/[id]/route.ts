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
} as const;

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const { id } = await params;
  const contract = await prisma.contract.findFirst({ where: { id, createdById: session.user.id }, include: CONTRACT_INCLUDE });
  if (!contract) return NextResponse.json({ error: "قرارداد پیدا نشد" }, { status: 404 });
  return NextResponse.json({ contract });
}

/** ویرایش قرارداد ذخیره‌شده؛ اگر تاریخ پایان اجاره عوض شود، یادآوری‌های تمدید از نو حساب می‌شوند. ویرایش و Audit در یک تراکنش‌اند. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const { id } = await params;
  const existing = await prisma.contract.findFirst({ where: { id, createdById: session.user.id }, select: AUDIT_SELECT });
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

/** حذف فیزیکی فعلی سر جایش است (حذف نرم بعد از Baseline مرحله ۳)؛ ولی دیگر بی‌رد نیست: حذف و Audit در یک تراکنش‌اند. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const { id } = await params;
  const existing = await prisma.contract.findFirst({ where: { id, createdById: session.user.id }, select: AUDIT_SELECT });
  if (!existing) return NextResponse.json({ error: "قرارداد پیدا نشد" }, { status: 404 });
  await prisma.$transaction(async (tx) => {
    await tx.contract.delete({ where: { id } });
    await createAuditLog({
      actorId: session.user.id,
      action: "CONTRACT_DELETED",
      entityType: "Contract",
      entityId: id,
      oldValue: contractAuditSnapshot(existing),
      client: tx,
    });
  });
  return NextResponse.json({ ok: true });
}
