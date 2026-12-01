// نگهبان انتقال (پروفایل جداگانه به‌ازای هر مشاور): انتقال نباید برای
// مشاور مقصد پروفایل دوم با همان شماره بسازد.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { PATCH } from "./route";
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

const prismaMock = vi.hoisted(() => ({
  customer: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  customerTransfer: { findFirst: vi.fn(), create: vi.fn() },
  user: { findUnique: vi.fn() },
  activity: { create: vi.fn() },
  notification: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));
vi.mock("@/lib/matching", () => ({
  deleteMatchNotificationsForSource: vi.fn(),
  runMatchingForCustomer: vi.fn(),
}));

const OWNER = { id: "u-owner", name: "مدیر ساج", role: "OWNER" };

function setSession(user: { id: string; name: string; role: string } | null) {
  authSession.current = user
    ? {
        user: { ...user, active: true, tokenVersion: 1, permissions: {} },
        payload: { userId: user.id, role: user.role, tokenVersion: 1 },
      }
    : null;
}

function existingCustomer(type = "BUYER") {
  return {
    id: "c1",
    name: "مشتری تست",
    phone: "09170000001",
    type,
    stage: "INITIAL_CONTACT",
    assignedAgentId: "u-a",
    assignedAgent: { id: "u-a", name: "مشاور الف" },
    deletedAt: null,
  };
}

function transferCustomer(body: Record<string, unknown>) {
  return PATCH(
    new NextRequest("http://localhost/api/customers/c1/transfer", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "c1" }) }
  );
}

describe("PATCH /api/customers/[id]/transfer — نگهبان پروفایل تکراری مقصد", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession(OWNER);
    prismaMock.customer.findUnique.mockResolvedValue(existingCustomer());
    prismaMock.customer.findFirst.mockResolvedValue(null);
    prismaMock.user.findUnique.mockResolvedValue({ id: "u-b", name: "مشاور ب", active: true });
    prismaMock.customer.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...existingCustomer(),
      ...data,
      assignedAgent: { id: "u-b", name: "مشاور ب" },
    }));
    prismaMock.customerTransfer.create.mockResolvedValue({});
    prismaMock.activity.create.mockResolvedValue({});
    prismaMock.notification.create.mockResolvedValue({});
  });

  it("انتقال به مشاوری که همین شماره را دارد 409 می‌دهد", async () => {
    prismaMock.customer.findFirst.mockResolvedValue({
      id: "c2",
      phone: "09170000001",
      type: "BUYER",
      assignedAgentId: "u-b",
    });
    const res = await transferCustomer({ toAgentId: "u-b" });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("مشاور مقصد همین مشتری را دارد");
    expect(prismaMock.customer.update).not.toHaveBeenCalled();
    expect(prismaMock.customer.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ phone: "09170000001", assignedAgentId: "u-b" }),
      })
    );
  });

  it("انتقال وقتی مقصد شماره را ندارد موفق است", async () => {
    const res = await transferCustomer({ toAgentId: "u-b" });
    expect(res.status).toBe(200);
    expect(prismaMock.customer.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ assignedAgentId: "u-b" }) })
    );
  });

  it("انتقال مالک به مشاوری که همان شماره را به‌عنوان مالک دارد 409 می‌دهد", async () => {
    prismaMock.customer.findUnique.mockResolvedValue(existingCustomer("OWNER"));
    prismaMock.customer.findFirst.mockResolvedValue({
      id: "o2",
      phone: "09170000001",
      type: "OWNER",
      assignedAgentId: "u-b",
    });
    const res = await transferCustomer({ toAgentId: "u-b" });
    expect(res.status).toBe(409);
    expect(prismaMock.customer.update).not.toHaveBeenCalled();
  });

  it("M1: خودِ رکورد مالک با خودش تداخل نمی‌خورد — findFirst فقط خودِ رکورد را برگرداند، انتقال موفق است", async () => {
    prismaMock.customer.findUnique.mockResolvedValue(existingCustomer("OWNER"));
    // شبیه‌سازی DB با رفع M1: رکوردی که id آن با id: { not: id } استثنا شده
    // برنمی‌گردد؛ اگر استثنا برداشته شود، همین mock رکورد را برمی‌گرداند و
    // انتقال 409 می‌خورد — یعنی تست، بازگشت باگ را می‌گیرد.
    prismaMock.customer.findFirst.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => {
      const notId = (where.id as { not?: string } | undefined)?.not;
      if (notId === "c1") return null;
      return { id: "c1", phone: "09170000001", type: "OWNER", assignedAgentId: "u-a" };
    });
    const res = await transferCustomer({ toAgentId: "u-b" });
    expect(res.status).toBe(200);
    expect(prismaMock.customer.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ phone: "09170000001", id: { not: "c1" } }),
      })
    );
    expect(prismaMock.customer.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ assignedAgentId: "u-b" }) })
    );
  });
});
