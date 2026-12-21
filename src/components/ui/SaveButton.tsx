"use client";
import { Button } from "./Button";
import { cn } from "@/lib/utils";

/**
 * دکمه ذخیره با مورف حالت: آماده ← در حال ذخیره ← تیک موفقیت.
 * رنگ و شعاع گوشه با اسپرینگ ملایم عوض می‌شود تا کاربر تغییر حالت را ببیند.
 */
export function SaveButton({
  state,
  idleLabel,
  onClick,
  className,
  type = "button",
  successLabel = "✓ ذخیره شد",
}: {
  state: "idle" | "saving" | "success";
  idleLabel: string;
  onClick?: () => void;
  className?: string;
  type?: "button" | "submit";
  successLabel?: string;
}) {
  return (
    <Button
      type={type}
      onClick={onClick}
      disabled={state !== "idle"}
      aria-live="polite"
      className={cn(
        "morph-state min-w-36",
        state === "success" && "!bg-emerald-600 hover:!bg-emerald-600 !rounded-full scale-[1.03] disabled:!opacity-100",
        className
      )}
    >
      {state === "saving" ? (
        "در حال ذخیره…"
      ) : state === "success" ? (
        <span className="success-pop inline-flex items-center gap-1.5">{successLabel}</span>
      ) : (
        idleLabel
      )}
    </Button>
  );
}
