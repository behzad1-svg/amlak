import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { isValidPhotoDataUrl } from "@/lib/handover";
import { persianSearchOr, persianSearchVariants } from "@/lib/search";
import { tehranDayBounds } from "@/lib/jalali";
import { canAccessCustomer, hasRestrictedAccess } from "@/lib/access";
import { enforceApiRateLimit } from "@/lib/apiRateLimit";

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

/** سقف حجم کل بدنهٔ صورت‌جلسه — عکس‌ها سمت کلاینت فشرده می‌شوند
 * (۱۰۰۰px، JPEG)؛ سقف سخاوتمندانه ولی جلوی DoS حافظه را می‌گیرد. */
export const HANDOVER_MAX_BODY_BYTES = 20 * 1024 * 1024;
export function handoverBodyTooLarge(req: NextRequest): boolean {
  const len = Number(req.headers.get("content-length") ?? 0);
  return Number.isFinite(len) && len > HANDOVER_MAX_BODY_BYTES;
}

export function validateHandoverPhotos(data: z.infer<typeof handoverSchema>): string | null {
  let total = 0;
  for (const item of data.items) for (const p of item.photos) total += p.length;
  for (const sig of [data.delivererSignature, data.receiverSignature, data.advisorSignature])
    if (sig) total += sig.length;
  if (total > HANDOVER_MAX_BODY_BYTES) return "حجم عکس‌های صورتجلسه بیش از حد است";
  for (const item of data.items) {
    if (item.photos.length > 2) return "برای هر قلم حداکثر دو عکس می‌شود گذاشت";
    for (const p of item.photos) if (!isValidPhotoDataUrl(p)) return "عکس معتبر نیست";
  }
  for (const sig of [data.delivererSignature, data.receiverSignature, data.advisorSignature]) {
    if (sig && !isValidPhotoDataUrl(sig)) return "امضا معتبر نیست";
  }
  return null;
}

/** مشتری/فایل پیوندشده باید برای همین مشاور قابل دسترس باشد؛ وگرنه پاسخ
 *  نام/شماره مشتری و آدرس دقیق فایل دیگران را لو می‌دهد (IDOR). */
export async function validateHandoverLinks(
  user: { id: string; role: string },
  customerId: string | null | undefined,
  propertyId: string | null | undefined
): Promise<string | null> {
  if (customerId) {
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { assignedAgentId: true, deletedAt: true },
    });
    if (!customer || customer.deletedAt || !canAccessCustomer(user, customer)) return "مشتری معتبر نیست";
  }
  if (propertyId) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      select: { listedById: true, visibility: true, isOfficeFile: true, deletedAt: true },
    });
    if (!property || property.deletedAt) return "فایل معتبر نیست";
    const full =
      user.role === "OWNER" ||
      property.listedById === user.id ||
      property.isOfficeFile ||
      (await hasRestrictedAccess(prisma as never, propertyId, user.id));
    if (!full) return "فایل معتبر نیست";
  }
  return null;
}

const INCLUDE = {
  advisor: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true, phone: true } },
  property: { select: { id: true, title: true, code: true, address: true, region: true } },
};

export async function GET(req?: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  // مدیر همه تحویل‌ها را می‌بیند؛ مشاور فقط تحویل‌های خودش را.
  // جستجو (مالک/تحویل‌دهنده، مستاجر/تحویل‌گیرنده، بازه تاریخ تحویل)
  // همیشه داخل همین محدوده اعمال می‌شود و آن را دور نمی‌زند.
  const params = req?.nextUrl.searchParams;
  const owner = params?.get("owner")?.trim() ?? "";
  const tenant = params?.get("tenant")?.trim() ?? "";
  const from = params?.get("from") ?? "";
  const to = params?.get("to") ?? "";
  const and: Record<string, unknown>[] = [];
  if (session.user.role !== "OWNER") and.push({ advisorId: session.user.id });
  if (owner) and.push({ OR: persianSearchOr(["delivererName", "delivererPhone"], owner) });
  if (tenant) {
    and.push({
      OR: [
        ...persianSearchOr(["receiverName", "receiverPhone"], tenant),
        ...persianSearchVariants(tenant).flatMap((v) => [
          { customer: { name: { contains: v, mode: "insensitive" } } },
          { customer: { phone: { contains: v, mode: "insensitive" } } },
        ]),
      ],
    });
  }
  const fromDate = from ? new Date(from) : null;
  const toDate = to ? new Date(to) : null;
  if ((from && (!fromDate || Number.isNaN(fromDate.getTime()))) || (to && (!toDate || Number.isNaN(toDate.getTime()))))
    return NextResponse.json({ error: "تاریخ جستجو معتبر نیست" }, { status: 400 });
  if (fromDate && toDate && tehranDayBounds(fromDate).start > tehranDayBounds(toDate).start)
    return NextResponse.json({ error: "تاریخ شروع بعد از تاریخ پایان است" }, { status: 400 });
  if (fromDate || toDate) {
    and.push({
      handedAt: {
        ...(fromDate ? { gte: tehranDayBounds(fromDate).start } : {}),
        ...(toDate ? { lt: tehranDayBounds(toDate).end } : {}),
      },
    });
  }
  const where = and.length ? { AND: and } : {};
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
