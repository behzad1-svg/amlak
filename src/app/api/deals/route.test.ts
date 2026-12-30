// تأیید مدیر برای مشتری موفق برداشته شد (۹ دی ۱۴۰۵): مشاور هم مثل مدیر
// مستقیم معامله قطعی (COMPLETED) می‌سازد؛ فایل SOLD و مشتری WON می‌شود.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import type { MockSession } from "@/lib/test-session";

const authSession = vi.hoisted(() => ({
  current: null as MockSession | null,
}));
vi.mock("@/lib/auth", () => ({
  getSessionFromCookies: async () => authSession.current,
  validateSession: async () => authSession.current,
  setAuthCookie: async () => {},
  clearAuthCookie: async () => {},
  hashPassword: async () => {
    throw new Error("hashPassword is not mocked here");
  },
  verifyPassword: async () => false,
  signToken: async () => {
    throw new Error("signToken is not mocked here");
  },
  verifyToken: async () => null,
  invalidateUserTokens: async () => {},
  COOKIE_NAME_EXPORT: "saj_token",
}));

const txMock = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  propertyFindUnique: vi.fn(),
  propertyUpdate: vi.fn(),
  dealFindFirst: vi.fn(),
  dealCreate: vi.fn(),
  customerUpdate: vi.fn(),
}));
const prismaMock = vi.hoisted(() => ({
  customer: { findUnique: vi.fn() },
  property: { findUnique: vi.fn() },
  deal: { findFirst: vi.fn() },
  $transaction: vi.fn(),
  activity: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));
vi.mock("@/lib/settings", () => ({ getTaxRatePct: async () => 10 }));

const OWNER = { id: "u-owner", name: "مدیر ساج", role: "OWNER" };
const AGENT_A = { id: "u-a", name: "دانیال عباسی", role: "AGENT" };

function setSession(user: { id: string; name: string; role: string } | null) {
  authSession.current = user
    ? {
        user: { ...user, active: true, tokenVersion: 1, permissions: {} },
        payload: { userId: user.id, role: user.role, tokenVersion: 1 },
      }
    : null;
}

function propertyRow() {
  return {
    id: "p1",
    status: "ACTIVE",
    dealType: "SALE",
    listedById: "u-a",
    visibility: "PRIVATE",
    salePriceToman: BigInt(10_000_000_000),
    depositToman: null,
    monthlyRentToman: null,
  };
}

function customerRow() {
  return {
    id: "c1",
    name: "مشتری تست",
    phone: "09170000001",
    stage: "INITIAL_CONTACT",
    assignedAgentId: "u-a",
    deletedAt: null,
  };
}

function postDeal(body: Record<string, unknown>) {
  return POST(
    new NextRequest("http://localhost/api/deals", {
      method: "POST",
      body: JSON.stringify(body),
    })
  );
}

describe("POST /api/deals — ثبت مستقیم موفق بدون تأیید مدیر", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.customer.findUnique.mockResolvedValue(customerRow());
    prismaMock.property.findUnique.mockResolvedValue(propertyRow());
    prismaMock.deal.findFirst.mockResolvedValue(null);
    txMock.propertyFindUnique.mockResolvedValue(propertyRow());
    txMock.dealFindFirst.mockResolvedValue(null);
    txMock.dealCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "d1",
      ...data,
    }));
    txMock.propertyUpdate.mockResolvedValue({});
    txMock.customerUpdate.mockResolvedValue({});
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        $queryRaw: txMock.queryRaw,
        property: { findUnique: txMock.propertyFindUnique, update: txMock.propertyUpdate },
        deal: { findFirst: txMock.dealFindFirst, create: txMock.dealCreate },
        customer: { update: txMock.customerUpdate },
      })
    );
    prismaMock.activity.create.mockResolvedValue({});
  });

  it("مشاور با status COMPLETED مستقیم معامله قطعی می‌سازد؛ فایل SOLD و مشتری WON می‌شود", async () => {
    setSession(AGENT_A);
    const res = await postDeal({ customerId: "c1", propertyId: "p1", status: "COMPLETED" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("COMPLETED");
    expect(txMock.dealCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "COMPLETED" }) })
    );
    expect(txMock.propertyUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "SOLD" }) })
    );
    expect(txMock.customerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ stage: "WON" }) })
    );
  });

  it("مشاور همچنان نمی‌تواند کمیسیون تعیین کند", async () => {
    setSession(AGENT_A);
    const res = await postDeal({ customerId: "c1", propertyId: "p1", status: "COMPLETED", commissionToman: "1000000" });
    expect(res.status).toBe(403);
    expect(txMock.dealCreate).not.toHaveBeenCalled();
  });

  it("مشاور بدون status هم PENDING می‌سازد", async () => {
    setSession(AGENT_A);
    const res = await postDeal({ customerId: "c1", propertyId: "p1" });
    expect(res.status).toBe(201);
    expect((await res.json()).status).toBe("PENDING");
  });

  it("مدیر با status COMPLETED معامله قطعی می‌سازد؛ فایل SOLD و مشتری WON می‌شود", async () => {
    setSession(OWNER);
    const res = await postDeal({ customerId: "c1", propertyId: "p1", status: "COMPLETED" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("COMPLETED");
    expect(txMock.propertyUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "SOLD" }) })
    );
    expect(txMock.customerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ stage: "WON" }) })
    );
  });
});
