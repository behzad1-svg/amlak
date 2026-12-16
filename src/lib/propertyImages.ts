import path from "node:path";
import { toFaDigits } from "./utils";

// عکس‌های فایل ملک — حداکثر ۱۰ عکس برای هر فایل، هر عکس ورودی حداکثر
// ۱۰ مگابایت، فقط JPEG/PNG/WebP. موقع آپلود، عکس به حداکثر ۱۲۰۰ پیکسل
// عرض کوچک و با کیفیت ۸۰ به JPEG تبدیل می‌شود (هدف ۲۰۰ تا ۳۰۰ کیلوبایت
// برای هر عکس) و اصل عکس نگه داشته نمی‌شود.
//
// این ماژول خالص است و sharp را وارد نمی‌کند تا کلاینت هم بتواند
// ثابت‌ها و اعتبارسنجی را استفاده کند؛ پردازش در propertyImagesServer است.

export const MAX_PROPERTY_IMAGES = 10;
export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_MAX_WIDTH = 1200;
export const IMAGE_JPEG_QUALITY = 80;

/** ریشه پوشه آپلودها — روی سرور ‎/opt/saj-crm/uploads‎ است (cwd سرویس). */
export function uploadsRootDir(): string {
  return process.env.UPLOADS_DIR ?? path.join(process.cwd(), "uploads");
}

export function propertyImagesDir(propertyId: string): string {
  return path.join(uploadsRootDir(), "properties", propertyId);
}

/** مسیری که در ستون images ذخیره می‌شود و مستقیم src عکس است. */
export function imageUrlFor(propertyId: string, filename: string): string {
  return `/api/properties/${propertyId}/images/${filename}`;
}

/** نام فایل امن: فقط حروف/عدد/خط تیره/زیرخط + ‎.jpg‎ — جلوی traversal را می‌گیرد. */
export function isSafeImageFilename(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]*\.jpg$/.test(name);
}

/** از روی URL ذخیره‌شده، نام فایل را درمی‌آورد؛ اگر مال همین فایل نباشد null. */
export function filenameFromUrl(url: string, propertyId: string): string | null {
  const prefix = `/api/properties/${propertyId}/images/`;
  if (!url.startsWith(prefix)) return null;
  const name = url.slice(prefix.length);
  return isSafeImageFilename(name) ? name : null;
}

/** اعتبارسنجی دسته‌ای قبل از هر پردازش — خطا یعنی کل دسته رد می‌شود. */
export function validateImageUpload(
  files: { size: number; type: string }[],
  existingCount: number,
): string | null {
  if (files.length === 0) return "عکسی انتخاب نشده است";
  if (existingCount + files.length > MAX_PROPERTY_IMAGES) {
    return `هر فایل حداکثر ${toFaDigits(String(MAX_PROPERTY_IMAGES))} عکس می‌تواند داشته باشد`;
  }
  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
      return "فقط عکس با فرمت JPEG، PNG یا WebP مجاز است";
    }
    if (file.size === 0) return "یک فایل خالی است";
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      return "حجم هر عکس حداکثر ۱۰ مگابایت است";
    }
  }
  return null;
}
