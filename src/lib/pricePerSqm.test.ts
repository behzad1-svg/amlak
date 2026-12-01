import { describe, expect, it } from "vitest";
import { calcPerMetre, calcTotal, cardPerSqmToman } from "./pricePerSqm";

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

  it("ویلا/زمین: متراژ زمین مبناست", () => {
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "VILLA", salePriceToman: "70000000000", sizeSqm: 180, landSizeSqm: 749 }),
    ).toBe(93_457_944);
    expect(
      cardPerSqmToman({ dealType: "SALE", type: "LAND", salePriceToman: "70000000000", sizeSqm: null, landSizeSqm: 749 }),
    ).toBe(93_457_944);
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
