"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// ریزتعامل «نگه‌دار برای تأیید» (specs/microinteractions) — جایگزین window.confirm
// برای حذف حساس: کلیک ساده کاری نمی‌کند؛ نگه‌داشتن کامل (۱٫۲ ثانیه) تأیید است و
// رهاکردن زودهنگام یعنی لغو. نوار پیشرفت با کلاس CSS و transform پر می‌شود
// (CSP استایل inline را حذف می‌کند). کیبورد: نگه‌داشتن Enter/Space هم کار می‌کند.
const HOLD_MS = 1200;

export function HoldToConfirm({
  label,
  holdLabel,
  onConfirm,
  className,
  disabled,
  ariaLabel,
}: {
  /** متن دکمه در حالت عادی، مثلاً «حذف» */
  label: string;
  /** متن هنگام نگه‌داشتن؛ پیش‌فرض «نگه دار…» */
  holdLabel?: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);

  function clearTimer() {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }

  function start() {
    if (disabled || holding) return;
    fired.current = false;
    setHolding(true);
    clearTimer();
    timer.current = setTimeout(() => {
      fired.current = true;
      setHolding(false);
      onConfirm();
    }, HOLD_MS);
  }

  function cancel() {
    clearTimer();
    setHolding(false);
  }

  useEffect(() => clearTimer, []);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel ?? `${label} — برای تأیید نگه دارید`}
      title="برای تأیید نگه دارید"
      className={cn(
        "relative overflow-hidden pressable select-none touch-none disabled:opacity-50 disabled:pointer-events-none",
        className
      )}
      onPointerDown={(e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter" || e.key === " ") cancel();
      }}
      onBlur={cancel}
      onClick={(e) => {
        // کلیک ساده (بدون نگه‌داشتن کامل) هرگز تأیید نیست
        e.preventDefault();
      }}
    >
      <span
        aria-hidden="true"
        className={cn("hold-progress absolute inset-0 bg-red-100", holding && "holding")}
      />
      <span className="relative">{holding ? (holdLabel ?? "نگه دار…") : label}</span>
    </button>
  );
}
