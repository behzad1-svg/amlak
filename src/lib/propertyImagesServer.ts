import sharp from "sharp";
import { IMAGE_JPEG_QUALITY, IMAGE_MAX_WIDTH } from "./propertyImages";

// فقط سرور — sharp ماژول بومی است و هرگز نباید به باندل کلاینت برود.

/** کوچک‌سازی + فشرده‌سازی سرورساید: حداکثر ۱۲۰۰ پیکسل عرض، JPEG با کیفیت ۸۰. */
export async function processImageBuffer(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({ width: IMAGE_MAX_WIDTH, withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: IMAGE_JPEG_QUALITY })
    .toBuffer();
}
