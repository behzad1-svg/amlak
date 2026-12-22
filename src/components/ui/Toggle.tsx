"use client";
import { cn } from "@/lib/utils";

/**
 * کلید کشویی (toggle switch) برای یک تنظیم باینریِ روشن/خاموش.
 * در RTL حالت روشن = دستگیره سمت چپ، سبز روشن با تیک؛ خاموش = خاکستری
 * واضح با ضربدر. هر دو حالت در تم تاریک و روشن با یک نگاه خواناست.
 * stateText اختیاری است: برچسب متنی کنار کلید (مثل دارد/ندارد).
 */
export function Toggle({
  checked,
  onChange,
  disabled,
  label,
  className,
  stateText,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
  stateText?: [string, string];
}) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5", className)}>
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
          "pressable relative inline-flex h-7 w-[52px] shrink-0 items-center rounded-full border p-[3px] transition-colors duration-150 ease-out",
          checked
            ? "border-emerald-600 bg-emerald-500 shadow-[0_0_0_2px_rgba(16,185,129,0.35)]"
            : "border-slate-500 bg-slate-400",
          disabled && !checked && "opacity-60 pointer-events-none",
          disabled && checked && "pointer-events-none"
        )}
      >
        <span
          aria-hidden
          className={cn(
            "pointer-events-none inline-flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#fff] text-[12px] font-black leading-none shadow-[0_1px_3px_rgba(0,0,0,0.4)] transition-transform duration-[400ms] [transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)]",
            checked ? "text-emerald-600 ltr:translate-x-6 rtl:-translate-x-6" : "text-slate-500 translate-x-0"
          )}
        >
          {checked ? "✓" : "✕"}
        </span>
      </button>
      {stateText && (
        <span
          aria-hidden
          className={cn(
            "rounded-full px-2 py-0.5 text-[11px] font-bold",
            checked ? "bg-emerald-500 text-white" : "bg-slate-400 text-white"
          )}
        >
          {checked ? stateText[0] : stateText[1]}
        </span>
      )}
    </span>
  );
}
