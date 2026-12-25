"use client";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * چک‌باکس برای انتخاب داخل فرم؛ تا «ذخیره» زده نشود اعمال نمی‌شود.
 * (تاگل فقط برای روشن/خاموش فوری است — قانون بهزاد ۲۰۲۶-۱۲-۲۵.)
 * ورودی واقعی checkbox است تا معنای درست برای صفحه‌خوان و کیبورد داشته باشد.
 * کلیک روی خودش به ردیف والد نمی‌رسد تا ردیفِ کلیک‌خور دوبار تغییر ندهد.
 * رنگ‌ها از توکن‌های تم‌اند تا در روشن و تاریک هر دو خوانا بماند.
 */
export function Checkbox({
  checked,
  onChange,
  disabled,
  label,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center", className)}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChange(e.target.checked)}
        className={cn(
          "peer h-6 w-6 shrink-0 cursor-pointer appearance-none rounded-[6px] border-2 border-[var(--ink-3)] bg-[var(--paper)] transition-colors duration-150",
          "checked:border-[var(--sea)] checked:bg-[var(--sea)]",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pomegranate)]",
          disabled && "cursor-not-allowed opacity-50"
        )}
      />
      <Check
        aria-hidden
        strokeWidth={3.5}
        className="pointer-events-none absolute inset-0 m-auto h-4 w-4 text-white opacity-0 transition-opacity duration-150 peer-checked:opacity-100"
      />
    </span>
  );
}
