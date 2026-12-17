import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createAuditLog } from "@/lib/audit";
import { contractAuditSnapshot } from "@/lib/contractAudit";
import { CONTRACT_INCLUDE, parseContractPayload, requireContractAccess, validateContractReferences } from "@/lib/contracts";

export const dynamic = "force-dynamic";

/**
 * لیست قراردادهای ذخیره‌شده — فقط مدیر و مدیر قرارداد، و هر کس فقط
 * قراردادهای خودش را می‌بیند. پیش‌فرض فهرست اصلی است (نه بایگانی، نه
 * حذف‌شده)؛ با ?archived=1 بخش بایگانی برمی‌گردد. قرارداد حذف نرم‌شده
 * در هیچ فهرستی نیست. canDelete فقط برای مدیر قرارداد true است.
 */
export async function GET(req: NextRequest) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const archived = req.nextUrl.searchParams.get("archived") === "1";
  const contracts = await prisma.contract.findMany({
    where: {
      createdById: session.user.id,
      deletedAt: null,
      archivedAt: archived ? { not: null } : null,
    },
    include: CONTRACT_INCLUDE,
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return NextResponse.json({ contracts, canDelete: Boolean(session.user.isContractManager) });
}

/** ذخیرهٔ قرارداد جدید؛ ساخت و Audit در یک تراکنش‌اند تا قرارداد بی‌رد ساخته نشود. */
export async function POST(req: NextRequest) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const parsed = parseContractPayload(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const refError = await validateContractReferences(prisma as never, session.user, parsed.payload);
  if (refError) return NextResponse.json({ error: refError }, { status: 403 });
  const contract = await prisma.$transaction(async (tx) => {
    const created = await tx.contract.create({
      data: { ...parsed.payload, data: parsed.payload.data as never, createdById: session.user.id },
      include: CONTRACT_INCLUDE,
    });
    await createAuditLog({
      actorId: session.user.id,
      action: "CONTRACT_CREATED",
      entityType: "Contract",
      entityId: created.id,
      newValue: contractAuditSnapshot(created),
      client: tx,
    });
    return created;
  });
  return NextResponse.json({ contract }, { status: 201 });
}
