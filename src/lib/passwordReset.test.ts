// SEC-03: سطل جداگانهٔ بازیابی رمز — ششمین درخواست کد برای یک شماره در
// ۱۵ دقیقه مسدود می‌شود (سقف ۵)، در حالی که سطل لاگین همان ۵۰ می‌ماند.
// محدودکننده با پشتوانهٔ دیتابیس، وقتی جدول در دسترس نیست به حافظه
// برمی‌گردد؛ اینجا با موکِ خرابِ prisma همان مسیر حافظه تست می‌شود.
import { describe, it, expect, vi } from "vitest";
import {
  checkForgotRateLimit,
  forgotRateLimitKeys,
  recordForgotAttempt,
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
