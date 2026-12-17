// خلاصه ماهانه سمت سرور: با معامله بیشتر از یک صفحه (۲۰۰) هم جمع ماه
// کامل است و به صفحه‌بندی لیست وابسته نیست.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";
import { getCurrentJalaliMonthBounds } from "@/lib/deals";
import type { MockSession } from "@/lib/test-session";

const authSession = vi.hoisted(() => ({ current: null as MockSession | null }));
vi.mock("@/lib/auth", () => ({
  getSessionFromCookies: async () => authSession.current,
}));
const prismaMock = vi.hoisted(() => ({ deal: { findMany: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

function setSession(role: string) {
  authSession.current = {
    user: { id: "u1", name: "تست", role, active: true, tokenVersion: 1, permissions: {} },
    payload: { userId: "u1", role, tokenVersion: 1 },
  } as MockSession;
}

function dealRow(i: number) {
  const bounds = getCurrentJalaliMonthBounds();
  const at = new Date(bounds.start.getTime() + 24 * 3600 * 1000);
  return {
    id: `d${i}`,
    status: "COMPLETED",
    contractAt: at,
    createdAt: at,
    dealSalePriceToman: BigInt(1_000_000_000),
    dealDepositToman: null,
    dealMonthlyRentToman: null,
    commissionToman: null,
    sellerCommissionToman: BigInt(2_500_000),
    buyerCommissionToman: BigInt(2_500_000),
    property: { dealType: "SALE" },
    agent: { id: i % 2 ? "a1" : "a2", name: i % 2 ? "مشاور یک" : "مشاور دو" },
  };
}

describe("GET /api/deals/month-summary", () => {
  beforeEach(() => vi.clearAllMocks());

  it("جمع ماه با ۲۵۰ معامله (بیشتر از یک صفحه) کامل حساب می‌شود", async () => {
    setSession("OWNER");
    prismaMock.deal.findMany.mockResolvedValue(Array.from({ length: 250 }, (_, i) => dealRow(i)));
    const res = await GET(new NextRequest("http://localhost/api/deals/month-summary"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBe(250);
    expect(body.contractTotal).toBe(String(BigInt(250) * BigInt(1_000_000_000)));
    expect(body.commissionTotal).toBe(String(BigInt(250) * BigInt(5_000_000)));
    expect(body.perAgent).toHaveLength(2);
    // کوئری خلاصه صفحه‌بندی ندارد
    const arg = prismaMock.deal.findMany.mock.calls[0][0];
    expect(arg.take).toBeUndefined();
    expect(arg.skip).toBeUndefined();
  });

  it("فیلتر وضعیت غیر قراردادشده خلاصه خالی می‌دهد و کوئری نمی‌زند", async () => {
    setSession("OWNER");
    const res = await GET(new NextRequest("http://localhost/api/deals/month-summary?status=PENDING"));
    const body = await res.json();
    expect(body.count).toBe(0);
    expect(prismaMock.deal.findMany).not.toHaveBeenCalled();
  });

  it("بدون ورود ۴۰۱ است", async () => {
    authSession.current = null;
    const res = await GET(new NextRequest("http://localhost/api/deals/month-summary"));
    expect(res.status).toBe(401);
  });
});
