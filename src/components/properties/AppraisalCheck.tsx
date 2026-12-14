"use client";
import { useState } from "react";
import { formatDate } from "@/lib/utils";
import { apiFetch, errorMessage } from "@/lib/api";
import { Toggle } from "@/components/ui/Toggle";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

/** فقط کلید «کارشناسی» — بدون توضیح اضافه. وقتی روشن شد برای همیشه قفل است:
 * هیچ‌کس — حتی مدیر — نمی‌تواند خاموشش کند (قانون بهزاد ۲۰۲۶-۱۲-۱۴). */
export function AppraisalCheck({
  propertyId,
  isAppraised,
  appraisedByName,
  appraisedAt,
  onChanged,
}: {
  propertyId: string;
  isAppraised: boolean;
  appraisedByName?: string | null;
  appraisedAt?: string | null;
  onChanged?: () => void;
}) {
  const [on, setOn] = useState(!!isAppraised);
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState<{ name: string; at: string | null } | null>(
    isAppraised && appraisedByName
      ? { name: appraisedByName, at: appraisedAt ?? null }
      : null
  );
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  function toggle() {
    if (busy) return;
    if (on) {
      setError("تیک کارشناسی قابل خاموش‌کردن نیست");
      return;
    }
    // روشن‌کردن برگشت‌ناپذیر است؛ اول تأیید بگیر تا کلیک اشتباهی قفل نشود.
    setError("");
    setConfirming(true);
  }

  async function confirmOn() {
    setConfirming(false);
    const next = true;
    setBusy(true);
    setError("");
    try {
      const j = await apiFetch(`/api/properties/${propertyId}/appraise`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appraised: next }),
      }).then((r) => r.json());
      setOn(next);
      setWho(
        next
          ? { name: j?.appraisedBy?.name || "", at: j?.appraisedAt || null }
          : null
      );
      onChanged?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span onClick={() => void toggle()} title={on ? "تیک کارشناسی قابل خاموش‌کردن نیست" : undefined} className={`flex select-none items-center gap-2 text-[13px] font-medium ${on ? "cursor-not-allowed" : "cursor-pointer"} ${busy ? "opacity-60" : ""}`}>
        <Toggle checked={on} onChange={() => void toggle()} disabled={busy || on} label="کارشناسی" />
        کارشناسی
      </span>
      {on && who?.name && (
        <span className="text-[12px] text-[var(--ink-3)]">
          {who.name}{who.at ? ` · ${formatDate(who.at)}` : ""}
        </span>
      )}
      {error && <span className="text-[12px] text-red-600">{error}</span>}
      {confirming && (
        <ConfirmDialog
          title="تیک کارشناسی زده شود؟"
          message="بعد از زدن تیک، هیچ‌کس — حتی مدیر — نمی‌تواند خاموشش کند."
          confirmLabel="بله، کارشناسی شد"
          busy={busy}
          onConfirm={() => void confirmOn()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
