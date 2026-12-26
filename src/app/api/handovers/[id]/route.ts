import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { handoverBodyTooLarge, handoverSchema, validateHandoverLinks, validateHandoverPhotos } from "../route";
import { enforceApiRateLimit } from "@/lib/apiRateLimit";

const INCLUDE = {
  advisor: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true, phone: true } },
  property: { select: { id: true, title: true, code: true, address: true, region: true } },
  parent: { select: { id: true, items: true, receiverName: true, handedAt: true } },
  returns: { select: { id: true, createdAt: true }, orderBy: { createdAt: "desc" as const } },
};

async function loadOwned(id: string, userId: string, role: string) {
  const row = await prisma.handover.findUnique({ where: { id }, include: INCLUDE });
  if (!row) return { error: NextResponse.json({ error: "صورتجلسه پیدا نشد" }, { status: 404 }) };
  if (role !== "OWNER" && row.advisorId !== userId)
    return { error: NextResponse.json({ error: "دسترسی ندارید" }, { status: 403 }) };
  return { row };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const { id } = await params;
  const { row, error } = await loadOwned(id, session.user.id, session.user.role);
  if (error) return error;
  return NextResponse.json(row);
}

// ویرایش: مشاور صاحب صورتجلسه و مدیر (مدیر حتی بعد از امضا هم می‌تواند ویرایش کند)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const { id } = await params;
  const { row, error } = await loadOwned(id, session.user.id, session.user.role);
  if (error) return error;
  const limited = await enforceApiRateLimit("handover-write", session.user.id);
  if (limited) return limited;
  if (handoverBodyTooLarge(req))
    return NextResponse.json({ error: "حجم صورتجلسه بیش از حد مجاز است" }, { status: 413 });
  const parsed = handoverSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const photoError = validateHandoverPhotos(parsed.data);
  if (photoError) return NextResponse.json({ error: photoError }, { status: 400 });
  const d = parsed.data;
  const linkError = await validateHandoverLinks(session.user, d.customerId, d.propertyId);
  if (linkError) return NextResponse.json({ error: linkError }, { status: 403 });
  const updated = await prisma.handover.update({
    where: { id },
    data: {
      kind: d.kind,
      customerId: d.customerId ?? null,
      propertyId: d.propertyId ?? null,
      address: d.address ?? null,
      delivererName: d.delivererName,
      delivererPhone: d.delivererPhone ?? null,
      receiverName: d.receiverName,
      receiverPhone: d.receiverPhone ?? null,
      items: d.items,
      delivererSignature: d.delivererSignature ?? null,
      receiverSignature: d.receiverSignature ?? null,
      advisorSignature: d.advisorSignature === undefined ? row!.advisorSignature : d.advisorSignature,
      notes: d.notes ?? null,
    },
    include: INCLUDE,
  });
  await createAuditLog({
    actorId: session.user.id,
    action: "HANDOVER_UPDATED",
    entityType: "Handover",
    entityId: id,
    newValue: { kind: d.kind, receiverName: d.receiverName },
  });
  return NextResponse.json(updated);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  if (session.user.role !== "OWNER")
    return NextResponse.json({ error: "حذف صورتجلسه فقط دست مدیر است" }, { status: 403 });
  const { id } = await params;
  const { error } = await loadOwned(id, session.user.id, session.user.role);
  if (error) return error;
  await prisma.handover.delete({ where: { id } });
  await createAuditLog({
    actorId: session.user.id,
    action: "HANDOVER_DELETED",
    entityType: "Handover",
    entityId: id,
  });
  return NextResponse.json({ ok: true });
}
