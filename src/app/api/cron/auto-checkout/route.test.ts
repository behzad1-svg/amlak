// خروج خودکار — فقط با CRON_SECRET؛ رکوردهای بازِ سررسیدشده با ساعت
// پایان شیفت بسته می‌شوند و checkOutBySystem می‌خورند.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

vi.mock("@/lib/settings", () => ({
  getAttendanceSettings: async () => ({
    officeLat: 28.962342,
    officeLng: 50.83878,
    radiusM: 100,
    morningStart: "09:00",
    morningEnd: "13:00",
    eveningStart: "17:00",
    eveningEnd: "21:00",
    fridayOff: true,
  }),
}));

const prismaMock = vi.hoisted(() => ({
  attendance: { findMany: vi.fn(), update: vi.fn() },
  user: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const OLD_ENV = process.env.CRON_SECRET;

function getReq(secret: string | null) {
  const headers: Record<string, string> = {};
  if (secret !== null) headers["x-cron-secret"] = secret;
  return new NextRequest("http://localhost/api/cron/auto-checkout", { headers });
}

describe("GET /api/cron/auto-checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    process.env.CRON_SECRET = "test-cron-secret";
    prismaMock.user.findMany.mockResolvedValue([{ id: "u-a", name: "دانیال عباسی" }]);
    prismaMock.attendance.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "a1",
      ...data,
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    if (OLD_ENV === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = OLD_ENV;
  });

  it("503 when CRON_SECRET is not configured", async () => {
    delete process.env.CRON_SECRET;
    vi.setSystemTime(new Date("2026-11-23T10:31:00Z"));
    prismaMock.attendance.findMany.mockResolvedValue([]);
    const res = await GET(getReq("test-cron-secret"));
    expect(res.status).toBe(503);
    expect(prismaMock.attendance.findMany).not.toHaveBeenCalled();
  });

  it("401 without the secret header", async () => {
    vi.setSystemTime(new Date("2026-11-23T10:31:00Z"));
    prismaMock.attendance.findMany.mockResolvedValue([]);
    const res = await GET(getReq(null));
    expect(res.status).toBe(401);
    expect(prismaMock.attendance.findMany).not.toHaveBeenCalled();
  });

  it("401 with a wrong secret", async () => {
    vi.setSystemTime(new Date("2026-11-23T10:31:00Z"));
    prismaMock.attendance.findMany.mockResolvedValue([]);
    const res = await GET(getReq("wrong-secret"));
    expect(res.status).toBe(401);
    expect(prismaMock.attendance.findMany).not.toHaveBeenCalled();
  });

  it("closes a past-deadline morning record at session end 13:00 Tehran", async () => {
    prismaMock.attendance.findMany.mockResolvedValue([
      {
        id: "a1",
        userId: "u-a",
        date: new Date("2026-11-23T00:00:00.000Z"),
        session: "MORNING",
        checkInAt: new Date("2026-11-23T05:30:00Z"),
        checkOutAt: null,
      },
    ]);
    vi.setSystemTime(new Date("2026-11-23T10:31:00Z")); // 14:01 تهران
    const res = await GET(getReq("test-cron-secret"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.closed).toBe(1);
    expect(body.skipped).toBe(0);
    expect(prismaMock.attendance.update).toHaveBeenCalledWith({
      where: { id: "a1" },
      data: { checkOutAt: new Date("2026-11-23T09:30:00.000Z"), checkOutBySystem: true },
    });
  });

  it("skips a morning record whose deadline has not passed yet", async () => {
    prismaMock.attendance.findMany.mockResolvedValue([
      {
        id: "a1",
        userId: "u-a",
        date: new Date("2026-11-23T00:00:00.000Z"),
        session: "MORNING",
        checkInAt: new Date("2026-11-23T05:30:00Z"),
        checkOutAt: null,
      },
    ]);
    vi.setSystemTime(new Date("2026-11-23T10:00:00Z")); // 13:30 تهران — هنوز مهلت هست
    const res = await GET(getReq("test-cron-secret"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.closed).toBe(0);
    expect(body.skipped).toBe(1);
    expect(prismaMock.attendance.update).not.toHaveBeenCalled();
  });

  it("closes yesterday's open record (catch-up for a missed cron run)", async () => {
    prismaMock.attendance.findMany.mockResolvedValue([
      {
        id: "a-old",
        userId: "u-a",
        date: new Date("2026-11-22T00:00:00.000Z"),
        session: "MORNING",
        checkInAt: new Date("2026-11-22T05:30:00Z"),
        checkOutAt: null,
      },
    ]);
    vi.setSystemTime(new Date("2026-11-23T05:30:00Z")); // 09:00 تهرانِ روز بعد
    const res = await GET(getReq("test-cron-secret"));
    expect(res.status).toBe(200);
    expect((await res.json()).closed).toBe(1);
    expect(prismaMock.attendance.update).toHaveBeenCalledWith({
      where: { id: "a-old" },
      data: { checkOutAt: new Date("2026-11-22T09:30:00.000Z"), checkOutBySystem: true },
    });
  });

  it("closes an evening record at session end 21:00 Tehran", async () => {
    prismaMock.attendance.findMany.mockResolvedValue([
      {
        id: "a2",
        userId: "u-a",
        date: new Date("2026-11-23T00:00:00.000Z"),
        session: "EVENING",
        checkInAt: new Date("2026-11-23T13:30:00Z"),
        checkOutAt: null,
      },
    ]);
    vi.setSystemTime(new Date("2026-11-23T18:31:00Z")); // 22:01 تهران
    const res = await GET(getReq("test-cron-secret"));
    expect(res.status).toBe(200);
    expect((await res.json()).closed).toBe(1);
    expect(prismaMock.attendance.update).toHaveBeenCalledWith({
      where: { id: "a2" },
      data: { checkOutAt: new Date("2026-11-23T17:30:00.000Z"), checkOutBySystem: true },
    });
  });

  it("returns closed 0 when nothing is open", async () => {
    prismaMock.attendance.findMany.mockResolvedValue([]);
    vi.setSystemTime(new Date("2026-11-23T10:31:00Z"));
    const res = await GET(getReq("test-cron-secret"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.closed).toBe(0);
    expect(body.skipped).toBe(0);
    expect(prismaMock.attendance.update).not.toHaveBeenCalled();
  });
});
