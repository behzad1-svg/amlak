import { describe, expect, it } from "vitest";
import {
  bigNum,
  dealHasIncome,
  dealHasSides,
  dealTotalCommission,
  dealTotalDiscount,
  equalSplit,
  sideLabels,
} from "./accountingShared";

describe("accountingShared helpers (characterization, phase 6 split)", () => {
  it("equalSplit divides the non-office share with exact hundredths", () => {
    expect(equalSplit(60, 2)).toEqual([20, 20]);
    expect(equalSplit(50, 3)).toEqual([16.67, 16.67, 16.66]);
    expect(equalSplit(0, 1)).toEqual([100]);
    expect(equalSplit(50, 0)).toEqual([]);
  });

  it("bigNum parses numeric strings and falls back to zero", () => {
    expect(bigNum("123")).toBe(BigInt(123));
    expect(bigNum(null)).toBe(BigInt(0));
    expect(bigNum("")).toBe(BigInt(0));
    expect(bigNum("abc")).toBe(BigInt(0));
  });

  it("dealTotalCommission sums sides when present, else legacy single field", () => {
    expect(
      dealTotalCommission({ commissionToman: "9", sellerCommissionToman: "3", buyerCommissionToman: "4" }),
    ).toBe(BigInt(7));
    expect(
      dealTotalCommission({ commissionToman: "9", sellerCommissionToman: null, buyerCommissionToman: null }),
    ).toBe(BigInt(9));
    expect(
      dealTotalCommission({ commissionToman: null, sellerCommissionToman: "3", buyerCommissionToman: null }),
    ).toBe(BigInt(3));
  });

  it("dealTotalDiscount sums sides when present, else legacy single field", () => {
    expect(dealTotalDiscount({ discountToman: "9", sellerDiscountToman: "1", buyerDiscountToman: "2" })).toBe(
      BigInt(3),
    );
    expect(dealTotalDiscount({ discountToman: "9", sellerDiscountToman: null, buyerDiscountToman: null })).toBe(
      BigInt(9),
    );
  });

  it("dealHasIncome is true for commission or any shirini", () => {
    const base = {
      commissionToman: null,
      sellerCommissionToman: null,
      buyerCommissionToman: null,
      sellerShiriniToman: null,
      buyerShiriniToman: null,
    };
    expect(dealHasIncome(base)).toBe(false);
    expect(dealHasIncome({ ...base, buyerShiriniToman: "5" })).toBe(true);
    expect(dealHasIncome({ ...base, commissionToman: "5" })).toBe(true);
  });

  it("dealHasSides detects any side field", () => {
    const base = {
      sellerCommissionToman: null,
      buyerCommissionToman: null,
      sellerReceivedToman: null,
      buyerReceivedToman: null,
      sellerDiscountToman: null,
      buyerDiscountToman: null,
    };
    expect(dealHasSides(base)).toBe(false);
    expect(dealHasSides({ ...base, sellerReceivedToman: "0" })).toBe(true);
  });

  it("sideLabels switches for rent", () => {
    expect(sideLabels("RENT")).toEqual({ seller: "مالک", buyer: "مستاجر" });
    expect(sideLabels("SALE")).toEqual({ seller: "فروشنده", buyer: "خریدار" });
  });
});
