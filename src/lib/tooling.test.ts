import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

// ابزار راه‌اندازی/تست نباید از اسکیما و اعتبارسنجی فعلی عقب بماند:
// Customer.phone کلید یکتای تکی نیست (ایندکس جزئی فعال)، شماره تماس
// ۱۱ رقم است، و MAIN_MANAGER_PHONE برای استارت لازم است.
describe("seed / smoke / README stay in sync with schema and validation", () => {
  it("seed does not upsert customers by phone (not a unique key)", () => {
    const seed = read("prisma/seed.mjs");
    expect(seed).not.toContain("prisma.customer.upsert");
    expect(seed).toContain("prisma.customer.findFirst");
    expect(seed).toContain("deletedAt: null");
  });

  it("smoke generates 11-digit phones", () => {
    const smoke = read("scripts/smoke.mjs");
    expect(smoke).toContain("`091${stamp}`");
    expect(smoke).toContain("`092${stamp}`");
    expect(smoke).toContain("`093${stamp}`");
    expect(smoke).not.toContain("`09${stamp}`");
    expect(smoke).not.toContain("`08${stamp}`");
    expect(smoke).not.toContain("`07${stamp}`");
  });

  it("smoke matching pair scores as a strong match and links to the property", () => {
    const smoke = read("scripts/smoke.mjs");
    // بودجه خریدار نزدیک قیمت فایل است تا امتیاز بودجه از آستانه اعلان (۸۰) بگذرد
    expect(smoke).toContain('budgetMax: "1050000000"');
    // اعلان تطبیقِ ساخت فایل به خود فایل لینک می‌شود (relatedId = propertyId)
    expect(smoke).toContain("n.relatedId === propertyId");
    expect(smoke).toContain('note.relatedType === "Property"');
  });

  it("README documents required MAIN_MANAGER_PHONE", () => {
    expect(read("README.md")).toContain("MAIN_MANAGER_PHONE");
  });
});
