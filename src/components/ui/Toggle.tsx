"use client";
import { cn } from "@/lib/utils";

/**
 * کلید کشویی (toggle switch) برای یک تنظیم باینریِ روشن/خاموش.
 * جای چک‌باکس، جایی که هر گزینه به‌تنهایی یک وضعیت دارد (نه انتخاب چندتایی
 * از یک مجموعه). در RTL (فارسی) حالت روشن = دستگیره سمت چپ.
 * رنگ روشن: سبز دریایی (sea)؛ خاموش: خط خنثی. در هر دو تم خواناست.
 */
export function Toggle({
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
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={cn(
        "pressable relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 ease-out",
        checked ? "bg-[var(--sea)]" : "bg-[var(--line-2)]",
        disabled && "opacity-50 pointer-events-none",
        className
      )}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none inline-block h-5 w-5 rounded-full bg-[#fff] shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform duration-[400ms] [transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)]",
          checked ? "ltr:translate-x-5 rtl:-translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}
