// یادآوری تمدید اجاره نباید قرارداد بایگانی‌شده یا حذف نرم‌شده را ببیند.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const prismaMock = vi.hoisted(() => ({
  notification: { findMany: vi.fn(async () => []), createMany: vi.fn(async () => ({})) },
  customer: { findMany: vi.fn(async () => []) },
  viewing: { findMany: vi.fn(async () => []) },
  contract: { findMany: vi.fn<(arg: unknown) => Promise<never[]>>(async () => []), update: vi.fn(async () => ({})) },
  user: { findMany: vi.fn(async () => []) },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/cronAuth", () => ({ isValidCronSecret: () => true }));

import { GET } from "./route";

describe("یادآوری تمدید اجاره و بایگانی قرارداد", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "test-secret";
  });

  it("قرارداد بایگانی‌شده و حذف‌شده از یادآوری تمدید کنار گذاشته می‌شوند", async () => {
    const res = await GET(new NextRequest("http://localhost/api/cron/reminders", {
      headers: { "x-cron-secret": "test-secret" },
    }));
    expect(res.status).toBe(200);
    const arg = prismaMock.contract.findMany.mock.calls[0][0] as { where: Record<string, unknown> };
    expect(arg.where).toMatchObject({ kind: "RENT", archivedAt: null, deletedAt: null });
  });
});
