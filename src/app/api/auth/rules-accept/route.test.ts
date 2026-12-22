import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const authSession = vi.hoisted(() => ({ current: null as { user: { id: string } } | null }));
vi.mock("@/lib/auth", () => ({
  getSessionFromCookies: async () => authSession.current,
}));

const prismaMock = vi.hoisted(() => ({ user: { updateMany: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

describe("POST /api/auth/rules-accept", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authSession.current = { user: { id: "u-1" } };
  });

  it("بدون ورود، تأیید ثبت نمی‌شود", async () => {
    authSession.current = null;
    const res = await POST();
    expect(res.status).toBe(401);
    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
  });

  it("تأیید اول سمت سرور روی همان کاربر ثبت می‌شود", async () => {
    prismaMock.user.updateMany.mockResolvedValue({ count: 1 });
    const res = await POST();
    expect(res.status).toBe(200);
    const arg = prismaMock.user.updateMany.mock.calls[0][0];
    expect(arg.where).toEqual({ id: "u-1", rulesAcceptedAt: null });
    expect(arg.data.rulesAcceptedAt).toBeInstanceOf(Date);
    await expect(res.json()).resolves.toEqual({ ok: true, alreadyAccepted: false });
  });

  it("تأیید دوباره زمان اول را عوض نمی‌کند", async () => {
    prismaMock.user.updateMany.mockResolvedValue({ count: 0 });
    const res = await POST();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, alreadyAccepted: true });
  });
});
