"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn, toEnDigits, toFaDigits, toFaDigitsInText } from "@/lib/utils";

const fieldBase =
  "min-w-0 w-full rounded-[12px] border border-[var(--line)] bg-white px-3 py-2.5 text-[13.5px] text-[var(--ink)] placeholder:text-[var(--ink-3)]/60 outline-none transition-colors focus:border-[var(--pomegranate)] focus:ring-2 focus:ring-[var(--pomegranate-soft)]";

/** رقم‌های لاتین/عربی مقدار کادر متنی را همان لحظه فارسی می‌کند و
 * مکان‌نما و انتخاب متن را سر جایش نگه می‌دارد (تبدیل هم‌طول است).
 * برای ورودی‌های خامِ بیرون از این کامپوننت هم استفاده می‌شود:
 * در onChange صدا بزن و مقدار برگشتی را به state بده. */
export function convertEventDigitsToFa<T extends HTMLInputElement | HTMLTextAreaElement>(target: T): string {
  const fa = toFaDigitsInText(target.value);
  if (fa !== target.value) {
    const start = target.selectionStart;
    const end = target.selectionEnd;
    target.value = fa;
    if (start !== null && end !== null) {
      try {
        target.setSelectionRange(start, end);
      } catch {
        // ورودی هایی که انتخاب متن ندارند
      }
    }
  }
  return target.value;
}

// نوع‌هایی که قالب لاتینشان فنی است و نباید فارسی شوند: رمز، ایمیل،
// ساعت/تاریخ مرورگر، عدد خالص مرورگر و مانند آن‌ها.
const LATIN_DIGIT_TYPES = new Set([
  "password", "email", "url", "time", "date", "datetime-local", "month",
  "week", "number", "hidden", "file", "checkbox", "radio", "color", "range",
]);

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  /** فیلد فنی با قالب لاتین (آی‌پی، مختصات، کد نوع، کد تأیید…) —
   * رقم‌هایش فارسی نمی‌شوند. پیش‌فرض: متن آزاد فارسی می‌شود. */
  keepLatinDigits?: boolean;
};

export function Input({ className, keepLatinDigits, type, value, defaultValue, placeholder, onChange, autoComplete, ...props }: InputProps) {
  const convert = !keepLatinDigits && !LATIN_DIGIT_TYPES.has(type ?? "text") && autoComplete !== "one-time-code";
  return (
    <input
      className={cn(fieldBase, className)}
      type={type}
      autoComplete={autoComplete}
      value={convert && value != null ? toFaDigitsInText(String(value)) : value}
      defaultValue={convert && defaultValue != null ? toFaDigitsInText(String(defaultValue)) : defaultValue}
      placeholder={convert && placeholder ? toFaDigitsInText(placeholder) : placeholder}
      onChange={(e) => {
        if (convert) convertEventDigitsToFa(e.target);
        onChange?.(e);
      }}
      {...props}
    />
  );
}

/** فیلد رمز با دکمه چشم برای نمایش/پنهان‌کردن رمز */
export function PasswordInput({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className={cn("relative", className)}>
      <input
        {...props}
        type={show ? "text" : "password"}
        dir="ltr"
        className={cn(fieldBase, "pr-10 text-left")}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--ink-3)] hover:text-[var(--ink)]"
        aria-label={show ? "پنهان کردن رمز" : "نمایش رمز"}
        tabIndex={-1}
      >
        {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
}
export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /** مثل Input: متن فنی لاتین دست نخورد. پیش‌فرض رقم‌ها فارسی می‌شوند. */
  keepLatinDigits?: boolean;
};

export function Textarea({ className, keepLatinDigits, value, defaultValue, placeholder, onChange, ...props }: TextareaProps) {
  const convert = !keepLatinDigits;
  return (
    <textarea
      className={cn(fieldBase, "min-h-[88px] resize-y py-3", className)}
      value={convert && value != null ? toFaDigitsInText(String(value)) : value}
      defaultValue={convert && defaultValue != null ? toFaDigitsInText(String(defaultValue)) : defaultValue}
      placeholder={convert && placeholder ? toFaDigitsInText(placeholder) : placeholder}
      onChange={(e) => {
        if (convert) convertEventDigitsToFa(e.target);
        onChange?.(e);
      }}
      {...props}
    />
  );
}
export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(fieldBase, "bg-white", className)} {...props}>{children}</select>;
}
export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-[12.5px] font-medium text-[var(--ink-2)]", className)} {...props} />;
}

/** پس از فیلتر کردن مقدار ورودی، مکان نما را به جای درستش برگردان
 * (ویرایش وسط متن نباید مکان نما را به انتها بپراند). */
function keepCaret(input: HTMLInputElement, before: string, after: string) {
  const start = input.selectionStart ?? before.length;
  const end = input.selectionEnd ?? before.length;
  const shift = (pos: number) => {
    let j = 0;
    let removed = 0;
    for (let i = 0; i < Math.min(pos, before.length); i++) {
      if (j < after.length && before[i] === after[j]) j++;
      else removed++;
    }
    return Math.max(0, pos - removed);
  };
  const newStart = shift(start);
  const newEnd = shift(end);
  input.value = after;
  try {
    input.setSelectionRange(newStart, newEnd);
  } catch {
    // ورودی هایی که انتخاب متن ندارند
  }
}

/** بعد از onChange والد (که مقدار لاتین را خوانده)، نمایش DOM را فارسی
 * کن و مکان‌نما را سر جایش نگه دار تا رندر بعدی React مقدار را عوض
 * نکند و مکان‌نما به انتها نپرد. تبدیل رقم‌به‌رقم هم‌طول است. */
function showFaDigits(input: HTMLInputElement, decimal = false) {
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const fa = toFaDigits(input.value);
  input.value = decimal ? fa.replace(".", "٫") : fa;
  if (start !== null && end !== null) {
    try {
      input.setSelectionRange(start, end);
    } catch {
      // ورودی هایی که انتخاب متن ندارند
    }
  }
}

export function PhoneInput({ className, onChange, value, placeholder, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(fieldBase, "text-right tabular-nums", className)}
      inputMode="numeric"
      dir="ltr"
      // نمایش فارسی، مقدار واقعی لاتین: والد همیشه رقم لاتین می‌گیرد
      // (onChange پایین نرمال می‌کند) و فقط رندر فارسی است.
      value={value == null ? value : toFaDigits(String(value))}
      placeholder={placeholder ? toFaDigits(placeholder) : placeholder}
      onChange={(e) => {
        // نرمال سازی پیش از برش: ارقام فارسی/عربی به لاتین تبدیل می شوند،
        // فاصله و خط تیره حذف و +98/0098 ابتدای رشته به 0 تبدیل می شود؛
        // بعد مقدار به ۱۱ رقم محدود می شود (برش مرورگر با maxLength برداشته
        // شد چون پیش از نرمال سازی برش می زد). onBeforeInput مسدودکننده
        // حذف شده چون ارقام فارسی را پیش از رسیدن به onChange بلاک می کرد.
        const converted = toEnDigits(e.target.value);
        const stripped = converted.replace(/[\s-]/g, "");
        const normalized = stripped.replace(/^(?:\+98|0098)/, "0");
        const filtered = normalized.replace(/[^0-9]/g, "").slice(0, 11);
        if (filtered !== e.target.value) {
          // keepCaret فرض می کند مقدار نهایی زیررشته ای از مقدار قبل است؛
          // جایگزینی پیش شماره (+98/0098 با 0) این فرض را می شکند، پس
          // مکان نما برای این مرحله دستی جابه جا و keepCaret فقط برای
          // فیلتر/برش (حذف خالص) به کار می رود
          const input = e.target;
          const start = input.selectionStart ?? converted.length;
          const end = input.selectionEnd ?? converted.length;
          const mapPos = (pos: number) => {
            let p = pos;
            for (let i = 0; i < Math.min(pos, converted.length); i++) {
              if (/[\s-]/.test(converted[i])) p--;
            }
            const prefix = stripped.match(/^(?:\+98|0098)/);
            if (prefix) {
              const len = prefix[0].length;
              p = p > len ? p - (len - 1) : Math.min(p, 1);
            }
            return Math.max(0, p);
          };
          input.value = normalized;
          try {
            input.setSelectionRange(mapPos(start), mapPos(end));
          } catch {
            // ورودی هایی که انتخاب متن ندارند
          }
          keepCaret(input, normalized, filtered);
        }
        onChange?.(e);
        showFaDigits(e.target);
      }}
      {...props}
    />
  );
}

export function NumberInput({ className, onChange, allowDecimal, value, placeholder, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { allowDecimal?: boolean }) {
  return (
    <input
      className={cn(fieldBase, "text-right tabular-nums", className)}
      inputMode={allowDecimal ? "decimal" : "numeric"}
      dir="ltr"
      // نمایش فارسی (ممیز ٫)، مقدار واقعی لاتین با نقطه: onChange
      // پایین هر دو را به فرم لاتین برمی‌گرداند و والد همان را می‌گیرد.
      value={value == null ? value : toFaDigits(String(value)).replace(".", "٫")}
      placeholder={placeholder ? toFaDigits(placeholder).replace(".", "٫") : placeholder}
      onChange={(e) => {
        // ارقام فارسی/عربی اول به لاتین تبدیل می‌شوند (۰٫۲۵ → 0.25)؛ ممیز فارسی ٫ و ،
        // به نقطه تبدیل می‌شود؛ حداکثر ۲ رقم اعشار
        const converted = toEnDigits(e.target.value);
        let filtered = converted;
        if (allowDecimal) {
          filtered = filtered.replace(/٫|،/g, ".").replace(/[^0-9.]/g, "");
          const dot = filtered.indexOf(".");
          if (dot !== -1) filtered = filtered.slice(0, dot + 1) + filtered.slice(dot + 1).replace(/\./g, "").slice(0, 2);
        } else {
          filtered = filtered.replace(/[^0-9]/g, "");
        }
        if (filtered !== e.target.value) keepCaret(e.target, converted, filtered);
        onChange?.(e);
        showFaDigits(e.target, allowDecimal);
      }}
      {...props}
    />
  );
}
