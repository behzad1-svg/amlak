// آی‌پی‌های یادگرفته‌شدهٔ دفتر — فهرست برای همهٔ کاربران واردشده، حذف فقط مدیر.
// یادگیریِ خودکار در مسیر ثبت ورود (check-in) انجام می‌شود؛ اینجا فقط نمایش و حذف است.
import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { getLearnedOfficeIps, removeLearnedOfficeIp } from "@/lib/learnedOfficeIp";
import { z } from "zod";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  if (session.user.role !== "OWNER") {
    return NextResponse.json({ error: "فقط مدیر می‌تواند آی‌پی‌های دفتر را ببیند" }, { status: 403 });
  }
  return NextResponse.json({ learnedIps: await getLearnedOfficeIps() });
}

const deleteSchema = z.object({
  ip: z.string().trim().min(1, "آی‌پی مشخص نشده است").max(45, "آی‌پی معتبر نیست"),
});

export async function DELETE(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  if (session.user.role !== "OWNER") {
    return NextResponse.json({ error: "فقط مدیر می‌تواند آی‌پیِ یادگرفته‌شده را حذف کند" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const removed = await removeLearnedOfficeIp(parsed.data.ip);
  if (!removed) {
    return NextResponse.json({ error: "این آی‌پی در فهرست یادگرفته‌شده‌ها نیست." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
