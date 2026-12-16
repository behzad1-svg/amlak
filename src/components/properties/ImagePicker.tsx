"use client";
import { useEffect, useMemo, useRef } from "react";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toFaDigits } from "@/lib/utils";

// انتخاب عکس از گوشی/کامپیوتر با پیش‌نمایش؛ فایل‌ها فقط در state نگه داشته
// می‌شوند و آپلود را والد انجام می‌دهد.
export function ImagePicker({
  files,
  onChange,
  maxFiles = 10,
  disabled = false,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  maxFiles?: number;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files],
  );

  useEffect(() => {
    return () => {
      for (const p of previews) URL.revokeObjectURL(p.url);
    };
  }, [previews]);

  function onSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith("image/"));
    e.target.value = "";
    if (picked.length === 0) return;
    const room = Math.max(0, maxFiles - files.length);
    onChange([...files, ...picked.slice(0, room)]);
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={onSelect}
        disabled={disabled}
      />
      {previews.length > 0 && (
        <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {previews.map(({ file, url }) => (
            <div key={`${file.name}-${file.size}`} className="relative aspect-square overflow-hidden rounded-[12px] border border-[var(--line)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={file.name} className="h-full w-full object-cover" />
              <button
                type="button"
                aria-label="حذف عکس"
                disabled={disabled}
                onClick={() => onChange(files.filter((f) => f !== file))}
                className="absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      <Button type="button" variant="outline" size="sm" disabled={disabled || files.length >= maxFiles} onClick={() => inputRef.current?.click()}>
        <ImagePlus size={16} />
        {files.length > 0 ? "افزودن عکس دیگر" : "انتخاب عکس"}
      </Button>
      <span className="ms-2 text-[12px] text-[var(--ink-3)]">
        حداکثر {toFaDigits(String(maxFiles))} عکس؛ هر عکس تا ۱۰ مگابایت
      </span>
    </div>
  );
}
