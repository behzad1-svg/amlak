import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { isValidPhotoDataUrl } from "@/lib/handover";

const itemSchema = z.object({
  category: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  hint: z.string().max(200).optional(),
  status: z.enum(["OK", "DEFECTIVE", "MISSING"]).nullable(),
  note: z.string().max(1000).default(""),
  photos: z.array(z.string()).max(2).default([]),
});

export const handoverSchema = z.object({
  kind: z.enum(["TENANT", "BUYER", "RETURN"]).default("TENANT"),
  parentId: z.string().nullable().optional(),
  customerId: z.string().nullable().optional(),
  propertyId: z.string().nullable().optional(),
  address: z.string().max(500).nullable().optional(),
  delivererName: z.string().min(1, "نام و نام خانوادگی تحویل‌دهنده را بنویسید").max(200),
  delivererPhone: z.string().max(30).nullable().optional(),
  receiverName: z.string().min(1, "نام و نام خانوادگی تحویل‌گیرنده را بنویسید").max(200),
  receiverPhone: z.string().max(30).nullable().optional(),
  items: z.array(itemSchema).min(1).max(200),
  delivererSignature: z.string().nullable().optional(),
  receiverSignature: z.string().nullable().optional(),
  advisorSignature: z.string().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export function validateHandoverPhotos(data: z.infer<typeof handoverSchema>): string | null {
  for (const item of data.items) {
    if (item.photos.length > 2) return "برای هر قلم حداکثر دو عکس می‌شود گذاشت";
    for (const p of item.photos) if (!isValidPhotoDataUrl(p)) return "عکس معتبر نیست";
  }
  for (const sig of [data.delivererSignature, data.receiverSignature, data.advisorSignature]) {
    if (sig && !isValidPhotoDataUrl(sig)) return "امضا معتبر نیست";
  }
  return null;
}

const INCLUDE = {
  advisor: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true, phone: true } },
  property: { select: { id: true, title: true, code: true, address: true, region: true } },
};

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  // مدیر همه تحویل‌ها را می‌بیند؛ مشاور فقط تحویل‌های خودش را
  const where = session.user.role === "OWNER" ? {} : { advisorId: session.user.id };
  const rows = await prisma.handover.findMany({
    where,
    include: INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  // در فهرست، عکس‌ها و امضاها را نمی‌فرستیم تا سبک بماند
  const list = rows.map((r) => ({
    ...r,
    items: (r.items as { status: string | null }[]).map((i) => ({ status: i.status })),
    delivererSignature: r.delivererSignature ? "signed" : null,
    receiverSignature: r.receiverSignature ? "signed" : null,
    advisorSignature: r.advisorSignature ? "signed" : null,
  }));
  return NextResponse.json(list);
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const parsed = handoverSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const photoError = validateHandoverPhotos(parsed.data);
  if (photoError) return NextResponse.json({ error: photoError }, { status: 400 });
  const d = parsed.data;
  if (d.parentId) {
    const parent = await prisma.handover.findUnique({ where: { id: d.parentId }, select: { advisorId: true } });
    if (!parent) return NextResponse.json({ error: "صورتجلسه تحویل پیدا نشد" }, { status: 404 });
    if (session.user.role !== "OWNER" && parent.advisorId !== session.user.id)
      return NextResponse.json({ error: "دسترسی ندارید" }, { status: 403 });
  }
  // امضای مشاور اگر دستی نیامده باشد، از امضای ثابت ذخیره‌شده خودش می‌آید
  let advisorSignature = d.advisorSignature ?? null;
  if (d.advisorSignature === undefined) {
    const me = await prisma.user.findUnique({ where: { id: session.user.id }, select: { signature: true } });
    advisorSignature = me?.signature ?? null;
  }
  const created = await prisma.handover.create({
    data: {
      kind: d.kind,
      parentId: d.parentId ?? null,
      advisorId: session.user.id,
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
      advisorSignature,
      notes: d.notes ?? null,
    },
    include: INCLUDE,
  });
  await createAuditLog({
    actorId: session.user.id,
    action: "HANDOVER_CREATED",
    entityType: "Handover",
    entityId: created.id,
    newValue: { kind: d.kind, receiverName: d.receiverName },
  });
  return NextResponse.json(created, { status: 201 });
}
