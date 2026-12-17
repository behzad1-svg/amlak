// مرحله ۴ سخت‌سازی — صفحه‌بندی و نشانهٔ برش لیست‌ها.
// هیچ لیستی بی‌سقف برنمی‌گردد و برش هم بی‌صدا نیست: پاسخ‌های آرایه‌ای
// هدر X-Total-Count و در صورت برش X-Truncated می‌گیرند و پاسخ‌های
// شیئی فیلدهای total/truncated دارند.

export function parsePageParams(
  searchParams: URLSearchParams,
  defaultLimit: number,
  maxLimit: number,
): { page: number; limit: number; skip: number } {
  const rawPage = parseInt(searchParams.get("page") ?? "1", 10);
  const rawLimit = parseInt(searchParams.get("limit") ?? String(defaultLimit), 10);
  const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(maxLimit, Math.max(1, rawLimit))
    : defaultLimit;
  return { page, limit, skip: (page - 1) * limit };
}

/** هدرهای نشانهٔ برش برای پاسخ‌های آرایه‌ای (سازگار با مصرف‌کنندهٔ فعلی). */
export function listHeaders(total: number, returned: number, skip = 0): Record<string, string> {
  return {
    "X-Total-Count": String(total),
    ...(skip + returned < total ? { "X-Truncated": "true" } : {}),
  };
}

export function isTruncated(total: number, returned: number, skip = 0): boolean {
  return skip + returned < total;
}
