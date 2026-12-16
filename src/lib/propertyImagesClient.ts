import { apiFetch, errorMessage } from "./api";
import { toFaDigits } from "./utils";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_FILE_BYTES,
  MAX_PROPERTY_IMAGES,
} from "./propertyImages";

/** اعتبارسنجی سمت کلاینت — همان قوانین سرور، برای پیام سریع قبل از آپلود. */
export function validateClientImageFiles(files: File[], existingCount: number): string | null {
  if (files.length === 0) return "عکسی انتخاب نشده است";
  if (existingCount + files.length > MAX_PROPERTY_IMAGES) {
    return `هر فایل حداکثر ${toFaDigits(String(MAX_PROPERTY_IMAGES))} عکس می‌تواند داشته باشد`;
  }
  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
      return "فقط عکس با فرمت JPEG، PNG یا WebP مجاز است";
    }
    if (file.size === 0) return "یک فایل خالی است";
    if (file.size > MAX_IMAGE_FILE_BYTES) return "حجم هر عکس حداکثر ۱۰ مگابایت است";
  }
  return null;
}

/** آپلود دسته‌ای عکس برای یک فایل؛ لیست تازه images را برمی‌گرداند. */
export async function uploadPropertyImages(propertyId: string, files: File[]): Promise<string[]> {
  const form = new FormData();
  for (const file of files) form.append("images", file);
  try {
    const res = await apiFetch(`/api/properties/${propertyId}/images`, {
      method: "POST",
      body: form,
    });
    const data = (await res.json().catch(() => null)) as { images?: string[] } | null;
    if (!data || !Array.isArray(data.images)) throw new Error("پاسخ سرور معتبر نیست");
    return data.images;
  } catch (e) {
    throw new Error(errorMessage(e));
  }
}

/** حذف یک عکس؛ لیست تازه images را برمی‌گرداند. */
export async function deletePropertyImage(propertyId: string, filename: string): Promise<string[]> {
  const res = await apiFetch(`/api/properties/${propertyId}/images/${encodeURIComponent(filename)}`, {
    method: "DELETE",
  });
  const data = (await res.json().catch(() => null)) as { images?: string[] } | null;
  if (!data || !Array.isArray(data.images)) throw new Error("پاسخ سرور معتبر نیست");
  return data.images;
}
