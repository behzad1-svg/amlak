// گارد جزئیات معامله باید همان OR لیست را بپذیرد (ممیزی ۱.۱):
// مشاورِ مشتریِ منتقل‌شده و سهم‌دار هم معامله را در لیست می‌بینند،
// پس جزئیات (GET) و ویرایش (PATCH) نباید به آن‌ها 403 بدهد.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, PATCH } from "./route";
import type { MockSession } from "@/lib/test-session";

const authSession = vi.hoisted(() => ({
  current: null as MockSession | null,
}));
vi.mock("@/lib/auth", () => ({
  getSessionFromCookies: async () => authSession.current,
  validateSession: async () => authSession.current,
  setAuthCookie: async () => {},
  clearAuthCookie: async () => {},
  hashPassword: async () => {
    throw new Error("hashPassword is not mocked here");
  },
  verifyPassword: async () => false,
  signToken: async () => {
    throw new Error("signToken is not mocked here");
  },
  verifyToken: async () => null,
  invalidateUserTokens: async () => {},
  COOKIE_NAME_EXPORT: "saj_token",
}));

const prismaMock = vi.hoisted(() => ({
  deal: { findUnique: vi.fn() },
  customer: { findUnique: vi.fn() },
  dealShare: { findFirst: vi.fn() },
  user: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audit")>()),
  createAuditLog: vi.fn(),
}));
vi.mock("@/lib/settings", () => ({ getTaxRatePct: async () => 10 }));

const OWNER = { id: "u-owner", name: "مدیر ساج", role: "OWNER" };
const AGENT_A = { id: "u-a", name: "دانیال عباسی", role: "AGENT" }; // ثبت‌کننده معامله
const AGENT_B = { id: "u-b", name: "فاطمه فخری", role: "AGENT" }; // مشاور تازه‌منتقل‌شده / سهم‌دار
const AGENT_C = { id: "u-c", name: "فرنام پورآزاد", role: "AGENT" }; // بی‌ربط

function setSession(user: { id: string; name: string; role: string } | null) {
  authSession.current = user
    ? {
        user: { ...user, active: true, tokenVersion: 1, permissions: {} },
        payload: { userId: user.id, role: user.role, tokenVersion: 1 },
      }
    : null;
}

function dealRow() {
  return {
    id: "d1",
    agentId: AGENT_A.id,
    customerId: "c1",
    propertyId: "p1",
    status: "PENDING",
    updatedAt: new Date("2026-12-17T10:00:00.000Z"),
    customer: { id: "c1", name: "مشتری تست", phone: "09170000001" },
    property: { id: "p1", title: "ویلای تست", dealType: "SALE", region: "تنگک" },
    agent: { id: AGENT_A.id, name: "دانیال عباسی" },
  };
}

describe("GET /api/deals/[id] — گارد دسترسی مثل لیست", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.deal.findUnique.mockResolvedValue(dealRow());
    prismaMock.customer.findUnique.mockResolvedValue({ assignedAgentId: "u-someone-else" });
    prismaMock.dealShare.findFirst.mockResolvedValue(null);
  });

  it("مشاورِ مشتریِ منتقل‌شده جزئیات را می‌بیند (۲۰۰)", async () => {
    setSession(AGENT_B);
    prismaMock.customer.findUnique.mockResolvedValue({ assignedAgentId: AGENT_B.id });
    const res = await GET(new NextRequest("http://localhost/api/deals/d1"), {
      params: Promise.resolve({ id: "d1" }),
    });
    expect(res.status).toBe(200);
  });

  it("سهم‌دار جزئیات را می‌بیند (۲۰۰)", async () => {
    setSession(AGENT_B);
    prismaMock.dealShare.findFirst.mockResolvedValue({ id: "s1" });
    const res = await GET(new NextRequest("http://localhost/api/deals/d1"), {
      params: Promise.resolve({ id: "d1" }),
    });
    expect(res.status).toBe(200);
  });

  it("مشاور بی‌ربط 403 می‌گیرد", async () => {
    setSession(AGENT_C);
    const res = await GET(new NextRequest("http://localhost/api/deals/d1"), {
      params: Promise.resolve({ id: "d1" }),
    });
    expect(res.status).toBe(403);
  });

  it("مدیر و ثبت‌کننده بدون چک اضافه ۲۰۰ می‌گیرند", async () => {
    setSession(OWNER);
    const resOwner = await GET(new NextRequest("http://localhost/api/deals/d1"), {
      params: Promise.resolve({ id: "d1" }),
    });
    expect(resOwner.status).toBe(200);
    setSession(AGENT_A);
    const resAgent = await GET(new NextRequest("http://localhost/api/deals/d1"), {
      params: Promise.resolve({ id: "d1" }),
    });
    expect(resAgent.status).toBe(200);
  });
});

describe("PATCH /api/deals/[id] — گارد دسترسی مثل لیست", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.deal.findUnique.mockResolvedValue({
      ...dealRow(),
      customer: { id: "c1", name: "مشتری تست", phone: "09170000001", assignedAgentId: "u-someone-else" },
      property: { id: "p1", title: "ویلای تست", dealType: "SALE", status: "ACTIVE" },
      shares: [],
    });
  });

  // بدنه نامعتبر: اگر گارد رد کند 403 می‌دهد، اگر عبور کند 400 می‌دهد —
  // پس 400 یعنی گارد سهم‌دار/منتقل‌شده را پذیرفته است.
  const badBody = { status: "BOGUS" };

  it("سهم‌دار فقط‌خواندنی است و PATCH او 403 می‌گیرد", async () => {
    setSession(AGENT_B);
    prismaMock.deal.findUnique.mockResolvedValue({
      ...dealRow(),
      customer: { id: "c1", name: "مشتری تست", phone: "09170000001", assignedAgentId: "u-someone-else" },
      property: { id: "p1", title: "ویلای تست", dealType: "SALE", status: "ACTIVE" },
      shares: [{ id: "s1", userId: AGENT_B.id, settled: false }],
    });
    const res = await PATCH(
      new NextRequest("http://localhost/api/deals/d1", {
        method: "PATCH",
        body: JSON.stringify(badBody),
      }),
      { params: Promise.resolve({ id: "d1" }) }
    );
    expect(res.status).toBe(403);
  });

  it("مشاورِ مشتریِ منتقل‌شده از گارد PATCH عبور می‌کند", async () => {
    setSession(AGENT_B);
    prismaMock.deal.findUnique.mockResolvedValue({
      ...dealRow(),
      customer: { id: "c1", name: "مشتری تست", phone: "09170000001", assignedAgentId: AGENT_B.id },
      property: { id: "p1", title: "ویلای تست", dealType: "SALE", status: "ACTIVE" },
      shares: [],
    });
    const res = await PATCH(
      new NextRequest("http://localhost/api/deals/d1", {
        method: "PATCH",
        body: JSON.stringify(badBody),
      }),
      { params: Promise.resolve({ id: "d1" }) }
    );
    expect(res.status).toBe(400);
  });

  it("مشاور بی‌ربط در PATCH هم 403 می‌گیرد", async () => {
    setSession(AGENT_C);
    const res = await PATCH(
      new NextRequest("http://localhost/api/deals/d1", {
        method: "PATCH",
        body: JSON.stringify(badBody),
      }),
      { params: Promise.resolve({ id: "d1" }) }
    );
    expect(res.status).toBe(403);
  });
});

describe("PATCH /api/deals/[id] — M2/m-12/m-13: هویت دریافتی و سقف تخفیف legacy", () => {
  // معامله فروش ۱۰ میلیاردی؛ کمیسیون فروشنده ۲۵ میلیون، مالیات مهرشده ۱۰٪ (۲٫۵ میلیون)
  function moneyDealRow(over: Record<string, unknown> = {}) {
    return {
      ...dealRow(),
      status: "PENDING",
      commissionToman: BigInt(25_000_000),
      commissionPercent: null,
      sellerCommissionToman: BigInt(25_000_000),
      sellerCommissionPercent: null,
      buyerCommissionToman: null,
      buyerCommissionPercent: null,
      sellerReceivedToman: null,
      buyerReceivedToman: null,
      sellerDiscountToman: null,
      buyerDiscountToman: null,
      sellerShiriniToman: null,
      buyerShiriniToman: null,
      discountToman: null,
      taxRatePct: 10,
      dealSalePriceToman: BigInt(10_000_000_000),
      dealDepositToman: null,
      dealMonthlyRentToman: null,
      commissionPaid: false,
      contractAt: null,
      customer: { id: "c1", name: "مشتری تست", phone: "09170000001", assignedAgentId: "u-a" },
      property: { id: "p1", title: "ویلای تست", dealType: "SALE", region: "تنگک", status: "ACTIVE" },
      shares: [],
      ...over,
    };
  }

  function patchDeal(body: Record<string, unknown>) {
    return PATCH(
      new NextRequest("http://localhost/api/deals/d1", {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: "d1" }) }
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setSession(OWNER);
    prismaMock.deal.findUnique.mockResolvedValue(moneyDealRow());
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        deal: {
          updateMany: vi.fn(async () => ({ count: 1 })),
          findUniqueOrThrow: vi.fn(async () => moneyDealRow()),
        },
        dealShare: { deleteMany: vi.fn(), createMany: vi.fn() },
        property: { update: vi.fn() },
        customer: { update: vi.fn() },
      })
    );
  });

  it("M2: دریافتی ناسازگار با شیرینی 400 می‌دهد (۳۰ میلیون در برابر ۳۷٫۵ میلیون موردانتظار)", async () => {
    const res = await patchDeal({ sellerReceivedToman: "30000000", sellerShiriniToman: "10000000" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("دریافتی فروشنده");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("M2: دریافتی سازگار ذخیره می‌شود (۲۵م کمیسیون − ۰ تخفیف + ۲٫۵م مالیات + ۱۰م شیرینی = ۳۷٫۵م)", async () => {
    const res = await patchDeal({ sellerReceivedToman: "37500000", sellerShiriniToman: "10000000" });
    expect(res.status).toBe(200);
    expect(prismaMock.$transaction).toHaveBeenCalled();
  });

  it("m-12: دریافتی ۱۰۰ هزار تومانی با تخفیف کامل و کسری ۲٫۴ میلیونی مالیات پذیرفته می‌شود", async () => {
    const res = await patchDeal({ sellerReceivedToman: "100000", sellerDiscountToman: "25000000" });
    expect(res.status).toBe(200);
    expect(prismaMock.$transaction).toHaveBeenCalled();
  });

  it("m-13: تخفیف legacy بیشتر از کمیسیون رد می‌شود، حتی اگر از جمع کمیسیون + شیرینی کمتر باشد", async () => {
    // بدون طرف‌بندی، کمیسیون ۲۵م و شیرینی فروشنده ۱۰م؛ تخفیف ۳۰م از سقف کلی
    // ۳۵م می‌گذرد ولی از کمیسیون ۲۵م بیشتر است
    prismaMock.deal.findUnique.mockResolvedValue(
      moneyDealRow({
        sellerCommissionToman: null,
        sellerShiriniToman: BigInt(10_000_000),
      })
    );
    const res = await patchDeal({ discountToman: "30000000" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("تخفیف نمی‌تواند بیشتر از کمیسیون باشد");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("m-13: تخفیف legacy تا سقف کمیسیون پذیرفته می‌شود", async () => {
    prismaMock.deal.findUnique.mockResolvedValue(
      moneyDealRow({ sellerCommissionToman: null, sellerShiriniToman: BigInt(10_000_000) })
    );
    const res = await patchDeal({ discountToman: "5000000" });
    expect(res.status).toBe(200);
  });

  it("M2 مسیر legacy: دریافتی ناسازگار با جمع کل 400 می‌دهد", async () => {
    prismaMock.deal.findUnique.mockResolvedValue(
      moneyDealRow({
        sellerCommissionToman: null,
        sellerReceivedToman: BigInt(30_000_000),
        sellerShiriniToman: BigInt(5_000_000),
      })
    );
    // موردانتظار: ۲۵م + ۲٫۵م + ۵م = ۳۲٫۵م، نه ۳۰م
    const res = await patchDeal({ discountToman: "0" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("دریافتی با کمیسیون");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});


describe("PATCH /api/deals/[id] — قطعی/لغو/قیمت فقط مدیر و مشاور معامله", () => {
  function row(over: Record<string, unknown> = {}) {
    return {
      ...dealRow(),
      status: "PENDING",
      commissionToman: null,
      commissionPercent: null,
      sellerCommissionToman: null,
      sellerCommissionPercent: null,
      buyerCommissionToman: null,
      buyerCommissionPercent: null,
      sellerReceivedToman: null,
      buyerReceivedToman: null,
      sellerDiscountToman: null,
      buyerDiscountToman: null,
      sellerShiriniToman: null,
      buyerShiriniToman: null,
      discountToman: null,
      taxRatePct: null,
      dealSalePriceToman: BigInt(10_000_000_000),
      dealDepositToman: null,
      dealMonthlyRentToman: null,
      commissionPaid: false,
      contractAt: null,
      notes: null,
      customer: { id: "c1", name: "مشتری تست", phone: "09170000001", assignedAgentId: "u-someone-else", stage: "NEW" },
      property: { id: "p1", title: "ویلای تست", dealType: "SALE", region: "تنگک", status: "ACTIVE" },
      shares: [],
      ...over,
    };
  }
  function patch(body: Record<string, unknown>) {
    return PATCH(
      new NextRequest("http://localhost/api/deals/d1", { method: "PATCH", body: JSON.stringify(body) }),
      { params: Promise.resolve({ id: "d1" }) }
    );
  }
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        deal: {
          updateMany: vi.fn(async () => ({ count: 1 })),
          findUniqueOrThrow: vi.fn(async () => row()),
          findFirst: vi.fn(async () => null),
        },
        dealShare: { deleteMany: vi.fn(), createMany: vi.fn() },
        property: { update: vi.fn() },
        customer: { update: vi.fn() },
      })
    );
    // چک «معامله باز دیگر» در مسیر قطعی‌کردن
    (prismaMock.deal as Record<string, unknown>).findFirst = vi.fn(async () => null);
  });

  it("سهم‌دار نمی‌تواند قطعی، لغو یا قیمت را عوض کند و یادداشت هم نمی‌تواند", async () => {
    setSession(AGENT_B);
    prismaMock.deal.findUnique.mockResolvedValue(
      row({ shares: [{ id: "s1", userId: AGENT_B.id, settled: false }] })
    );
    for (const body of [{ status: "COMPLETED" }, { status: "CANCELED" }, { dealSalePriceToman: "9000000000" }, { notes: "x" }]) {
      const res = await patch(body);
      expect(res.status).toBe(403);
    }
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("مشاور مشتری منتقل‌شده قطعی و قیمت نمی‌تواند، ولی ویرایش عادی می‌تواند", async () => {
    setSession(AGENT_B);
    prismaMock.deal.findUnique.mockResolvedValue(
      row({ customer: { id: "c1", name: "مشتری تست", phone: "09170000001", assignedAgentId: AGENT_B.id, stage: "NEW" } })
    );
    expect((await patch({ status: "COMPLETED" })).status).toBe(403);
    expect((await patch({ dealSalePriceToman: "9000000000" })).status).toBe(403);
    expect((await patch({ notes: "پیگیری شد" })).status).toBe(200);
  });

  it("مشاور معامله می‌تواند قطعی کند و قیمت را عوض کند", async () => {
    setSession(AGENT_A);
    prismaMock.deal.findUnique.mockResolvedValue(row());
    expect((await patch({ dealSalePriceToman: "9000000000" })).status).toBe(200);
    expect((await patch({ status: "COMPLETED" })).status).toBe(200);
  });

  it("مدیر می‌تواند لغو کند", async () => {
    setSession(OWNER);
    prismaMock.deal.findUnique.mockResolvedValue(row());
    expect((await patch({ status: "CANCELED" })).status).toBe(200);
  });
});

describe("PATCH /api/deals/[id] — محافظ هم‌زمانی", () => {
  function row(over: Record<string, unknown> = {}) {
    return {
      ...dealRow(),
      commissionToman: null, commissionPercent: null,
      sellerCommissionToman: null, sellerCommissionPercent: null,
      buyerCommissionToman: null, buyerCommissionPercent: null,
      sellerReceivedToman: null, buyerReceivedToman: null,
      sellerDiscountToman: null, buyerDiscountToman: null,
      sellerShiriniToman: null, buyerShiriniToman: null,
      discountToman: null, taxRatePct: null,
      dealSalePriceToman: BigInt(10_000_000_000),
      dealDepositToman: null, dealMonthlyRentToman: null,
      commissionPaid: false, contractAt: null, notes: null,
      customer: { id: "c1", name: "مشتری تست", phone: "09170000001", assignedAgentId: "u-a", stage: "NEW" },
      property: { id: "p1", title: "ویلای تست", dealType: "SALE", region: "تنگک", status: "ACTIVE" },
      shares: [],
      ...over,
    };
  }
  function patch(body: Record<string, unknown>) {
    return PATCH(
      new NextRequest("http://localhost/api/deals/d1", { method: "PATCH", body: JSON.stringify(body) }),
      { params: Promise.resolve({ id: "d1" }) }
    );
  }
  beforeEach(() => {
    vi.clearAllMocks();
    setSession(OWNER);
    prismaMock.deal.findUnique.mockResolvedValue(row());
    (prismaMock.deal as Record<string, unknown>).findFirst = vi.fn(async () => null);
  });

  it("نسخه دیده‌شده قدیمی است: ذخیره متوقف و مقدار تازه برمی‌گردد", async () => {
    const res = await patch({ notes: "x", expectedUpdatedAt: "2026-12-17T09:00:00.000Z" });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("CONFLICT");
    expect(body.current.id).toBe("d1");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("نهایی‌کردن هم‌زمان دوم: به‌روزرسانی شرطی صفر و تعارض ۴۰۹، بدون اثر جانبی", async () => {
    const propertyUpdate = vi.fn();
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        deal: { updateMany: vi.fn(async () => ({ count: 0 })), findFirst: vi.fn(async () => null) },
        dealShare: { deleteMany: vi.fn(), createMany: vi.fn() },
        property: { update: propertyUpdate },
        customer: { update: vi.fn() },
      })
    );
    prismaMock.deal.findUnique
      .mockResolvedValueOnce(row())
      .mockResolvedValueOnce(row({ status: "COMPLETED" }));
    const res = await patch({ status: "COMPLETED", expectedUpdatedAt: "2026-12-17T10:00:00.000Z" });
    expect(res.status).toBe(409);
    expect((await res.json()).current.status).toBe("COMPLETED");
    expect(propertyUpdate).not.toHaveBeenCalled();
  });
});
