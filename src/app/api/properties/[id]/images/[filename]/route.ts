import { NextRequest, NextResponse } from "next/server";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { hasRestrictedAccess } from "@/lib/access";
import { createAuditLog } from "@/lib/audit";
import {
  isSafeImageFilename,
  propertyImagesDir,
} from "@/lib/propertyImages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PropertyRow = {
  id: string;
  listedById: string;
  visibility: string;
  isOfficeFile: boolean;
  images: string[];
  deletedAt: Date | null;
};

// دیدن عکس = دسترسی کامل به فایل؛ بیننده TEAM_VISIBLE بدون تیک، عکس را نمی‌بیند
// (عکس می‌تواند ساختمان و آدرس را لو بدهد — همان قانون ماسک آدرس).
async function canViewImages(
  user: { id: string; role: string },
  property: PropertyRow,
): Promise<boolean> {
  if (user.role === "OWNER") return true;
  if (property.listedById === user.id) return true;
  if (property.isOfficeFile) return true;
  return hasRestrictedAccess(prisma as never, property.id, user.id);
}

function canEditImages(user: { id: string; role: string }, property: PropertyRow): boolean {
  return user.role === "OWNER" || property.listedById === user.id;
}

async function loadProperty(id: string): Promise<PropertyRow | null> {
  const property = await prisma.property.findUnique({
    where: { id },
    select: {
      id: true,
      listedById: true,
      visibility: true,
      isOfficeFile: true,
      images: true,
      deletedAt: true,
    },
  });
  if (!property || property.deletedAt) return null;
  return property as PropertyRow;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; filename: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const { id, filename } = await params;
  if (!isSafeImageFilename(filename)) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  const property = await loadProperty(id);
  if (!property) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  if (!(await canViewImages(session.user, property))) {
    return NextResponse.json({ error: "دسترسی ندارید" }, { status: 403 });
  }
  const url = `/api/properties/${id}/images/${filename}`;
  if (!property.images.includes(url)) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  const data = await readFile(path.join(propertyImagesDir(id), filename)).catch(() => null);
  if (!data) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  return new NextResponse(data as unknown as BodyInit, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(data.length),
      "Cache-Control": "private, max-age=3600, must-revalidate",
    },
  });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; filename: string }> }) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const { id, filename } = await params;
  if (!isSafeImageFilename(filename)) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  const property = await loadProperty(id);
  if (!property) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  if (!canEditImages(session.user, property)) {
    return NextResponse.json({ error: "دسترسی ندارید" }, { status: 403 });
  }
  const url = `/api/properties/${id}/images/${filename}`;
  if (!property.images.includes(url)) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });

  // فایلِ نیست روی دیسک، خطای حذف نیست — رکورد دیتابیس درست می‌شود
  await unlink(path.join(propertyImagesDir(id), filename)).catch(() => {});
  const images = property.images.filter((u) => u !== url);
  await prisma.property.update({ where: { id }, data: { images } });
  await createAuditLog({
    actorId: session.user.id,
    action: "PROPERTY_IMAGE_DELETED",
    entityType: "Property",
    entityId: id,
    newValue: { filename },
  });
  return NextResponse.json({ images });
}
