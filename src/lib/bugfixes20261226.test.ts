import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isForeignOrigin } from "./csrf";
import { resolveSplit } from "./shares";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

// رگرسیون باگ‌های گزارش دیباگ ۵ دی ۱۴۰۵ (پیکل) — همه تأیید و اصلاح شدند.
describe("bugfixes 2026-12-26", () => {
  it("DONE viewing sends endAt after startAt from both UIs", () => {
    for (const f of [
      "src/app/(dashboard)/properties/[id]/page.tsx",
      "src/app/(dashboard)/customers/[id]/page.tsx",
    ]) {
      const s = read(f);
      expect(s).not.toContain('body.endAt = visDate');
      expect(s).toContain("60 * 60 * 1000");
    }
  });

  it("handover create/update validate linked customer/property access", () => {
    expect(read("src/app/api/handovers/route.ts")).toContain("validateHandoverLinks(session.user");
    expect(read("src/app/api/handovers/[id]/route.ts")).toContain("validateHandoverLinks(session.user");
  });

  it("handover PATCH keeps advisor signature when omitted", () => {
    expect(read("src/app/api/handovers/[id]/route.ts")).toContain(
      "d.advisorSignature === undefined ? row!.advisorSignature"
    );
  });

  it("matching excludes RESTRICTED files of others", () => {
    const s = read("src/lib/matching.ts");
    expect(s).toContain('prop.visibility === "RESTRICTED"');
    expect(s).toContain("grantedPropertyIds");
    expect(s).toContain("grantedAgents");
  });

  it("csrf allows extra env origins but still rejects foreign", () => {
    const origins = ["https://crm.amlaksaj.ir", "http://localhost:3000"];
    expect(isForeignOrigin("http://localhost:3000", null, origins)).toBe(false);
    expect(isForeignOrigin("https://evil.example.com", null, origins)).toBe(true);
  });

  it("virtual agent shirini pct complements office shirini pct, not office pct", () => {
    const split = resolveSplit({
      commissionToman: BigInt(10_000_000),
      sellerShiriniToman: BigInt(90_000_000),
      buyerShiriniToman: BigInt(0),
      discountToman: null,
      commissionPaid: false,
      officePct: 50,
      officeShiriniPct: 10,
      agentId: "agent-1",
      agent: { id: "agent-1", name: "مشاور تست" },
      shares: [],
    } as never);
    // دفتر: کمیسیون ۵م + شیرینی ۹م؛ مشاور: کمیسیون ۵م + شیرینی ۸۱م = جمع ۱۰۰م
    expect(split.officeAmount).toBe(BigInt(14_000_000));
    expect(split.shares[0].shiriniPct).toBe(90);
    expect(split.shares[0].amount).toBe(BigInt(86_000_000));
    expect(split.officeAmount! + split.shares[0].amount).toBe(BigInt(100_000_000));
  });

  it("weekly leave merges morning+evening into full day", () => {
    expect(read("src/app/api/attendance/weekly/route.ts")).toContain('prev !== scope ? "FULL_DAY"');
  });

  it("transfer revert checks target clash like transfer", () => {
    expect(read("src/app/api/customers/[id]/transfer/revert/route.ts")).toContain("targetClash");
  });

  it("verified reset code survives the attempts cap", () => {
    expect(read("src/app/api/auth/forgot-password/reset/route.ts")).toContain(
      "!row.verifiedAt && row.attempts >= RESET_CODE_MAX_ATTEMPTS"
    );
  });

  it("cashbox reversal is serialized with an advisory lock", () => {
    expect(read("src/app/api/accounting/commissions/[id]/route.ts")).toContain("pg_advisory_xact_lock");
    expect(read("src/app/api/accounting/shares/[id]/route.ts")).toContain("pg_advisory_xact_lock");
  });

  it("dismiss is not allowed for team-visible files of others", () => {
    const s = read("src/app/api/matching/dismiss/route.ts");
    expect(s).not.toContain('visibility === "TEAM_VISIBLE") return true');
  });

  it("deleted property page text is not mojibake and price can be cleared", () => {
    const s = read("src/app/(dashboard)/properties/[id]/page.tsx");
    expect(s).toContain('loadError === "این فایل حذف شده است"');
    expect(s).toContain("body.salePriceToman = form.salePriceToman || null");
  });

  it("login normalizes +98 phone numbers", () => {
    expect(read("src/app/api/auth/login/route.ts")).toContain("+98|0098|98");
  });

  it("matching reruns on rent/beds changes", () => {
    expect(read("src/app/api/properties/[id]/route.ts")).toContain('"monthlyRentToman", "sizeSqm", "beds"');
  });
});
