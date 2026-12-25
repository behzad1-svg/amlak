// عکس فایل ملک: اعتبارسنجی، نام فایل امن و مسیرها — بدون sharp و بدون دیسک.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { join } from "node:path";
import {
  MAX_PROPERTY_IMAGES,
  filenameFromUrl,
  imageUrlFor,
  isSafeImageFilename,
  propertyImagesDir,
  uploadsRootDir,
  validateImageUpload,
} from "./propertyImages";

describe("isSafeImageFilename", () => {
  it("نام ساخته‌شده سرور معتبر است", () => {
    expect(isSafeImageFilename("a1b2c3d4-ef56-7890-abcd-ef1234567890.jpg")).toBe(true);
    expect(isSafeImageFilename("photo_1-2.jpg")).toBe(true);
  });

  it("traversal و پسوند دیگر رد می‌شود", () => {
    expect(isSafeImageFilename("../secret.jpg")).toBe(false);
    expect(isSafeImageFilename("/etc/passwd")).toBe(false);
    expect(isSafeImageFilename("photo.png")).toBe(false);
    expect(isSafeImageFilename("photo.jpg/")).toBe(false);
    expect(isSafeImageFilename("")).toBe(false);
    expect(isSafeImageFilename(".jpg")).toBe(false);
  });
});

describe("imageUrlFor / filenameFromUrl", () => {
  it("رفت‌وبرگشت URL و نام فایل", () => {
    const url = imageUrlFor("p-1", "abc-123.jpg");
    expect(url).toBe("/api/properties/p-1/images/abc-123.jpg");
    expect(filenameFromUrl(url, "p-1")).toBe("abc-123.jpg");
  });

  it("URL فایل دیگر یا خراب null می‌دهد", () => {
    expect(filenameFromUrl("/api/properties/p-2/images/abc-123.jpg", "p-1")).toBeNull();
    expect(filenameFromUrl("/api/properties/p-1/images/../x.jpg", "p-1")).toBeNull();
    expect(filenameFromUrl("https://example.com/a.jpg", "p-1")).toBeNull();
  });
});

describe("validateImageUpload", () => {
  const jpeg = { size: 500_000, type: "image/jpeg" };

  it("دسته معتبر قبول می‌شود", () => {
    expect(validateImageUpload([jpeg, jpeg], 0)).toBeNull();
    expect(validateImageUpload([jpeg], 9)).toBeNull();
  });

  it("بدون فایل رد می‌شود", () => {
    expect(validateImageUpload([], 0)).not.toBeNull();
  });

  it(`بیش از ${MAX_PROPERTY_IMAGES} عکس در مجموع رد می‌شود`, () => {
    expect(validateImageUpload([jpeg, jpeg], 9)).not.toBeNull();
    expect(validateImageUpload([jpeg], 10)).not.toBeNull();
  });

  it("فرمت غیرعکس رد می‌شود", () => {
    expect(validateImageUpload([{ size: 100, type: "application/pdf" }], 0)).not.toBeNull();
    expect(validateImageUpload([{ size: 100, type: "image/gif" }], 0)).not.toBeNull();
  });

  it("PNG و WebP قبول می‌شوند", () => {
    expect(validateImageUpload([{ size: 100, type: "image/png" }], 0)).toBeNull();
    expect(validateImageUpload([{ size: 100, type: "image/webp" }], 0)).toBeNull();
  });

  it("فایل بزرگ‌تر از ۱۰ مگابایت و فایل خالی رد می‌شود", () => {
    expect(validateImageUpload([{ size: 10 * 1024 * 1024 + 1, type: "image/jpeg" }], 0)).not.toBeNull();
    expect(validateImageUpload([{ size: 10 * 1024 * 1024, type: "image/jpeg" }], 0)).toBeNull();
    expect(validateImageUpload([{ size: 0, type: "image/jpeg" }], 0)).not.toBeNull();
  });
});

describe("uploadsRootDir / propertyImagesDir", () => {
  const OLD = process.env.UPLOADS_DIR;
  beforeEach(() => {
    vi.stubEnv("UPLOADS_DIR", "/tmp/saj-test-uploads");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    if (OLD !== undefined) process.env.UPLOADS_DIR = OLD;
  });

  it("ریشه از env خوانده می‌شود و پوشه فایل زیر آن است", () => {
    expect(uploadsRootDir()).toBe("/tmp/saj-test-uploads");
    // join با جداکننده همان سیستم‌عامل می‌سازد (ویندوز \\ و لینوکس /)
    expect(propertyImagesDir("p-9")).toBe(join("/tmp/saj-test-uploads", "properties", "p-9"));
  });
});
