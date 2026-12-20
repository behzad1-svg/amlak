import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";

// انتخاب‌گر معامله بسته‌شده برای کارت تحویل: فقط نام طرفین و نشانی ملک،
// بدون هیچ جزئیات مالی قرارداد. مشاور فقط معامله‌های خودش را می‌بیند، مدیر همه را.
export async function GET(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "وارد نشده‌اید" }, { status: 401 });
  const search = req.nextUrl.searchParams.get("search")?.trim() ?? "";
  const rows = await prisma.deal.findMany({
    where: {
      status: "COMPLETED",
      ...(session.user.role === "OWNER" ? {} : { agentId: session.user.id }),
      ...(search
        ? {
            OR: [
              { customer: { name: { contains: search, mode: "insensitive" } } },
              { property: { title: { contains: search, mode: "insensitive" } } },
              { property: { code: { contains: search, mode: "insensitive" } } },
              { property: { owner: { name: { contains: search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      customerId: true,
      propertyId: true,
      contractAt: true,
      customer: { select: { name: true, phone: true } },
      property: {
        select: {
          title: true, code: true, address: true, region: true, dealType: true,
          owner: { select: { name: true, phone: true } },
        },
      },
    },
    orderBy: { contractAt: "desc" },
    take: 50,
  });
  return NextResponse.json(rows.map((d) => ({
    id: d.id,
    customerId: d.customerId,
    propertyId: d.propertyId,
    sellerName: d.property.owner.name,
    sellerPhone: d.property.owner.phone,
    buyerName: d.customer.name,
    buyerPhone: d.customer.phone,
    propertyTitle: d.property.title,
    propertyCode: d.property.code,
    address: d.property.address || d.property.region,
    dealType: d.property.dealType,
  })));
}
