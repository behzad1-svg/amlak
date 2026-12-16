import { describe, expect, it } from "vitest";
import {
  dealCommissionTotal,
  dealContractAmount,
  dealReceivedTotal,
  filterDeals,
  getCurrentJalaliMonthBounds,
  summarizeMonth,
  summarizeMonthByAgent,
  type DealListItem,
} from "./deals";

function deal(over: Partial<DealListItem>): DealListItem {
  return {
    id: "d1",
    status: "COMPLETED",
    createdAt: "2026-11-23T06:01:43.213Z",
    contractAt: "2026-11-23T06:01:43.213Z",
    customer: { id: "c1", name: "یاحسینی" },
    property: { id: "p1", code: "F-0020", title: "عالی اباد", dealType: "SALE" },
    agent: { id: "a1", name: "دانیال عباسی" },
    ...over,
  };
}

describe("dealContractAmount", () => {
  it("فروش → قیمت فروش", () => {
    expect(dealContractAmount(deal({ dealSalePriceToman: "28000000000" }))).toBe(
      BigInt("28000000000")
    );
  });
  it("اجاره → ودیعه (نه اجاره ماهانه)", () => {
    expect(
      dealContractAmount(
        deal({
          property: { id: "p1", code: "F-0028", title: "بهمنی", dealType: "RENT" },
          dealSalePriceToman: null,
          dealDepositToman: "1200000000",
          dealMonthlyRentToman: "500000",
        })
      )
    ).toBe(BigInt("1200000000"));
  });
  it("بدون قیمت → صفر", () => {
    expect(dealContractAmount(deal({ dealSalePriceToman: null }))).toBe(BigInt(0));
  });
});

describe("dealCommissionTotal / dealReceivedTotal", () => {
  it("m-11: جمع دو طرف بر جمع قدیمی ارجح است — همان تعریف dealTotalCommission", () => {
    expect(
      dealCommissionTotal(
        deal({
          commissionToman: "10000000",
          sellerCommissionToman: "6000000",
          buyerCommissionToman: "4000000",
        })
      )
    ).toBe(BigInt("10000000"));
  });
  it("m-11: وقتی جمع قدیمی با طرف‌ها ناسازگار است، جمع طرف‌ها برنده است (legacy ۶۰ در برابر طرف‌های ۵۰)", () => {
    expect(
      dealCommissionTotal(
        deal({
          commissionToman: "60000000",
          sellerCommissionToman: "30000000",
          buyerCommissionToman: "20000000",
        })
      )
    ).toBe(BigInt("50000000"));
  });
  it("بدون جمع قدیمی → جمع دو طرف", () => {
    expect(
      dealCommissionTotal(
        deal({ commissionToman: null, sellerCommissionToman: "6000000", buyerCommissionToman: "4000000" })
      )
    ).toBe(BigInt("10000000"));
  });
  it("دریافتی → جمع دو طرف", () => {
    expect(
      dealReceivedTotal(
        deal({ sellerReceivedToman: "3000000", buyerReceivedToman: "2000000" })
      )
    ).toBe(BigInt("5000000"));
  });
});

describe("filterDeals", () => {
  const list = [
    deal({ id: "1", status: "COMPLETED" }),
    deal({
      id: "2",
      status: "PENDING",
      customer: { id: "c2", name: "محمدی" },
      property: { id: "p2", code: "F-0019", title: "سنگی ویلایی", dealType: "SALE" },
      agent: { id: "a2", name: "فرنام پورآزاد" },
    }),
    deal({
      id: "3",
      status: "PENDING",
      customer: { id: "c2", name: "محمدی" },
      property: { id: "p3", code: "F-0028", title: "بهمنی", dealType: "RENT" },
      agent: { id: "a2", name: "فرنام پورآزاد" },
    }),
  ];
  const empty = { search: "", status: "", dealType: "", agentId: "" };

  it("بدون فیلتر همه را برمی‌گرداند", () => {
    expect(filterDeals(list, empty)).toHaveLength(3);
  });
  it("وضعیت", () => {
    expect(filterDeals(list, { ...empty, status: "PENDING" }).map((d) => d.id)).toEqual(["2", "3"]);
  });
  it("نوع معامله (فروش/اجاره)", () => {
    expect(filterDeals(list, { ...empty, dealType: "RENT" }).map((d) => d.id)).toEqual(["3"]);
  });
  it("مشاور", () => {
    expect(filterDeals(list, { ...empty, agentId: "a1" }).map((d) => d.id)).toEqual(["1"]);
  });
  it("جستجو با کد فایل", () => {
    expect(filterDeals(list, { ...empty, search: "F-0019" }).map((d) => d.id)).toEqual(["2"]);
    expect(filterDeals(list, { ...empty, search: "F-۰۰۱۹" }).map((d) => d.id)).toEqual(["2"]);
  });
  it("جستجو با نام مشتری", () => {
    expect(filterDeals(list, { ...empty, search: "محمدی" }).map((d) => d.id)).toEqual(["2", "3"]);
  });
  it("نام ذخیره‌شده با رقم فارسی با جستجوی لاتین و برعکس پیدا می‌شود", () => {
    const faName = [deal({ id: "9", customer: { id: "c9", name: "خانم مختاری تا ۲۰" } })];
    expect(filterDeals(faName, { ...empty, search: "مختاری تا 20" }).map((d) => d.id)).toEqual(["9"]);
    const enName = [deal({ id: "10", customer: { id: "c10", name: "خانم مختاری تا 20" } })];
    expect(filterDeals(enName, { ...empty, search: "مختاری تا ۲۰" }).map((d) => d.id)).toEqual(["10"]);
  });
});

describe("summarizeMonth", () => {
  // ۹ آذر ۱۴۰۵ — ماه آذر ۱۴۰۵ از ۱ آذر (۲۲ نوامبر ۲۰۲۶) تا ۳۰ آذر (۲۱ دسامبر ۲۰۲۶)
  const bounds = getCurrentJalaliMonthBounds(new Date("2026-11-30T12:00:00+03:30"));
  it("برچسب ماه آذر ۱۴۰۵ است", () => {
    expect(bounds.label).toBe("آذر ۱۴۰۵");
  });
  it("فقط قرارداد شده‌های همین ماه جمع می‌شوند", () => {
    const list = [
      deal({ id: "1", status: "COMPLETED", dealSalePriceToman: "28000000000", commissionToman: "10000000" }),
      deal({ id: "2", status: "PENDING", dealSalePriceToman: "11500000000", commissionToman: "5000000" }),
      deal({
        id: "3",
        status: "COMPLETED",
        contractAt: "2026-10-15T06:00:00.000Z", // مهر — ماه قبل
        createdAt: "2026-10-15T06:00:00.000Z",
        dealSalePriceToman: "4000000000",
        commissionToman: "2000000",
      }),
      deal({
        id: "4",
        status: "COMPLETED",
        contractAt: null, // تاریخ قرارداد ندارد → createdAt همین ماه است
        createdAt: "2026-11-25T06:00:00.000Z",
        dealSalePriceToman: "1000000000",
        commissionToman: null,
        sellerCommissionToman: "3000000",
        buyerCommissionToman: "2000000",
      }),
    ];
    const s = summarizeMonth(list, bounds);
    expect(s.count).toBe(2);
    expect(s.contractTotal).toBe(BigInt("29000000000"));
    expect(s.commissionTotal).toBe(BigInt("15000000"));
  });
});

describe("summarizeMonthByAgent", () => {
  // ۹ آذر ۱۴۰۵ — همان بازه summarizeMonth
  const bounds = getCurrentJalaliMonthBounds(new Date("2026-11-30T12:00:00+03:30"));
  const list = [
    deal({ id: "1", status: "COMPLETED", dealSalePriceToman: "28000000000", commissionToman: "10000000" }),
    deal({
      id: "2",
      status: "COMPLETED",
      contractAt: null,
      createdAt: "2026-11-25T06:00:00.000Z",
      dealSalePriceToman: "1000000000",
      commissionToman: null,
      sellerCommissionToman: "3000000",
      buyerCommissionToman: "2000000",
    }),
    deal({
      id: "3",
      status: "COMPLETED",
      property: { id: "p3", code: "F-0028", title: "بهمنی", dealType: "RENT" },
      agent: { id: "a2", name: "فرنام پورآزاد" },
      dealSalePriceToman: null,
      dealDepositToman: "1200000000",
      dealMonthlyRentToman: "500000",
      commissionToman: "12000000",
    }),
    deal({
      id: "4",
      status: "PENDING",
      dealSalePriceToman: "11500000000",
      commissionToman: "5000000",
    }),
    deal({
      id: "5",
      status: "COMPLETED",
      contractAt: "2026-10-15T06:00:00.000Z", // مهر — ماه قبل
      createdAt: "2026-10-15T06:00:00.000Z",
      dealSalePriceToman: "4000000000",
      commissionToman: "2000000",
    }),
  ];

  it("هر مشاور یک ردیف با جمع قرارداد و کمیسیون همین ماه", () => {
    const rows = summarizeMonthByAgent(list, bounds);
    expect(rows).toHaveLength(2);
    // دانیال اول: جمع قرارداد بیشتر
    expect(rows[0].agentId).toBe("a1");
    expect(rows[0].agentName).toBe("دانیال عباسی");
    expect(rows[0].count).toBe(2);
    expect(rows[0].contractTotal).toBe(BigInt("29000000000"));
    expect(rows[0].commissionTotal).toBe(BigInt("15000000"));
    // فرنام دوم: اجاره → قرارداد یعنی ودیعه
    expect(rows[1].agentId).toBe("a2");
    expect(rows[1].count).toBe(1);
    expect(rows[1].contractTotal).toBe(BigInt("1200000000"));
    expect(rows[1].commissionTotal).toBe(BigInt("12000000"));
  });
  it("در انتظار و ماه قبل در ردیف‌ها نمی‌آیند", () => {
    const rows = summarizeMonthByAgent(list, bounds);
    expect(rows.reduce((n, r) => n + r.count, 0)).toBe(3);
  });
  it("نام از نقشه نام‌ها بر نام همراه معامله ارجح است", () => {
    const rows = summarizeMonthByAgent(list, bounds, { a1: "نام نمایشی یک" });
    expect(rows[0].agentName).toBe("نام نمایشی یک");
    expect(rows[1].agentName).toBe("فرنام پورآزاد");
  });
  it("معامله بدون مشاور «نامشخص» می‌شود", () => {
    const rows = summarizeMonthByAgent(
      [deal({ id: "9", status: "COMPLETED", agent: null, dealSalePriceToman: "500000000" })],
      bounds
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].agentId).toBe("");
    expect(rows[0].agentName).toBe("نامشخص");
    expect(rows[0].count).toBe(1);
  });
  it("مشاور بدون قرارداد این ماه ردیفی ندارد", () => {
    const rows = summarizeMonthByAgent(
      [deal({ id: "9", status: "PENDING", agent: { id: "a9", name: "بی‌معامله" } })],
      bounds
    );
    expect(rows).toHaveLength(0);
  });
});
