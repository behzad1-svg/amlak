import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

// بازخورد زنده شرایط رمز (specs/microinteractions) — همان قانون موجود
// (حداقل ۱۲ کاراکتر، حرف لاتین، رقم) فقط هنگام تایپ زنده نشان داده می‌شود؛
// خود قانون و اعتبارسنجی هنگام ثبت دست نمی‌خورد.
export function passwordRulesOk(password: string) {
  return password.length >= 12 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);
}

export function PasswordRules({ password }: { password: string }) {
  const rules = [
    { ok: password.length >= 12, label: "حداقل ۱۲ کاراکتر" },
    { ok: /[A-Za-z]/.test(password), label: "حرف لاتین" },
    { ok: /[0-9]/.test(password), label: "رقم" },
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]" aria-live="polite">
      {rules.map((r) => (
        <li
          key={r.label}
          className={cn(
            "inline-flex items-center gap-1 transition-colors duration-150",
            r.ok ? "font-bold text-emerald-700" : "text-[var(--ink-3)]"
          )}
        >
          <span
            className={cn(
              "inline-flex h-4 w-4 items-center justify-center rounded-full border transition-colors duration-150",
              r.ok ? "border-emerald-600 bg-emerald-600 text-white" : "border-[var(--line-2)] text-transparent"
            )}
            aria-hidden="true"
          >
            {r.ok && <Check className="rule-check-in size-3" strokeWidth={3} />}
          </span>
          {r.label}
        </li>
      ))}
    </ul>
  );
}
