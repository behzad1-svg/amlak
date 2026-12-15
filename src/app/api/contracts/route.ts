import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CONTRACT_INCLUDE, parseContractPayload, requireContractAccess, validateContractReferences } from "@/lib/contracts";

export const dynamic = "force-dynamic";

/** لیست قراردادهای ذخیره‌شده — فقط مدیر و مدیر قرارداد، و هر کس فقط قراردادهای خودش را می‌بیند. */
export async function GET() {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const contracts = await prisma.contract.findMany({
    where: { createdById: session.user.id },
    include: CONTRACT_INCLUDE,
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return NextResponse.json({ contracts });
}

/** ذخیرهٔ قرارداد جدید. */
export async function POST(req: NextRequest) {
  const { error, status, session } = await requireContractAccess();
  if (error || !session) return NextResponse.json({ error }, { status });
  const parsed = parseContractPayload(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const refError = await validateContractReferences(prisma as never, session.user, parsed.payload);
  if (refError) return NextResponse.json({ error: refError }, { status: 403 });
  const contract = await prisma.contract.create({
    data: { ...parsed.payload, data: parsed.payload.data as never, createdById: session.user.id },
    include: CONTRACT_INCLUDE,
  });
  return NextResponse.json({ contract }, { status: 201 });
}
