// ثبت کارت جلسه — دو پیامک: به مدیر اصلی (محمد ادیم، با شماره‌اش پیدا
// می‌شود) و مدیر قرارداد انتخاب‌شده (بعد از ذخیرهٔ کارت، و هرگز مانع
// ثبت کارت نمی‌شود: خطای هر پیامک فقط در لاگ سرور می‌ماند؛ اگر مدیر
// قرارداد همان مدیر اصلی باشد فقط یک پیامک می‌رود).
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

const smsMock = vi.hoisted(() => ({ sendSessionCardSms: vi.fn() }));
vi.mock("@/lib/sms", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  sendSessionCardSms: smsMock.sendSessionCardSms,
}));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));

const prismaMock = vi.hoisted(() => ({
  customer: { findUnique: vi.fn() },
  property: { findUnique: vi.fn() },
  user: { findMany: vi.fn(), findUnique: vi.fn() },
  sessionCard: { create: vi.fn(), count: vi.fn() },
  activity: { create: vi.fn() },
  notification: { createMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const OWNER = { id: "u-owner", name: "مدیر ساج", role: "OWNER" };
const MANAGER = { id: "u-mgr", name: "مدیر قرارداد", active: true, isContractManager: true, phone: "09170000001" };
const ADIM = { id: "u-adim", name: "محمد ادیم", active: true, isContractManager: true, phone: "09173700135" };
const SMS_TEXT = "مدیر ساج"; // نام سازندهٔ کارت؛ متن کامل در قالب خدماتی/متن پیامک ساخته می‌شود

function setSession() {
  authSession.current = {
    user: { ...OWNER, active: true, tokenVersion: 1, permissions: {} },
    payload: { userId: OWNER.id, role: OWNER.role, tokenVersion: 1 },
  };
}

function postReq(body: unknown) {
  return new NextRequest("http://localhost/api/session-cards", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/session-cards — two SMS: main manager + contract manager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession();
    // SEC-05: شمارهٔ مدیر اصلی از env خوانده می‌شود؛ در تست همان شمارهٔ قبلی است.
    process.env.MAIN_MANAGER_PHONE = ADIM.phone;
    prismaMock.sessionCard.count.mockResolvedValue(0);
    smsMock.sendSessionCardSms.mockResolvedValue(undefined);
    prismaMock.customer.findUnique.mockResolvedValue({
      id: "c1", name: "مشتری یک", deletedAt: null, assignedAgentId: OWNER.id,
    });
    prismaMock.user.findUnique.mockImplementation(async ({ where }: { where?: { id?: string; phone?: string } }) => {
      if (where?.phone === ADIM.phone) return ADIM;
      if (where?.id === ADIM.id) return ADIM;
      if (where?.id === MANAGER.id) return MANAGER;
      return null;
    });
    prismaMock.user.findMany.mockResolvedValue([{ id: OWNER.id }]);
    prismaMock.sessionCard.create.mockResolvedValue({
      id: "sc1", customerId: "c1", advisorId: OWNER.id, contractManagerId: MANAGER.id,
      scheduledAt: new Date("2026-11-25T10:00:00Z"),
    });
    prismaMock.activity.create.mockResolvedValue({});
    prismaMock.notification.createMany.mockResolvedValue({});
  });

  it("sends two SMS with the exact text — to the main manager and the selected contract manager", async () => {
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", contractManagerId: MANAGER.id }));
    expect(res.status).toBe(201);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledTimes(2);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledWith(ADIM.phone, SMS_TEXT);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledWith(MANAGER.phone, SMS_TEXT);
  });

  it("sends only the main-manager SMS when no contract manager is selected", async () => {
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00" }));
    expect(res.status).toBe(201);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledTimes(1);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledWith(ADIM.phone, SMS_TEXT);
  });

  it("sends only to the main manager when the contract manager has no phone", async () => {
    prismaMock.user.findUnique.mockImplementation(async ({ where }: { where?: { id?: string; phone?: string } }) => {
      if (where?.phone === ADIM.phone) return ADIM;
      if (where?.id === MANAGER.id) return { ...MANAGER, phone: null };
      return null;
    });
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", contractManagerId: MANAGER.id }));
    expect(res.status).toBe(201);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledTimes(1);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledWith(ADIM.phone, SMS_TEXT);
  });

  it("sends only once when the contract manager is the main manager", async () => {
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", contractManagerId: ADIM.id }));
    expect(res.status).toBe(201);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledTimes(1);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledWith(ADIM.phone, SMS_TEXT);
  });

  it("sends only to the contract manager when the main manager is not found", async () => {
    prismaMock.user.findUnique.mockImplementation(async ({ where }: { where?: { id?: string; phone?: string } }) => {
      if (where?.id === MANAGER.id) return MANAGER;
      return null;
    });
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", contractManagerId: MANAGER.id }));
    expect(res.status).toBe(201);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledTimes(1);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledWith(MANAGER.phone, SMS_TEXT);
  });

  it("sends only to the contract manager when the main manager is inactive", async () => {
    prismaMock.user.findUnique.mockImplementation(async ({ where }: { where?: { id?: string; phone?: string } }) => {
      if (where?.phone === ADIM.phone) return { ...ADIM, active: false };
      if (where?.id === MANAGER.id) return MANAGER;
      return null;
    });
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", contractManagerId: MANAGER.id }));
    expect(res.status).toBe(201);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledTimes(1);
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledWith(MANAGER.phone, SMS_TEXT);
  });

  it("card is still created (201) and the other SMS still goes out when one SMS send fails", async () => {
    smsMock.sendSessionCardSms.mockRejectedValueOnce(new Error("sms.ir down"));
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", contractManagerId: MANAGER.id }));
    expect(res.status).toBe(201);
    expect(prismaMock.sessionCard.create).toHaveBeenCalled();
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledTimes(2);
  });

  it("stores the deposit method when the deposit is paid", async () => {
    const res = await POST(
      postReq({
        customerId: "c1",
        scheduledAt: "2026-11-25T10:00:00",
        depositPaid: true,
        depositMethod: "POS",
      }),
    );
    expect(res.status).toBe(201);
    expect(prismaMock.sessionCard.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ depositPaid: true, depositMethod: "POS" }),
      }),
    );
  });

  it("stores null for the deposit method when the deposit is not paid", async () => {
    const res = await POST(
      postReq({
        customerId: "c1",
        scheduledAt: "2026-11-25T10:00:00",
        depositPaid: false,
        depositMethod: "CARD",
      }),
    );
    expect(res.status).toBe(201);
    expect(prismaMock.sessionCard.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ depositPaid: false, depositMethod: null }),
      }),
    );
  });

  it("rejects an invalid deposit method", async () => {
    const res = await POST(
      postReq({
        customerId: "c1",
        scheduledAt: "2026-11-25T10:00:00",
        depositPaid: true,
        depositMethod: "CASH",
      }),
    );
    expect(res.status).toBe(400);
    expect(prismaMock.sessionCard.create).not.toHaveBeenCalled();
  });

  it("rejects a preset session outcome on create (S-2)", async () => {
    const res = await POST(
      postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", outcome: "SUCCESSFUL" }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("بعد از برگزاری");
    expect(prismaMock.sessionCard.create).not.toHaveBeenCalled();
  });

  it("creates without an outcome — no outcome key is stored at creation (S-2)", async () => {
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00" }));
    expect(res.status).toBe(201);
    expect(prismaMock.sessionCard.create).toHaveBeenCalledTimes(1);
    const data = prismaMock.sessionCard.create.mock.calls[0][0].data as Record<string, unknown>;
    expect("outcome" in data).toBe(false);
  });

  it("rejects an invalid session outcome", async () => {
    const res = await POST(
      postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", outcome: "MAYBE" }),
    );
    expect(res.status).toBe(400);
    expect(prismaMock.sessionCard.create).not.toHaveBeenCalled();
  });

  it("allows 4 raw co-advisor ids when one is the creator — 3 real co-advisors (m-17)", async () => {
    prismaMock.user.findMany.mockImplementation(async ({ where }: { where?: { id?: { in?: string[] } } }) => {
      const ids = where?.id?.in ?? [];
      return ids.map((id: string) => ({ id }));
    });
    const res = await POST(
      postReq({
        customerId: "c1",
        scheduledAt: "2026-11-25T10:00:00",
        cooperatingAdvisorIds: [OWNER.id, "a", "b", "c"],
      }),
    );
    expect(res.status).toBe(201);
    expect(prismaMock.sessionCard.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          coAdvisors: { create: [{ userId: "a" }, { userId: "b" }, { userId: "c" }] },
        }),
      }),
    );
  });

  it("rejects 4 real co-advisors after dedup", async () => {
    const res = await POST(
      postReq({
        customerId: "c1",
        scheduledAt: "2026-11-25T10:00:00",
        cooperatingAdvisorIds: ["a", "b", "c", "d"],
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("حداکثر ۳");
    expect(prismaMock.sessionCard.create).not.toHaveBeenCalled();
  });

  it("rejects a contract manager equal to the creator", async () => {
    const res = await POST(
      postReq({
        customerId: "c1",
        scheduledAt: "2026-11-25T10:00:00",
        contractManagerId: OWNER.id,
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("سازنده");
    expect(prismaMock.sessionCard.create).not.toHaveBeenCalled();
  });

  it("rejects a contract manager equal to a co-advisor", async () => {
    prismaMock.user.findMany.mockImplementation(async ({ where }: { where?: { id?: { in?: string[] } } }) => {
      const ids = where?.id?.in ?? [];
      return ids.map((id: string) => ({ id }));
    });
    const res = await POST(
      postReq({
        customerId: "c1",
        scheduledAt: "2026-11-25T10:00:00",
        cooperatingAdvisorIds: ["a", "b"],
        contractManagerId: "b",
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("همکار");
    expect(prismaMock.sessionCard.create).not.toHaveBeenCalled();
  });

  it("401 without a session", async () => {
    authSession.current = null;
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00" }));
    expect(res.status).toBe(401);
    expect(smsMock.sendSessionCardSms).not.toHaveBeenCalled();
  });
});

describe("POST /api/session-cards — daily cap (SEC-02)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession();
    process.env.MAIN_MANAGER_PHONE = ADIM.phone;
    smsMock.sendSessionCardSms.mockResolvedValue(undefined);
    prismaMock.customer.findUnique.mockResolvedValue({
      id: "c1", name: "مشتری یک", deletedAt: null, assignedAgentId: OWNER.id,
    });
    prismaMock.user.findUnique.mockImplementation(async ({ where }: { where?: { id?: string; phone?: string } }) => {
      if (where?.phone === ADIM.phone) return ADIM;
      if (where?.id === ADIM.id) return ADIM;
      if (where?.id === MANAGER.id) return MANAGER;
      return null;
    });
    prismaMock.user.findMany.mockResolvedValue([{ id: OWNER.id }]);
    prismaMock.sessionCard.create.mockResolvedValue({
      id: "sc1", customerId: "c1", advisorId: OWNER.id, contractManagerId: MANAGER.id,
      scheduledAt: new Date("2026-11-25T10:00:00Z"),
    });
    prismaMock.activity.create.mockResolvedValue({});
    prismaMock.notification.createMany.mockResolvedValue({});
  });

  it("21st card in a Tehran day returns 429 and creates nothing", async () => {
    prismaMock.sessionCard.count.mockResolvedValue(20);
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00", contractManagerId: MANAGER.id }));
    expect(res.status).toBe(429);
    expect((await res.json()).error).toContain("۲۰ کارت");
    expect(prismaMock.sessionCard.create).not.toHaveBeenCalled();
    expect(prismaMock.customer.findUnique).not.toHaveBeenCalled();
  });

  it("20th card in a day is still allowed", async () => {
    prismaMock.sessionCard.count.mockResolvedValue(19);
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00" }));
    expect(res.status).toBe(201);
    expect(prismaMock.sessionCard.create).toHaveBeenCalledTimes(1);
  });

  it("counts only today's cards by this creator", async () => {
    prismaMock.sessionCard.count.mockResolvedValue(0);
    await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00" }));
    expect(prismaMock.sessionCard.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          advisorId: OWNER.id,
          createdAt: { gte: expect.any(Date) },
        }),
      })
    );
  });
});

describe("POST /api/session-cards — main manager phone from env (SEC-05)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession();
    process.env.MAIN_MANAGER_PHONE = ADIM.phone;
    prismaMock.sessionCard.count.mockResolvedValue(0);
    smsMock.sendSessionCardSms.mockResolvedValue(undefined);
    prismaMock.customer.findUnique.mockResolvedValue({
      id: "c1", name: "مشتری یک", deletedAt: null, assignedAgentId: OWNER.id,
    });
    prismaMock.user.findUnique.mockImplementation(async ({ where }: { where?: { id?: string; phone?: string } }) => {
      if (where?.phone === ADIM.phone) return ADIM;
      return null;
    });
    prismaMock.user.findMany.mockResolvedValue([{ id: OWNER.id }]);
    prismaMock.sessionCard.create.mockResolvedValue({
      id: "sc1", customerId: "c1", advisorId: OWNER.id,
      scheduledAt: new Date("2026-11-25T10:00:00Z"),
    });
    prismaMock.activity.create.mockResolvedValue({});
    prismaMock.notification.createMany.mockResolvedValue({});
  });

  it("looks the main manager up by the phone from MAIN_MANAGER_PHONE", async () => {
    const res = await POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00" }));
    expect(res.status).toBe(201);
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { phone: ADIM.phone } })
    );
    expect(smsMock.sendSessionCardSms).toHaveBeenCalledWith(ADIM.phone, SMS_TEXT);
  });

  it("fails loudly when MAIN_MANAGER_PHONE is unset — no silent SMS skip", async () => {
    delete process.env.MAIN_MANAGER_PHONE;
    try {
      await expect(
        POST(postReq({ customerId: "c1", scheduledAt: "2026-11-25T10:00:00" }))
      ).rejects.toThrow("MAIN_MANAGER_PHONE");
    } finally {
      process.env.MAIN_MANAGER_PHONE = ADIM.phone;
    }
    expect(prismaMock.sessionCard.create).not.toHaveBeenCalled();
  });
});
