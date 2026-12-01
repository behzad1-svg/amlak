// پروفایل مشتری به‌ازای هر مشاور جداست (تصمیم بهزاد ۹ آذر ۱۴۰۵):
// مشاور دوم با همان شماره پروفایل خودش را می‌سازد؛ همان مشاور دوباره
// همان شماره را بزند 409 می‌گیرد؛ مالک سراسری می‌ماند.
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

const prismaMock = vi.hoisted(() => ({
  customer: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  user: { findUnique: vi.fn(), findMany: vi.fn() },
  activity: { create: vi.fn() },
  notification: { create: vi.fn() },
  followUp: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));
vi.mock("@/lib/matching", () => ({
  deleteMatchNotificationsForSource: vi.fn(),
  runMatchingForCustomer: vi.fn(),
}));

const OWNER = { id: "u-owner", name: "مدیر ساج", role: "OWNER" };
const AGENT_A = { id: "u-a", name: "مشاور الف", role: "AGENT" };

function setSession(user: { id: string; name: string; role: string } | null) {
  authSession.current = user
    ? {
        user: { ...user, active: true, tokenVersion: 1, permissions: {} },
        payload: { userId: user.id, role: user.role, tokenVersion: 1 },
      }
    : null;
}

function createCustomer(body: Record<string, unknown>) {
  return POST(
    new NextRequest("http://localhost/api/customers", {
      method: "POST",
      body: JSON.stringify(body),
    })
  );
}

const BASE_BODY = { name: "مشتری تست", phone: "09170000001", type: "BUYER" };

describe("POST /api/customers — پروفایل جداگانه به‌ازای هر مشاور", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession(AGENT_A);
    prismaMock.customer.findFirst.mockResolvedValue(null);
    prismaMock.customer.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "c-new",
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    prismaMock.customer.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "c-old",
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    prismaMock.user.findUnique.mockResolvedValue({ id: "u-b", name: "مشاور ب", active: true });
    prismaMock.activity.create.mockResolvedValue({});
  });

  it("همان مشاور برای شماره‌ای که خودش قبلاً ثبت کرده 409 می‌گیرد", async () => {
    prismaMock.customer.findFirst.mockResolvedValue({
      id: "c1",
      phone: "09170000001",
      type: "BUYER",
      assignedAgentId: "u-a",
    });
    const res = await createCustomer(BASE_BODY);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.existingId).toBe("c1");
    expect(prismaMock.customer.create).not.toHaveBeenCalled();
  });

  it("مشاور دوم با همان شماره پروفایل جداگانه می‌سازد", async () => {
    setSession(OWNER);
    const res = await createCustomer({ ...BASE_BODY, assignedAgentId: "u-b" });
    expect(res.status).toBe(201);
    expect(prismaMock.customer.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ phone: "09170000001", assignedAgentId: "u-b" }) })
    );
  });

  it("مالک دوم با همان شماره سراسری 409 می‌گیرد", async () => {
    prismaMock.customer.findFirst.mockResolvedValue({
      id: "o1",
      phone: "09170000001",
      type: "OWNER",
      assignedAgentId: "u-a",
    });
    const res = await createCustomer({ ...BASE_BODY, type: "OWNER" });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toContain("مالک با این شماره");
    expect(prismaMock.customer.create).not.toHaveBeenCalled();
  });

  it("شماره‌ای که فقط مالک است، برای مشاور به‌عنوان مشتری ساخته می‌شود", async () => {
    const res = await createCustomer(BASE_BODY);
    expect(res.status).toBe(201);
    expect(prismaMock.customer.create).toHaveBeenCalled();
  });

  it("شکست ساخت پیگیریِ درخواستی، مشتری را می‌سازد ولی هشدار برمی‌گرداند (M5)", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    prismaMock.followUp.create.mockRejectedValueOnce(new Error("db down"));
    const res = await createCustomer({ ...BASE_BODY, nextFollowUpAt: "2026-12-05T10:00:00" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe("c-new");
    expect(body.warnings).toEqual(["followUpFailed"]);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("[customers] followUp creation failed"),
      "c-new",
      expect.anything(),
    );
    errorSpy.mockRestore();
  });

  it("ساخت موفق پیگیری هشدار نمی‌دهد", async () => {
    prismaMock.followUp.create.mockResolvedValueOnce({ id: "f1" });
    const res = await createCustomer({ ...BASE_BODY, nextFollowUpAt: "2026-12-05T10:00:00" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.warnings).toBeUndefined();
  });

  it("بدون تاریخ پیگیری، اصلا پیگیری ساخته نمی‌شود", async () => {
    const res = await createCustomer(BASE_BODY);
    expect(res.status).toBe(201);
    expect(prismaMock.followUp.create).not.toHaveBeenCalled();
  });
});
