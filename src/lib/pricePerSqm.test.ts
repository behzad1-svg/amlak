import { describe, expect, it } from "vitest";
import { baseSizeForPerSqm, calcPerMetre, calcTotal, cardPerSqmToman } from "./pricePerSqm";

describe("baseSizeForPerSqm — متراژ مبنا با جایگزینی متراژ بنا (m-14)", () => {
  it("ویلا/زمین: اول متراژ زمین، اگر خالی بود متراژ بنا", () => {
    expect(baseSizeForPerSqm("VILLA", 180, 749)).toBe(749);
    expect(baseSizeForPerSqm("VILLA", 180, null)).toBe(180);
    expect(baseSizeForPerSqm("LAND", 120, null)).toBe(120);
    expect(baseSizeForPerSqm("KOLANGI", 235, 0)).toBe(235);
  });

  it("آپارتمان: فقط متراژ بنا، حتی اگر زمین هم داشته باشد", () => {
    expect(baseSizeForPerSqm("APARTMENT", 180, 170)).toBe(180);
    expect(baseSizeForPerSqm("APARTMENT", null, 170)).toBeNull();
  });

  it("بدون هیچ متراژ معتبری null است", () => {
    expect(baseSizeForPerSqm("VILLA", null, null)).toBeNull();
    expect(baseSizeForPerSqm("VILLA", 0, 0)).toBeNull();
    expect(baseSizeForPerSqm("APARTMENT", null, null)).toBeNull();
  });
});

describe("calcPerMetre", () => {
  it("computes per-metre from total and size", () => {
    expect(calcPerMetre("3500000000", 100)).toBe("35000000");
  });
  it("returns empty string when total is cleared", () => {
    expect(calcPerMetre("", 100)).toBe("");
  });
  it("returns null without a base size", () => {
    expect(calcPerMetre("3500000000", 0)).toBeNull();
  });
  it("returns null for a non-positive result", () => {
    expect(calcPerMetre("0", 100)).toBeNull();
  });
});

describe("calcTotal", () => {
  it("computes total from per-metre and size", () => {
    expect(calcTotal("35000000", 100)).toBe("3500000000");
  });
  it("returns empty string when per-metre is cleared", () => {
    expect(calcTotal("", 100)).toBe("");
  });
  it("returns null without a base size", () => {
    expect(calcTotal("35000000", 0)).toBeNull();
  });
});

describe("cardPerSqmToman", () => {
  it("مثال بهزاد: ۱۰۰ متر، ۲۰ میلیارد → متری ۲۰۰ میلیون", () => {
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "APARTMENT", salePriceToman: "20000000000", sizeSqm: 100 }),
    ).toBe(200_000_000);
  });

  it("عدد اعشاری را به تومان گرد می‌کند", () => {
    // ۱۳٫۲ میلیارد ÷ ۹۳ متر = ۱۴۱٬۹۳۵٬۴۸۳٫۸۷ → ۱۴۱٬۹۳۵٬۴۸۴
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "APARTMENT", salePriceToman: 13_200_000_000, sizeSqm: 93 }),
    ).toBe(141_935_484);
  });

  it("ویلا/زمین: متراژ زمین مبناست، و اگر زمین خالی بود متراژ بنا جایگزین می‌شود (m-14)", () => {
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "VILLA", salePriceToman: "70000000000", sizeSqm: 180, landSizeSqm: 749 }),
    ).toBe(93_457_944);
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "LAND", salePriceToman: "70000000000", sizeSqm: null, landSizeSqm: 749 }),
    ).toBe(93_457_944);
    // ویلا فقط با متراژ بنا (۲۰ میلیارد ÷ ۲۰۰ متر = متری ۱۰۰ میلیون)
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "VILLA", salePriceToman: "20000000000", sizeSqm: 200, landSizeSqm: null }),
    ).toBe(100_000_000);
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "LAND", salePriceToman: "12000000000", sizeSqm: 120, landSizeSqm: 0 }),
    ).toBe(100_000_000);
  });

  it("آپارتمان: متراژ بنا مبناست حتی اگر زمین هم داشته باشد", () => {
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "APARTMENT", salePriceToman: 24_500_000_000, sizeSqm: 180, landSizeSqm: 170 }),
    ).toBe(136_111_111);
  });

  it("رهن متری ندارد", () => {
    expect(
      cardPerSqmToman({ dealType: "RENT", type: "APARTMENT", salePriceToman: "20000000000", sizeSqm: 100 }),
    ).toBeNull();
  });

  it("بدون قیمت یا بدون متراژ null است", () => {
    expect(cardPerSqmToman({ dealType: "SALE", type: "APARTMENT", salePriceToman: null, sizeSqm: 100 })).toBeNull();
    expect(cardPerSqmToman({ dealType: "SALE", type: "APARTMENT", salePriceToman: "20000000000", sizeSqm: null })).toBeNull();
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "APARTMENT", salePriceToman: "20000000000", sizeSqm: 0 }),
    ).toBeNull();
  });
});
