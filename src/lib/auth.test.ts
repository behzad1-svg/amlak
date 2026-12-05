// SEC-01: بی‌فعالیتی سمت سرور — validateSession نشستِ بیش از ۲۰ دقیقه
// بی‌فعالیت را رد می‌کند و lastActivityAt را با throttle پنج‌دقیقه‌ای ثبت می‌کند.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { signToken } from "./jwt";
import { validateSession } from "./auth";
import { IDLE_TIMEOUT_MS } from "./idleTimeout";

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), update: vi.fn() },
}));
vi.mock("./prisma", () => ({ prisma: prismaMock }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}));

const TEST_SECRET = "test-secret-for-auth-tests-0123456789abcdef";
process.env.JWT_SECRET = TEST_SECRET;

function userRow(over: Record<string, unknown> = {}) {
  return {
    id: "u1",
    name: "مشاور تست",
    role: "AGENT",
    active: true,
    tokenVersion: 1,
    permissions: {},
    lastActivityAt: null as Date | null,
    ...over,
  };
}

async function validToken() {
  return signToken({ userId: "u1", role: "AGENT", tokenVersion: 1 });
}

describe("validateSession — server-side idle expiry (SEC-01)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.update.mockResolvedValue({});
  });

  it("accepts a fresh login (no lastActivityAt) and records the activity", async () => {
    prismaMock.user.findUnique.mockResolvedValue(userRow({ lastActivityAt: null }));
    const session = await validateSession(await validToken());
    expect(session?.user.id).toBe("u1");
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u1" },
        data: expect.objectContaining({ lastActivityAt: expect.any(Date) }),
      })
    );
  });

  it("accepts activity 2 minutes ago and does not write (throttled)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      userRow({ lastActivityAt: new Date(Date.now() - 2 * 60 * 1000) })
    );
    const session = await validateSession(await validToken());
    expect(session?.user.id).toBe("u1");
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("accepts activity 10 minutes ago and records it (throttle passed)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      userRow({ lastActivityAt: new Date(Date.now() - 10 * 60 * 1000) })
    );
    const session = await validateSession(await validToken());
    expect(session?.user.id).toBe("u1");
    expect(prismaMock.user.update).toHaveBeenCalledTimes(1);
  });

  it("accepts activity 19 minutes ago — inside the 20-minute window", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      userRow({ lastActivityAt: new Date(Date.now() - 19 * 60 * 1000) })
    );
    const session = await validateSession(await validToken());
    expect(session?.user.id).toBe("u1");
  });

  it("rejects activity 21 minutes ago — past the 20-minute window", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      userRow({ lastActivityAt: new Date(Date.now() - 21 * 60 * 1000) })
    );
    const session = await validateSession(await validToken());
    expect(session).toBeNull();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("rejects exactly at 20 minutes of inactivity, matching the client timeout", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      userRow({ lastActivityAt: new Date(Date.now() - IDLE_TIMEOUT_MS) })
    );
    const session = await validateSession(await validToken());
    expect(session).toBeNull();
  });

  it("a failed activity write does not reject the session", async () => {
    prismaMock.user.findUnique.mockResolvedValue(userRow({ lastActivityAt: null }));
    prismaMock.user.update.mockRejectedValue(new Error("db down"));
    const session = await validateSession(await validToken());
    expect(session?.user.id).toBe("u1");
  });

  it("still rejects inactive users and tokenVersion mismatches", async () => {
    prismaMock.user.findUnique.mockResolvedValue(userRow({ active: false }));
    expect(await validateSession(await validToken())).toBeNull();
    prismaMock.user.findUnique.mockResolvedValue(userRow({ tokenVersion: 99 }));
    expect(await validateSession(await validToken())).toBeNull();
  });
});
