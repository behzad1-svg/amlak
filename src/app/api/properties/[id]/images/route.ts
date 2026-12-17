import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import {
  imageUrlFor,
  propertyImagesDir,
  validateImageUpload,
} from "@/lib/propertyImages";
import { processImageBuffer } from "@/lib/propertyImagesServer";
import { enforceApiRateLimit } from "@/lib/apiRateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ویرایش عکس = همان قانون ویرایش فایل: مدیر یا ثبت‌کننده فایل.
function canEditImages(user: { id: string; role: string }, property: { listedById: string }): boolean {
  return user.role === "OWNER" || property.listedById === user.id;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const { id } = await params;
  const property = await prisma.property.findUnique({
    where: { id },
    select: { id: true, listedById: true, images: true, deletedAt: true },
  });
  if (!property || property.deletedAt) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  if (!canEditImages(session.user, property)) {
    return NextResponse.json({ error: "دسترسی ندارید" }, { status: 403 });
  }
  const limited = await enforceApiRateLimit("image-upload", session.user.id);
  if (limited) return limited;

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "فرم معتبر نیست" }, { status: 400 });
  const files = form.getAll("images").filter((f): f is File => f instanceof File);
  const validationError = validateImageUpload(
    files.map((f) => ({ size: f.size, type: f.type })),
    property.images.length,
  );
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });

  const dir = propertyImagesDir(id);
  await mkdir(dir, { recursive: true });
  const saved: { filename: string; url: string }[] = [];
  try {
    for (const file of files) {
      const input = Buffer.from(await file.arrayBuffer());
      const processed = await processImageBuffer(input);
      const filename = `${randomUUID()}.jpg`;
      await writeFile(path.join(dir, filename), processed);
      saved.push({ filename, url: imageUrlFor(id, filename) });
    }
  } catch (e) {
    // نیم‌کاره نماند: فایل‌هایی که تا اینجا نوشته شدند پاک می‌شوند
    for (const s of saved) {
      await unlink(path.join(dir, s.filename)).catch(() => {});
    }
    console.error("[property-images] upload failed for", id, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "پردازش عکس ناموفق بود — دوباره تلاش کنید" }, { status: 500 });
  }

  const images = [...property.images, ...saved.map((s) => s.url)];
  await prisma.property.update({ where: { id }, data: { images } });
  await createAuditLog({
    actorId: session.user.id,
    action: "PROPERTY_IMAGES_UPLOADED",
    entityType: "Property",
    entityId: id,
    newValue: { count: saved.length },
  });
  return NextResponse.json({ images });
}
