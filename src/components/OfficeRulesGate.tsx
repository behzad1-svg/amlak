"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ScrollText, Check } from "lucide-react";
import { OFFICE_RULES, OFFICE_RULES_INTRO, isScrolledToBottom, scrollProgress } from "@/lib/officeRules";
import { toFaDigits } from "@/lib/utils";

// دروازهٔ قوانین دفتر — فقط اولین ورود هر کاربر. تمام‌صفحه و بدون دکمهٔ بستن؛
// تا وقتی متن تا ته اسکرول نشود، تیک و دکمهٔ تأیید فعال نمی‌شوند. تأیید سمت
// سرور روی کاربر ثبت می‌شود تا روی هیچ دستگاهی دوباره نشان داده نشود.
const PROGRESS_WIDTHS = [
  "w-0", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-[50%]",
  "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full",
];

export function OfficeRulesGate({ userName }: { userName?: string }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [reachedBottom, setReachedBottom] = useState(false);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // اگر متن روی صفحهٔ بزرگ بدون اسکرول جا شد، همان اول ته متن حساب است.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && isScrolledToBottom(el.scrollTop, el.clientHeight, el.scrollHeight)) {
      setReachedBottom(true);
      setProgress(1);
    }
  }, []);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    setProgress(scrollProgress(el.scrollTop, el.clientHeight, el.scrollHeight));
    if (isScrolledToBottom(el.scrollTop, el.clientHeight, el.scrollHeight)) {
      setReachedBottom(true);
    }
  }

  async function confirm() {
    if (!reachedBottom || !checked || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/rules-accept", { method: "POST" });
      if (!res.ok) throw new Error("failed");
      router.refresh();
    } catch {
      setError("ثبت تأیید انجام نشد؛ اینترنت را چک کنید و دوباره بزنید.");
      setSaving(false);
    }
  }

  const percent = Math.round(progress * 100);
  const widthClass = PROGRESS_WIDTHS[Math.min(10, Math.round(progress * 10))];

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[var(--paper)]" role="dialog" aria-modal="true" aria-label="مجموعه قوانین املاک ساج">
      <header className="border-b border-[var(--line)] bg-white px-4 pb-3 pt-[calc(12px+env(safe-area-inset-top,0px))]">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--sea)] text-white">
            <ScrollText size={20} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[16px] font-bold text-[var(--ink)]">مجموعه قوانین املاک ساج</h1>
            <p className="text-[12.5px] text-[var(--ink-3)]">
              {userName ? `${userName}، ` : ""}قبل از شروع کار، قوانین دفتر را تا آخر بخوانید و تأیید کنید. این صفحه فقط یک بار نشان داده می‌شود.
            </p>
          </div>
        </div>
        <div className="mx-auto mt-3 w-full max-w-2xl">
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--paper-3)]">
            <div className={`h-full rounded-full bg-[var(--sea)] transition-[width] duration-150 ${widthClass}`} />
          </div>
          <p className="mt-1 text-[11.5px] text-[var(--ink-3)]">
            {reachedBottom ? "به پایان قوانین رسیدید ✓" : `خوانده‌شده: ${toFaDigits(String(percent))}٪ — تا پایان متن اسکرول کنید`}
          </p>
        </div>
      </header>

      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto w-full max-w-2xl rounded-[16px] border border-[var(--line)] bg-white p-4 sm:p-6">
          <p className="text-[13.5px] leading-7 text-[var(--ink-2)]">
            <span className="font-bold text-[var(--ink)]">مقدمه — </span>
            {OFFICE_RULES_INTRO}
          </p>
          {OFFICE_RULES.map((section, i) => (
            <section key={section.title} className="mt-6">
              <h2 className="text-[15px] font-bold text-[var(--ink)]">
                {toFaDigits(String(i + 1))}. {section.title}
              </h2>
              <ul className="mt-2 space-y-1.5">
                {section.items.map((item) => (
                  <li key={item} className="flex gap-2 text-[13.5px] leading-7 text-[var(--ink-2)]">
                    <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sea)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="mt-8 border-t border-[var(--line)] pt-4 text-center text-[12.5px] text-[var(--ink-3)]">
            پایان مجموعه قوانین املاک ساج
          </p>
        </div>
      </div>

      <footer className="border-t border-[var(--line)] bg-white px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3">
        <div className="mx-auto w-full max-w-2xl">
          <label className={`flex items-start gap-2.5 text-[13.5px] leading-6 ${reachedBottom ? "text-[var(--ink)]" : "text-[var(--ink-3)]"}`}>
            <input
              type="checkbox"
              checked={checked}
              disabled={!reachedBottom}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 accent-[#145E5E]"
            />
            <span>قوانین دفتر را کامل خواندم و رعایت آن‌ها را می‌پذیرم.</span>
          </label>
          {error && <p className="mt-2 text-[12.5px] font-medium text-[#C0392B]">{error}</p>}
          <button
            type="button"
            onClick={confirm}
            disabled={!reachedBottom || !checked || saving}
            className="spring-press mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--sea)] px-6 py-3 text-[15px] font-bold text-white hover:bg-[#0F4A4A] disabled:pointer-events-none disabled:opacity-40"
          >
            <Check size={18} />
            {saving ? "در حال ثبت…" : "قوانین را خواندم و تأیید می‌کنم"}
          </button>
          {!reachedBottom && (
            <p className="mt-2 text-center text-[12px] text-[var(--ink-3)]">دکمهٔ تأیید بعد از خواندن تا پایان متن فعال می‌شود.</p>
          )}
        </div>
      </footer>
    </div>
  );
}
