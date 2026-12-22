import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";

// ضربان فعالیت: کاربرِ واقعاً فعال در صفحه (تاچ/کلیک تازه) هر چند دقیقه این
// درخواست سبک را می‌فرستد تا فعالیتش سمت سرور ثبت شود؛ وگرنه کار طولانی روی
// خود گوشی (مثل پر کردن ۵۳ قلم کارت تحویل، بدون هیچ درخواستی تا لحظهٔ تأیید)
// از نظر سرور بی‌فعالیتی حساب می‌شد و موقع تأیید بیرون می‌افتاد.
// ثبت فعالیت داخل validateSession با throttle پنج‌دقیقه‌ای انجام می‌شود و
// قانون خروج ۲۰ دقیقه‌ای بی‌فعالیتی واقعی دست نخورده می‌ماند.
export async function POST() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  return NextResponse.json({ ok: true });
}
