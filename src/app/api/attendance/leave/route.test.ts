// ثبت مرخصی — اعلان HIGH برای مدیرهای فعال (جز ثبت‌کننده) + پیامک
// برای مدیر اصلی (ادیم)؛ خطای اعلان/پیامک هرگز مانع ثبت مرخصی نمی‌شود
// و اگر خودِ مدیر اصلی مرخصی بگیرد پیامکی برای خودش نمی‌رود.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "./route";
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

const smsMock = vi.hoisted(() => ({ sendLeaveSms: vi.fn() }));
vi.mock("@/lib/sms", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  sendLeaveSms: smsMock.sendLeaveSms,
}));

vi.mock("@/lib/settings", () => ({
  getAttendanceSettings: async () => ({
    officeLat: 0,
    officeLng: 0,
    radiusM: 100,
    officeIp: null,
    morningStart: "09:00",
    morningEnd: "13:00",
    eveningStart: "16:00",
    eveningEnd: "20:00",
    fridayOff: true,
  }),
}));

const prismaMock = vi.hoisted(() => ({
  leave: { create: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  attendance: { findFirst: vi.fn(), findMany: vi.fn() },
  user: { findMany: vi.fn(), findUnique: vi.fn() },
  notification: { createMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const ADVISOR = { id: "u-adv", name: "مشاور یک", role: "AGENT" };
const ADIM = { id: "u-adim", name: "محمد ادیم", active: true, phone: "09170000009" };

function setSession(user: { id: string; name: string; role: string }) {
  authSession.current = {
    user: { ...user, active: true, tokenVersion: 1, permissions: {} },
    payload: { userId: user.id, role: user.role, tokenVersion: 1 },
  } as MockSession;
}

function postReq(body: unknown) {
  return new NextRequest("http://localhost/api/attendance/leave", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/attendance/leave — manager notification + main-manager SMS", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession(ADVISOR);
    process.env.MAIN_MANAGER_PHONE = ADIM.phone;
    prismaMock.leave.findMany.mockResolvedValue([]);
    prismaMock.attendance.findFirst.mockResolvedValue(null);
    prismaMock.attendance.findMany.mockResolvedValue([]);
    prismaMock.leave.create.mockResolvedValue({ id: "leave-1" });
    prismaMock.user.findMany.mockResolvedValue([{ id: "u-adim" }, { id: "u-owner2" }]);
    prismaMock.user.findUnique.mockResolvedValue(ADIM);
    prismaMock.notification.createMany.mockResolvedValue({ count: 2 });
    smsMock.sendLeaveSms.mockResolvedValue(undefined);
  });

  it("notifies all active owners except requester and texts the main manager", async () => {
    const res = await POST(postReq({ dateIso: "2027-06-01", scope: "MORNING", reason: "کار شخصی" }));
    expect(res.status).toBe(201);
    expect(prismaMock.user.findMany).toHaveBeenCalledWith({
      where: { role: "OWNER", active: true, id: { not: ADVISOR.id } },
      select: { id: true },
    });
    const data = prismaMock.notification.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({
      userId: "u-adim",
      type: "LEAVE",
      priority: "HIGH",
      relatedType: "Leave",
      relatedId: "leave-1",
    });
    expect(data[0].message).toContain("مرخصی تازه: مشاور یک");
    expect(data[0].message).toContain("صبح");
    expect(data[0].message).toContain("دلیل: کار شخصی");
    expect(smsMock.sendLeaveSms).toHaveBeenCalledTimes(1);
    expect(smsMock.sendLeaveSms.mock.calls[0][0]).toBe(ADIM.phone);
    expect(smsMock.sendLeaveSms.mock.calls[0][1]).toBe("مشاور یک");
    expect(smsMock.sendLeaveSms.mock.calls[0][3]).toBe("صبح");
  });

  it("still creates the leave when notification and SMS fail", async () => {
    prismaMock.notification.createMany.mockRejectedValue(new Error("db down"));
    smsMock.sendLeaveSms.mockRejectedValue(new Error("sms down"));
    const res = await POST(postReq({ dateIso: "2027-06-01", scope: "FULL_DAY" }));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ id: "leave-1", createdCount: 1 });
  });

  it("does not text the main manager when he registers his own leave", async () => {
    setSession({ id: ADIM.id, name: ADIM.name, role: "OWNER" });
    prismaMock.user.findMany.mockResolvedValue([{ id: "u-owner2" }]);
    const res = await POST(postReq({ dateIso: "2027-06-01", scope: "EVENING" }));
    expect(res.status).toBe(201);
    expect(smsMock.sendLeaveSms).not.toHaveBeenCalled();
    expect(prismaMock.notification.createMany.mock.calls[0][0].data).toHaveLength(1);
  });
});

describe("GET /api/attendance/leave — submission time", () => {
  it("returns createdAt so the UI can show when the leave was submitted", async () => {
    vi.clearAllMocks();
    setSession(ADVISOR);
    const createdAt = new Date("2026-12-25T18:05:00.000Z"); // ۲۱:۳۵ تهران
    prismaMock.leave.findMany.mockResolvedValue([
      {
        id: "leave-1",
        userId: ADVISOR.id,
        user: { name: ADVISOR.name },
        date: new Date("2026-12-27T00:00:00.000Z"),
        scope: "FULL_DAY",
        reason: null,
        createdAt,
      },
    ]);
    prismaMock.leave.count.mockResolvedValue(1);
    const res = await GET(new NextRequest("http://localhost/api/attendance/leave"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.leaves[0].createdAt).toBe(createdAt.toISOString());
  });
});

describe("POST /api/attendance/leave — date range (از تا تا)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession(ADVISOR);
    process.env.MAIN_MANAGER_PHONE = ADIM.phone;
    prismaMock.leave.findMany.mockResolvedValue([]);
    prismaMock.attendance.findMany.mockResolvedValue([]);
    let n = 0;
    prismaMock.leave.create.mockImplementation(async () => ({ id: `leave-${++n}` }));
    prismaMock.user.findMany.mockResolvedValue([{ id: "u-adim" }]);
    prismaMock.user.findUnique.mockResolvedValue(ADIM);
    prismaMock.notification.createMany.mockResolvedValue({ count: 1 });
    smsMock.sendLeaveSms.mockResolvedValue(undefined);
  });

  it("creates every working day in the range, skips Friday, notifies once", async () => {
    // پنجشنبه ۲۰۲۷-۰۶-۰۳ تا یکشنبه ۲۰۲۷-۰۶-۰۶ — جمعه رد می‌شود
    const res = await POST(postReq({ dateIso: "2027-06-03", toDateIso: "2027-06-06", scope: "FULL_DAY" }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.createdCount).toBe(3);
    expect(body.skipped).toHaveLength(1);
    expect(body.skipped[0].reason).toContain("غیرکاری");
    expect(prismaMock.leave.create).toHaveBeenCalledTimes(3);
    expect(prismaMock.notification.createMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.notification.createMany.mock.calls[0][0].data[0].message).toContain("۳ روز");
    expect(smsMock.sendLeaveSms).toHaveBeenCalledTimes(1);
    expect(smsMock.sendLeaveSms.mock.calls[0][2]).toContain("تا");
  });

  it("partial conflict: healthy days are created, conflicted days reported", async () => {
    prismaMock.leave.findMany.mockResolvedValue([
      { date: new Date("2027-06-05T00:00:00.000Z"), scope: "FULL_DAY" },
    ]);
    prismaMock.attendance.findMany.mockResolvedValue([
      { date: new Date("2027-06-06T00:00:00.000Z"), session: "MORNING" },
    ]);
    const res = await POST(postReq({ dateIso: "2027-06-03", toDateIso: "2027-06-06", scope: "FULL_DAY" }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.createdCount).toBe(1);
    expect(body.skipped).toHaveLength(3); // جمعه + تداخل مرخصی + ورود ثبت‌شده
    expect(body.skipped.map((x: { reason: string }) => x.reason).join(" ")).toContain("قبلا مرخصی");
    expect(body.skipped.map((x: { reason: string }) => x.reason).join(" ")).toContain("ورود");
  });

  it("deadline applies to the first day: a past start rejects the whole range", async () => {
    const res = await POST(postReq({ dateIso: "2020-01-01", toDateIso: "2020-01-03", scope: "FULL_DAY" }));
    expect(res.status).toBe(400);
    expect(prismaMock.leave.create).not.toHaveBeenCalled();
  });

  it("range longer than 60 days is rejected with a Persian message", async () => {
    const res = await POST(postReq({ dateIso: "2027-06-01", toDateIso: "2027-09-01", scope: "FULL_DAY" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("۶۰");
    expect(prismaMock.leave.create).not.toHaveBeenCalled();
  });

  it("single day still works when from = to", async () => {
    const res = await POST(postReq({ dateIso: "2027-06-01", toDateIso: "2027-06-01", scope: "MORNING" }));
    expect(res.status).toBe(201);
    expect((await res.json()).createdCount).toBe(1);
  });
});
