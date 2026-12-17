import { describe, it, expect } from "vitest";
import { contractAuditDiff, contractAuditSnapshot, contractFormChangedCount } from "./contractAudit";

const SHABA = "IR123456789012345678901234";
const CARD = "6037991234567890";
const PHONE = "09173700135";

function contract(over: Record<string, unknown> = {}) {
  return {
    kind: "RENT",
    data: {
      values: [{ v: "نام موجر" }, { v: SHABA }, { v: CARD }, { v: PHONE }, { v: "", c: true }],
      countA: 1,
      countB: 2,
    },
    partyAName: "موجر",
    partyBName: "مستاجر",
    customerAId: "c1",
    customerBId: null,
    propertyId: "p1",
    rentEndAt: new Date("2027-03-20T00:00:00.000Z"),
    ...over,
  } as never;
}

describe("contractAuditSnapshot", () => {
  it("فراداده امن را ثبت می‌کند و هیچ مقدار فرم (شبا/کارت/تلفن) در آن نیست", () => {
    const snap = contractAuditSnapshot(contract());
    expect(snap).toMatchObject({
      kind: "RENT",
      partyAName: "موجر",
      customerAId: "c1",
      propertyId: "p1",
      partyCountA: 1,
      partyCountB: 2,
      filledFieldCount: 5,
    });
    const json = JSON.stringify(snap);
    expect(json).not.toContain(SHABA);
    expect(json).not.toContain(CARD);
    expect(json).not.toContain(PHONE);
  });
});

describe("contractAuditDiff", () => {
  it("فقط فیلدهای عوض‌شده با مقدار قبلی/جدید و شمار خانه‌های فرم عوض‌شده", () => {
    const before = contract();
    const after = contract({
      partyBName: "مستاجر تازه",
      rentEndAt: new Date("2027-09-20T00:00:00.000Z"),
      data: {
        values: [{ v: "نام موجر" }, { v: "IR999" }, { v: CARD }, { v: PHONE }, { v: "", c: false }],
        countA: 1,
        countB: 2,
      },
    });
    const diff = contractAuditDiff(before, after);
    expect(diff.changedFields).toContain("partyBName");
    expect(diff.changedFields).toContain("rentEndAt");
    expect(diff.changedFields).toContain("formValues");
    expect(diff.oldValue.partyBName).toBe("مستاجر");
    expect(diff.newValue.partyBName).toBe("مستاجر تازه");
    // دو خانه عوض شده: شبا و تیک؛ مقدارشان ذخیره نمی‌شود
    expect(diff.newValue.formValuesChangedCount).toBe(2);
    const json = JSON.stringify(diff);
    expect(json).not.toContain(SHABA);
    expect(json).not.toContain("IR999");
    expect(json).not.toContain(CARD);
    expect(json).not.toContain(PHONE);
  });

  it("بدون تغییر، changedFields خالی است", () => {
    const diff = contractAuditDiff(contract(), contract());
    expect(diff.changedFields).toEqual([]);
  });
});

describe("contractFormChangedCount", () => {
  it("خانه اضافه/حذف‌شده را هم می‌شمارد و داده خراب صفر می‌دهد", () => {
    expect(contractFormChangedCount({ values: [{ v: "a" }] }, { values: [{ v: "a" }, { v: "b" }] })).toBe(1);
    expect(contractFormChangedCount(null, undefined)).toBe(0);
    expect(contractFormChangedCount({ values: "x" }, {})).toBe(0);
  });
});
