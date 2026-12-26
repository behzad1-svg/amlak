// ممیزی امنیتی ۵ دی ۱۴۰۵ — رگرسیون یافته‌های ۱ تا ۷.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("security audit 2026-12-26", () => {
  it("customer routes never return ownedProperties unfiltered", () => {
    for (const p of [
      "src/app/api/customers/[id]/route.ts",
      "src/app/api/customers/[id]/transfer/route.ts",
      "src/app/api/customers/[id]/transfer/revert/route.ts",
    ]) {
      expect(read(p)).not.toContain("ownedProperties");
    }
  });

  it("deal conflict current is sanitized", () => {
    const src = read("src/app/api/deals/[id]/route.ts");
    expect(src).toContain("conflictCurrent");
    expect(src).not.toContain("current: serializeBigInt(existing)");
    expect(src).not.toContain("current: serializeBigInt(fresh)");
  });

  it("attendance settings hide office coords/IP from non-owner, learned IPs owner-only", () => {
    const settings = read("src/app/api/attendance/settings/route.ts");
    expect(settings).toContain('session.user.role !== "OWNER"');
    const learned = read("src/app/api/attendance/settings/learned-ips/route.ts");
    expect(learned).toContain('session.user.role !== "OWNER"');
  });

  it("handover writes are rate limited and body capped", () => {
    expect(read("src/app/api/handovers/route.ts")).toContain("handoverBodyTooLarge");
    expect(read("src/app/api/handovers/route.ts")).toContain('"handover-write"');
    expect(read("src/app/api/handovers/[id]/route.ts")).toContain("handoverBodyTooLarge");
  });

  it("service worker never caches /api/", () => {
    expect(read("public/sw.js")).toContain('url.pathname.startsWith("/api/")');
  });

  it("canceled deals cannot settle commission or shares", () => {
    expect(read("src/app/api/accounting/commissions/[id]/route.ts")).toContain('deal.status === "CANCELED"');
    expect(read("src/app/api/accounting/shares/[id]/route.ts")).toContain('share.deal.status === "CANCELED"');
  });

  it("change-password, leave-create and customer-create are rate limited", () => {
    expect(read("src/app/api/auth/change-password/route.ts")).toContain('"change-password"');
    expect(read("src/app/api/attendance/leave/route.ts")).toContain('"leave-create"');
    expect(read("src/app/api/customers/route.ts")).toContain('"customer-create"');
  });
});
