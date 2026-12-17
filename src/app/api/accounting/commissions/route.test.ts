// ماسک فهرست کمیسیون‌ها: غیر مدیر مبلغ کامل و شماره مشتری را نمی‌بیند.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";
import type { MockSession } from "@/lib/test-session";

const authSession = vi.hoisted(() => ({ current: null as MockSession | null }));
vi.mock("@/lib/auth", () => ({ getSessionFromCookies: async () => authSession.current }));
const prismaMock = vi.hoisted(() => ({ deal: { findMany: vi.fn(), count: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/apiRateLimit", () => ({ enforceApiRateLimit: async () => null }));

function setSession(id: string, role: string) {
  authSession.current = {
    user: { id, name: "تست", role, active: true, tokenVersion: 1, permissions: {} },
    payload: { userId: id, role, tokenVersion: 1 },
  } as MockSession;
}

function dealRow() {
  return {
    id: "d1",
    status: "COMPLETED",
    contractAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    commissionToman: BigInt(50_000_000),
    commissionPercent: 0.5,
    taxRatePct: 10,
    sellerCommissionToman: BigInt(25_000_000),
    sellerCommissionPercent: 0.25,
    buyerCommissionToman: BigInt(25_000_000),
    buyerCommissionPercent: 0.25,
    sellerReceivedToman: BigInt(25_000_000),
    buyerReceivedToman: null,
    sellerShiriniToman: BigInt(10_000_000),
    buyerShiriniToman: null,
    discountToman: null,
    sellerDiscountToman: null,
    buyerDiscountToman: null,
    commissionPaid: false,
    commissionPaidAt: null,
    dealSalePriceToman: BigInt(10_000_000_000),
    dealDepositToman: null,
    dealMonthlyRentToman: null,
    officePct: 50,
    officeShiriniPct: null,
    customer: { id: "c1", name: "مشتری", phone: "09170000001" },
    property: { id: "p1", title: "ملک", dealType: "SALE", region: "سنگی", salePriceToman: BigInt(10_000_000_000), depositToman: null, monthlyRentToman: null },
    agent: { id: "a1", name: "مشاور یک" },
    shares: [
      { id: "s1", userId: "a1", name: "مشاور یک", pct: 50, shiriniPct: 50, settled: false, settledAt: null },
      { id: "s2", userId: "a2", name: "سهامدار", pct: 0, shiriniPct: 0, settled: false, settledAt: null },
    ],
  };
}

describe("GET /api/accounting/commissions — ماسک غیر مدیر", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.deal.findMany.mockResolvedValue([dealRow()]);
    prismaMock.deal.count.mockResolvedValue(1);
  });

  it("مدیر مبلغ کامل و شماره مشتری را می‌بیند", async () => {
    setSession("owner", "OWNER");
    const body = await (await GET(new NextRequest("http://localhost/api/accounting/commissions"))).json();
    expect(body[0].dealSalePriceToman).toBe("10000000000");
    expect(body[0].commissionToman).toBe("50000000");
    expect(body[0].customer.phone).toBe("09170000001");
    expect(body[0].hasIncome).toBe(true);
  });

  it.each([
    ["مشاور صاحب معامله", "a1"],
    ["سهامدار", "a2"],
  ])("%s مبلغ کامل و شماره را نمی‌بیند و فقط سهم خودش را دارد", async (_label, id) => {
    setSession(id, "AGENT");
    const body = await (await GET(new NextRequest("http://localhost/api/accounting/commissions"))).json();
    const d = body[0];
    expect(d.dealSalePriceToman).toBeNull();
    expect(d.commissionToman).toBeNull();
    expect(d.sellerCommissionToman).toBeNull();
    expect(d.sellerShiriniToman).toBeNull();
    expect(d.sellerReceivedToman).toBeNull();
    expect(d.customer.phone).toBeNull();
    expect(d.property.salePriceToman).toBeNull();
    expect(d.hasIncome).toBe(true);
    expect(d.shares).toHaveLength(1);
    expect(d.shares[0].userId).toBe(id);
    expect(JSON.stringify(d)).not.toContain("09170000001");
    expect(JSON.stringify(d)).not.toContain("10000000000");
  });
});
