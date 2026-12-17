import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";
import { serializeBigInt } from "@/lib/utils";
import { getCurrentJalaliMonthBounds, summarizeMonth, summarizeMonthByAgent, type DealListItem } from "@/lib/deals";
import { persianSearchVariants } from "@/lib/search";

// خلاصه ماه جاری معامله‌ها سمت سرور حساب می‌شود تا مستقل از صفحه‌بندی
// لیست و «نمایش بیشتر» باشد؛ قبلاً از معامله‌های بارگذاری‌شده در صفحه
// حساب می‌شد و بعد از صفحه اول کمتر از واقع نشان می‌داد.
// قانون همان قانون قبلی است: فقط «قرارداد شده» با تاریخ قرارداد
// (وگرنه تاریخ ثبت) داخل ماه شمسی جاری، با همان فیلتر جاری صفحه و
// همان محدوده دید لیست معامله‌ها.
export async function GET(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") ?? "").trim();
  const status = searchParams.get("status") ?? "";
  const dealType = searchParams.get("dealType") ?? "";
  const agentId = searchParams.get("agentId") ?? "";

  const bounds = getCurrentJalaliMonthBounds();
  const empty = {
    label: bounds.label,
    count: 0,
    contractTotal: BigInt(0),
    commissionTotal: BigInt(0),
    perAgent: [],
  };
  // خلاصه فقط قراردادشده‌هاست؛ فیلتر وضعیت دیگری یعنی خلاصه خالی
  if (status && status !== "COMPLETED") {
    return NextResponse.json(serializeBigInt(empty));
  }

  const and: Record<string, unknown>[] = [
    { status: "COMPLETED" },
    {
      OR: [
        { contractAt: { gte: bounds.start, lt: bounds.end } },
        { contractAt: null, createdAt: { gte: bounds.start, lt: bounds.end } },
      ],
    },
  ];
  if (dealType) and.push({ property: { dealType } });
  // فیلتر مشاور فقط برای مدیر است؛ مشاور در محدوده دید خودش می‌ماند
  if (agentId && session.user.role === "OWNER") and.push({ agentId });
  if (session.user.role !== "OWNER") {
    and.push({
      OR: [
        { agentId: session.user.id },
        { customer: { assignedAgentId: session.user.id } },
        { shares: { some: { userId: session.user.id } } },
      ],
    });
  }
  if (search) {
    const variants = persianSearchVariants(search);
    and.push({
      OR: variants.flatMap((v) => [
        { property: { code: { contains: v, mode: "insensitive" } } },
        { property: { title: { contains: v, mode: "insensitive" } } },
        { customer: { name: { contains: v, mode: "insensitive" } } },
      ]),
    });
  }

  const deals = await prisma.deal.findMany({
    where: { AND: and },
    select: {
      id: true,
      status: true,
      contractAt: true,
      createdAt: true,
      dealSalePriceToman: true,
      dealDepositToman: true,
      dealMonthlyRentToman: true,
      commissionToman: true,
      sellerCommissionToman: true,
      buyerCommissionToman: true,
      property: { select: { dealType: true } },
      agent: { select: { id: true, name: true } },
    },
  });

  const items = deals as unknown as DealListItem[];
  const summary = summarizeMonth(items, bounds);
  const perAgent = summarizeMonthByAgent(items, bounds);
  return NextResponse.json(
    serializeBigInt({ label: bounds.label, ...summary, perAgent })
  );
}
