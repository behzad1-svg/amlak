import { describe, it, expect } from "vitest";
import { HANDOVER_TEMPLATE, emptyHandoverItems, diffHandoverItems } from "./handover";

describe("handover template", () => {
  it("has exactly 53 items without furniture or meters", () => {
    const items = emptyHandoverItems();
    expect(items).toHaveLength(53);
    expect(HANDOVER_TEMPLATE.map((c) => c.category)).not.toContain("وسایل و مبلمان (اگر مبله است)");
    expect(items.some((i) => i.name.startsWith("کنتور"))).toBe(false);
    expect(items.some((i) => i.name === "کابینت‌ها")).toBe(true);
    expect(items.some((i) => i.name === "پکیج")).toBe(true);
    expect(items.some((i) => i.name === "آیفون تصویری")).toBe(true);
  });

  it("diffs return status against delivery", () => {
    const before = emptyHandoverItems().map((i) => ({ ...i, status: "OK" as const }));
    const after = before.map((i) => i.name === "پکیج" ? { ...i, status: "DEFECTIVE" as const } : i);
    const diffs = diffHandoverItems(before, after);
    expect(diffs).toEqual([{ name: "پکیج", category: "تأسیسات", before: "OK", after: "DEFECTIVE" }]);
  });
});
