"use client";
import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ImagePicker } from "./ImagePicker";
import {
  deletePropertyImage,
  uploadPropertyImages,
  validateClientImageFiles,
} from "@/lib/propertyImagesClient";
import { errorMessage } from "@/lib/api";
import { MAX_PROPERTY_IMAGES } from "@/lib/propertyImages";
import { toFaDigits } from "@/lib/utils";

// گالری عکس فایل ملک + آپلود و حذف (فقط مدیر و ثبت‌کننده فایل).
export function PropertyImages({
  propertyId,
  images,
  canEdit,
  onChanged,
}: {
  propertyId: string;
  images: string[];
  canEdit: boolean;
  onChanged: (images: string[]) => void;
}) {
  const [pending, setPending] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);

  async function upload() {
    const err = validateClientImageFiles(pending, images.length);
    if (err) {
      setError(err);
      return;
    }
    setError("");
    setUploading(true);
    try {
      const next = await uploadPropertyImages(propertyId, pending);
      setPending([]);
      setMsg("عکس‌ها آپلود شد");
      setTimeout(() => setMsg(""), 3200);
      onChanged(next);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  async function remove(filename: string) {
    setDeleting(null);
    setError("");
    try {
      const next = await deletePropertyImage(propertyId, filename);
      onChanged(next);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Card>
      <h3 className="font-semibold mb-1">عکس‌های فایل</h3>
      <p className="text-[12px] text-[var(--ink-3)] mb-3">
        {images.length === 0
          ? "هنوز عکسی ثبت نشده است."
          : `${toFaDigits(String(images.length))} عکس از ${toFaDigits(String(MAX_PROPERTY_IMAGES))} عکس`}
        {" — "}
        عکس‌ها موقع آپلود به حداکثر ۱۲۰۰ پیکسل کوچک و فشرده می‌شوند.
      </p>
      {error && (
        <div className="mb-3 rounded-lg bg-[var(--pomegranate-soft)] px-3 py-2 text-sm text-[var(--pomegranate)]">{error}</div>
      )}
      {msg && (
        <div className="mb-3 rounded-lg bg-[var(--sea-soft)] px-3 py-2 text-sm text-[var(--sea)]">{msg}</div>
      )}

      {images.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((url) => {
            const filename = url.split("/").pop() ?? "";
            return (
              <div key={url} className="relative aspect-[4/3] overflow-hidden rounded-[12px] border border-[var(--line)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt="عکس ملک"
                  loading="lazy"
                  className="h-full w-full cursor-pointer object-cover"
                  onClick={() => setLightbox(url)}
                />
                {canEdit && (
                  <button
                    type="button"
                    aria-label="حذف عکس"
                    onClick={() => setDeleting(filename)}
                    className="absolute top-1 left-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canEdit && images.length < MAX_PROPERTY_IMAGES && (
        <div>
          <ImagePicker files={pending} onChange={setPending} maxFiles={MAX_PROPERTY_IMAGES - images.length} disabled={uploading} />
          {pending.length > 0 && (
            <div className="mt-3">
              <Button onClick={() => void upload()} disabled={uploading}>
                {uploading ? "در حال آپلود..." : `آپلود ${toFaDigits(String(pending.length))} عکس`}
              </Button>
            </div>
          )}
        </div>
      )}
      {canEdit && images.length >= MAX_PROPERTY_IMAGES && (
        <p className="text-[13px] text-[var(--ink-3)]">سقف ۱۰ عکس پر شده است — برای افزودن عکس تازه، اول یکی را حذف کنید.</p>
      )}

      {deleting && (
        <ConfirmDialog
          title="حذف عکس"
          message="این عکس حذف شود؟"
          confirmLabel="حذف"
          danger
          onConfirm={() => void remove(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            aria-label="بستن"
            className="absolute top-4 left-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white"
            onClick={() => setLightbox(null)}
          >
            <X size={18} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="عکس ملک" className="max-h-full max-w-full rounded-[12px] object-contain" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </Card>
  );
}
