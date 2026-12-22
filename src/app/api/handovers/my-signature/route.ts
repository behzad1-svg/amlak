import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { isValidPhotoDataUrl } from "@/lib/handover";

// امضای ثابت مشاور: هر کاربر فقط امضای خودش را می‌بیند، ثبت/عوض یا حذف می‌کند.
export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const me = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, signature: true },
  });
  return NextResponse.json({ userId: session.user.id, name: me?.name ?? session.user.name, signature: me?.signature ?? null });
}

const bodySchema = z.object({ signature: z.string().nullable() });

export async function PUT(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "امضا معتبر نیست" }, { status: 400 });
  const { signature } = parsed.data;
  if (signature !== null && !isValidPhotoDataUrl(signature))
    return NextResponse.json({ error: "امضا معتبر نیست" }, { status: 400 });
  const me = await prisma.user.update({
    where: { id: session.user.id },
    data: { signature },
    select: { name: true, signature: true },
  });
  return NextResponse.json(me);
}

export async function DELETE() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  await prisma.user.update({ where: { id: session.user.id }, data: { signature: null } });
  return NextResponse.json({ ok: true, signature: null });
}
