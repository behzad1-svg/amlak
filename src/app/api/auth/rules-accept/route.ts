import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// تأیید قوانین دفتر در اولین ورود — سمت سرور روی کاربر ثبت می‌شود تا روی
// هیچ دستگاهی دوباره نشان داده نشود. فقط بار اول نوشته می‌شود؛ تأیید دوباره
// همان زمان اول را نگه می‌دارد.
export async function POST() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const updated = await prisma.user.updateMany({
    where: { id: session.user.id, rulesAcceptedAt: null },
    data: { rulesAcceptedAt: new Date() },
  });
  return NextResponse.json({ ok: true, alreadyAccepted: updated.count === 0 });
}
