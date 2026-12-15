// SEC-03: سطل جداگانهٔ بازیابی رمز — ششمین درخواست کد برای یک شماره در
// ۱۵ دقیقه مسدود می‌شود (سقف ۵)، در حالی که سطل لاگین همان ۵۰ می‌ماند.
// محدودکننده با پشتوانهٔ دیتابیس، وقتی جدول در دسترس نیست به حافظه
// برمی‌گردد؛ اینجا با موکِ خرابِ prisma همان مسیر حافظه تست می‌شود.
import { describe, it, expect, vi } from "vitest";
import {
  checkForgotRateLimit,
  claimResetCodeAttempt,
  forgotRateLimitKeys,
  recordForgotAttempt,
  RESET_CODE_MAX_ATTEMPTS,
} from "./passwordReset";
import { rateLimitForKey } from "./rateLimitDb";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rateLimitHit: {
      findUnique: vi.fn(async () => {
        throw new Error("no db in test");
      }),
      deleteMany: vi.fn(),
    },
    $queryRaw: vi.fn(async () => {
      throw new Error("no db in test");
    }),
  },
}));

describe("forgot-password rate limit — own 5-per-15min bucket (SEC-03)", () => {
  it("blocks the 6th forgot request for a phone within 15 minutes", async () => {
    const keys = forgotRateLimitKeys("09170000091", "1.2.3.4");
    expect(await checkForgotRateLimit(keys)).toBe(true);
    for (let i = 0; i < 5; i++) {
      expect(await recordForgotAttempt(keys)).toBe(false);
    }
    // پنج درخواست ثبت شد — ششمی مسدود است
    expect(await checkForgotRateLimit(keys)).toBe(false);
    expect(await recordForgotAttempt(keys)).toBe(true);
  });

  it("a different phone has its own bucket", async () => {
    const keysA = forgotRateLimitKeys("09170000092", "1.2.3.4");
    const keysB = forgotRateLimitKeys("09170000093", "1.2.3.4");
    for (let i = 0; i < 5; i++) {
      await recordForgotAttempt(keysA);
    }
    expect(await checkForgotRateLimit(keysA)).toBe(false);
    expect(await checkForgotRateLimit(keysB)).toBe(true);
  });

  it("the login phone-only bucket is untouched by the forgot cap", () => {
    expect(rateLimitForKey("login:phone-only:09170000091")).toBe(50);
    expect(rateLimitForKey("forgot:phone-only:09170000091")).toBe(5);
  });
});


describe("claimResetCodeAttempt — سقف تلاش اتمیک", () => {
  // دیتابیس جعلی با همان معنای updateMany شرطی پریزما: چک و افزایش در یک
  // گام اتمیک؛ درخواست‌های موازی از سقف رد نمی‌شوند.
  function fakeDb() {
    const row = { phone: "09170000099", codeHash: "hash", attempts: 0, expiresAt: new Date(Date.now() + 60000), verifiedAt: null as Date | null };
    return {
      row,
      passwordResetCode: {
        updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: { attempts: { increment: number } } }) => {
          const lt = (where.attempts as { lt: number }).lt;
          if (where.phone !== row.phone || where.codeHash !== row.codeHash) return { count: 0 };
          if (row.attempts >= lt) return { count: 0 };
          if (row.expiresAt.getTime() <= Date.now()) return { count: 0 };
          if (where.verifiedAt && !row.verifiedAt) return { count: 0 };
          row.attempts += data.attempts.increment;
          return { count: 1 };
        }),
      },
    };
  }

  it("موج موازی از سقف ۵ تلاش رد نمی‌شود", async () => {
    const db = fakeDb();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => claimResetCodeAttempt(db as never, db.row.phone, db.row.codeHash))
    );
    expect(results.filter(Boolean)).toHaveLength(RESET_CODE_MAX_ATTEMPTS);
    expect(db.row.attempts).toBe(RESET_CODE_MAX_ATTEMPTS);
  });

  it("تلاش درست در سقف مجاز است و بعد از سقف حتی ادعای تازه رد می‌شود", async () => {
    const db = fakeDb();
    for (let i = 0; i < RESET_CODE_MAX_ATTEMPTS; i++) {
      expect(await claimResetCodeAttempt(db as never, db.row.phone, db.row.codeHash)).toBe(true);
    }
    expect(await claimResetCodeAttempt(db as never, db.row.phone, db.row.codeHash)).toBe(false);
  });

  it("مرحله تنظیم رمز، کد تاییدنشده را ادعا نمی‌کند", async () => {
    const db = fakeDb();
    expect(
      await claimResetCodeAttempt(db as never, db.row.phone, db.row.codeHash, { requireVerified: true })
    ).toBe(false);
    db.row.verifiedAt = new Date();
    expect(
      await claimResetCodeAttempt(db as never, db.row.phone, db.row.codeHash, { requireVerified: true })
    ).toBe(true);
  });
});
