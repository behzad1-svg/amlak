import { describe, expect, it } from "vitest";
import {
  calcRentCommission,
  calcSaleCommission,
  calcVat,
  checkSideReceivedIdentity,
  splitRentSide,
  splitSaleSide,
  splitSideReceived,
} from "./commission";

describe("calcSaleCommission", () => {
  it("computes 0.25% of the sale price (the Sangi villa case)", () => {
    expect(calcSaleCommission(11_500_000_000, 0.25)).toBe(28_750_000);
  });

  it("returns 0 for invalid input", () => {
    expect(calcSaleCommission(0, 0.25)).toBe(0);
    expect(calcSaleCommission(-100, 0.25)).toBe(0);
    expect(calcSaleCommission(1_000_000, 101)).toBe(0);
  });
});

describe("calcRentCommission", () => {
  it("computes 25% of monthly rent plus 25% of three percent of the deposit", () => {
    // ودیعه ۱٫۲ میلیارد + اجاره ۵۰۰ هزار → مبنا ۳۶٬۵۰۰٬۰۰۰ → کمیسیون ۹٬۱۲۵٬۰۰۰
    expect(calcRentCommission(1_200_000_000, 500_000)).toBe(9_125_000);
    // رهن کامل ۱ میلیارد، بدون اجاره → مبنا ۳۰٬۰۰۰٬۰۰۰ → کمیسیون ۷٬۵۰۰٬۰۰۰
    expect(calcRentCommission(1_000_000_000, 0)).toBe(7_500_000);
  });

  it("returns 0 for invalid input", () => {
    expect(calcRentCommission(-1, 500_000)).toBe(0);
    expect(calcRentCommission(1_000_000, -1)).toBe(0);
  });
});

describe("splitSideReceived", () => {
  it("splits one side: 50M received from the seller on an 11.5bn sale -> shirini 18,375,000", () => {
    // کمیسیون فروشنده ۲۸٬۷۵۰٬۰۰۰ + مالیات ۲٬۸۷۵٬۰۰۰ = ۳۱٬۶۲۵٬۰۰۰؛ بقیهٔ ۵۰ میلیون شیرینی است
    expect(splitSideReceived(28_750_000, 50_000_000)).toEqual({
      commission: 28_750_000,
      vat: 2_875_000,
      shirini: 18_375_000,
      discount: 0,
      shortfall: 0,
    });
  });

  it("keeps VAT at 10% of the full commission when received is below commission + VAT (discount case)", () => {
    // دریافتی ۲۰ میلیون؛ کمیسیون + مالیات = ۳۱٬۶۲۵٬۰۰۰؛ کمبود ۱۱٬۶۲۵٬۰۰۰ تخفیف است و مالیات همچنان کامل است
    expect(splitSideReceived(28_750_000, 20_000_000)).toEqual({
      commission: 28_750_000,
      vat: 2_875_000,
      shirini: 0,
      discount: 11_625_000,
      shortfall: 0,
    });
  });

  it("has neither shirini nor discount when received equals commission + VAT exactly", () => {
    expect(splitSideReceived(28_750_000, 31_625_000)).toEqual({
      commission: 28_750_000,
      vat: 2_875_000,
      shirini: 0,
      discount: 0,
      shortfall: 0,
    });
  });

  it("returns zeros for invalid input", () => {
    expect(splitSideReceived(0, 50_000_000)).toEqual({ commission: 0, vat: 0, shirini: 0, discount: 0, shortfall: 0 });
    expect(splitSideReceived(28_750_000, 0)).toEqual({ commission: 0, vat: 0, shirini: 0, discount: 0, shortfall: 0 });
    expect(splitSideReceived(28_750_000, -1)).toEqual({ commission: 0, vat: 0, shirini: 0, discount: 0, shortfall: 0 });
  });

  it("m-12: received below VAT surfaces the unpaid VAT as shortfall instead of losing it", () => {
    // کمیسیون ۲۵ میلیون، مالیات ۲٫۵ میلیون، دریافتی ۱۰۰ هزار تومان:
    // تخفیف کل کمیسیون است و ۲٫۴ میلیون تومانِ مالیاتِ وصول‌نشده کسری است
    // (دریافتی + تخفیف + کسری = ۱۰۰٬۰۰۰ + ۲۵٬۰۰۰٬۰۰۰ + ۲٬۴۰۰٬۰۰۰ = ۲۷٬۵۰۰٬۰۰۰ = کمیسیون + مالیات)
    expect(splitSideReceived(25_000_000, 100_000)).toEqual({
      commission: 25_000_000,
      vat: 2_500_000,
      shirini: 0,
      discount: 25_000_000,
      shortfall: 2_400_000,
    });
  });
});

describe("checkSideReceivedIdentity", () => {
  it("returns 0 for a consistent side (received == commission - discount + VAT + shirini)", () => {
    expect(
      checkSideReceivedIdentity(
        {
          commissionToman: BigInt(25_000_000),
          receivedToman: BigInt(37_500_000),
          discountToman: BigInt(0),
          shiriniToman: BigInt(10_000_000),
        },
        10
      )
    ).toBe(BigInt(0));
  });

  it("returns the signed gap for an inconsistent side", () => {
    // دریافتی ۳۰ میلیون در برابر ۳۷٫۵ میلیونِ موردانتظار → کمبود ۷٫۵ میلیون
    expect(
      checkSideReceivedIdentity(
        {
          commissionToman: BigInt(25_000_000),
          receivedToman: BigInt(30_000_000),
          discountToman: BigInt(0),
          shiriniToman: BigInt(10_000_000),
        },
        10
      )
    ).toBe(BigInt(7_500_000));
  });

  it("accepts the m-12 case: tiny received with full discount and an explicit shortfall", () => {
    expect(
      checkSideReceivedIdentity(
        {
          commissionToman: BigInt(25_000_000),
          receivedToman: BigInt(100_000),
          discountToman: BigInt(25_000_000),
          shiriniToman: BigInt(0),
        },
        10
      )
    ).toBe(BigInt(0));
  });

  it("returns null when nothing was received yet (nothing to check)", () => {
    expect(
      checkSideReceivedIdentity({ commissionToman: BigInt(25_000_000), receivedToman: null }, 10)
    ).toBeNull();
  });
});

describe("splitSaleSide", () => {
  it("uses 0.25% of the sale price as that side's commission", () => {
    expect(splitSaleSide(11_500_000_000, 50_000_000)).toEqual({
      commission: 28_750_000,
      vat: 2_875_000,
      shirini: 18_375_000,
      discount: 0,
      shortfall: 0,
    });
    expect(splitSaleSide(11_500_000_000, 20_000_000)).toEqual({
      commission: 28_750_000,
      vat: 2_875_000,
      shirini: 0,
      discount: 11_625_000,
      shortfall: 0,
    });
  });

  it("respects a non-default side percent instead of forcing 0.25% (F-0024 regression)", () => {
    // قیمت ۵ میلیارد، درصد ۰٫۵٪ → کمیسیون ۲۵٬۰۰۰٬۰۰۰، مالیات ۲٬۵۰۰٬۰۰۰
    // فروشنده: دریافتی ۵۰ میلیون → شیرینی ۲۲٬۵۰۰٬۰۰۰
    expect(splitSaleSide(5_000_000_000, 50_000_000, 0.5)).toEqual({
      commission: 25_000_000,
      vat: 2_500_000,
      shirini: 22_500_000,
      discount: 0,
      shortfall: 0,
    });
    // خریدار: دریافتی ۵ میلیون → تخفیف ۲۲٬۵۰۰٬۰۰۰، شیرینی ۰، مالیات همچنان کامل
    expect(splitSaleSide(5_000_000_000, 5_000_000, 0.5)).toEqual({
      commission: 25_000_000,
      vat: 2_500_000,
      shirini: 0,
      discount: 22_500_000,
      shortfall: 0,
    });
  });
});

describe("splitRentSide", () => {
  it("uses the rent formula as that side's commission", () => {
    // ودیعه ۱٫۲ میلیارد + اجاره ۵۰۰ هزار → کمیسیون هر طرف ۹٬۱۲۵٬۰۰۰، مالیات ۹۱۲٬۵۰۰
    expect(splitRentSide(1_200_000_000, 500_000, 20_000_000)).toEqual({
      commission: 9_125_000,
      vat: 912_500,
      shirini: 9_962_500,
      discount: 0,
      shortfall: 0,
    });
    expect(splitRentSide(1_200_000_000, 500_000, 5_000_000)).toEqual({
      commission: 9_125_000,
      vat: 912_500,
      shirini: 0,
      discount: 5_037_500,
      shortfall: 0,
    });
  });
});

describe("calcVat", () => {
  it("computes 10% VAT on the commission only", () => {
    expect(calcVat(28_750_000)).toBe(2_875_000);
    expect(calcVat(9_125_000)).toBe(912_500);
    expect(calcVat(0)).toBe(0);
  });
});
