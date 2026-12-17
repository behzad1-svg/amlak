// مرحله ۴ — سطل عمومی مسیرهای سنگین: استفاده عادی رد نمی‌شود،
// عبور از سقف ۴۲۹ فارسی می‌گیرد و سطل هر کاربر جداست.
import { describe, it, expect, vi } from "vitest";

const consumeMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rateLimitDb", () => ({ consumeRateLimitDb: consumeMock }));

import { API_RATE_LIMITS, apiRateLimitKey, enforceApiRateLimit } from "./apiRateLimit";

describe("api rate limit buckets", () => {
  it("keys are per bucket and per user", () => {
    expect(apiRateLimitKey("admin-export", "u1")).toBe("api:admin-export:u1");
    expect(apiRateLimitKey("admin-export", "u1")).not.toBe(apiRateLimitKey("admin-export", "u2"));
    expect(apiRateLimitKey("admin-export", "u1")).not.toBe(apiRateLimitKey("admin-backup", "u1"));
  });

  it("normal use passes and consumes one unit of the right bucket", async () => {
    consumeMock.mockResolvedValue({ allowed: true, count: 1, retryAfterSeconds: 3600 });
    const res = await enforceApiRateLimit("customer-search", "u1");
    expect(res).toBeNull();
    expect(consumeMock).toHaveBeenCalledWith(
      "api:customer-search:u1",
      API_RATE_LIMITS["customer-search"].limit,
      API_RATE_LIMITS["customer-search"].windowMs,
    );
    // سقف جست‌وجو آن‌قدر بالاست که تایپ عادی دفتر به آن نرسد
    expect(API_RATE_LIMITS["customer-search"].limit).toBeGreaterThanOrEqual(600);
  });

  it("over the limit returns 429 with a Persian message and Retry-After", async () => {
    consumeMock.mockResolvedValue({ allowed: false, count: 11, retryAfterSeconds: 900 });
    const res = await enforceApiRateLimit("admin-export", "u1");
    expect(res?.status).toBe(429);
    expect(res?.headers.get("Retry-After")).toBe("900");
    const body = await res?.json();
    expect(body.error).toContain("دقیقه دیگر");
    expect(body.retryAfterSeconds).toBe(900);
  });
});
