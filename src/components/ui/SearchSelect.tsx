"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { filterSearchOptions } from "@/lib/optionSearch";
import { toFaDigits } from "@/lib/utils";
import { convertEventDigitsToFa } from "./Input";

export type SearchOption = { id: string; label: string; sub?: string };

export function SearchSelect({
  value,
  onChange,
  options,
  placeholder = "جستجو و انتخاب...",
  label,
  required,
  emptyText = "موردی یافت نشد",
  disabled,
  id,
  onSearchChange,
}: {
  value: string;
  onChange: (id: string) => void;
  options: SearchOption[];
  // وقتی داده شود، تایپ در جعبهٔ جستجوی داخلی، جستجوی سمت سرور را راه می‌اندازد
  // (فیلتر سمت کاربر دیگر لازم نیست چون سرور فیلتر کرده است)
  onSearchChange?: (q: string) => void;
  placeholder?: string;
  label?: string;
  required?: boolean;
  emptyText?: string;
  disabled?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  // نقد ۱۰ — ناوبری با صفحه‌کلید: ArrowUp/ArrowDown روی گزینه‌ها، Enter انتخاب
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const autoId = useId();
  const fieldId = id ?? autoId;
  const listId = `${fieldId}-list`;

  const selected = options.find((o) => o.id === value);

  const filtered = useMemo(() => {
    // جستجوی سمت سرور: گزینه‌ها از قبل فیلترشده‌اند؛ فیلتر دوبارهٔ کاربر فقط
    // موقع تأخیر واکشی، «موردی یافت نشد» اشتباه نشان می‌داد
    if (onSearchChange) return options;
    // فیلتر سمت کاربر با نرمال‌سازی فارسی/عربی و ارقام (ي/ك، ۰-۹)
    return filterSearchOptions(options, q);
  }, [options, q, onSearchChange]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function choose(o: SearchOption) {
    onChange(o.id);
    setQ("");
    setOpen(false);
  }

  function onInputKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(filtered.length - 1, h + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(0, h - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[highlight] ?? filtered[0];
      if (target) choose(target);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      {label && (
        <label htmlFor={fieldId} className="text-[12.5px] font-medium text-[var(--ink-2)]">
          {label}
          {required ? " *" : ""}
        </label>
      )}
      <button
        type="button"
        id={fieldId}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        aria-label={label ?? placeholder}
        disabled={disabled}
        onClick={() => {
          setOpen((v) => !v);
          setTimeout(() => inputRef.current?.focus(), 0);
        }}
        className={`mt-1 w-full rounded-[12px] border border-[var(--line)] bg-white px-3 py-2.5 text-right text-[13.5px] outline-none transition-colors focus:border-[var(--pomegranate)] focus:ring-2 focus:ring-[var(--pomegranate-soft)] disabled:opacity-50 ${
          selected ? "text-[var(--ink)]" : "text-[var(--ink-3)]"
        }`}
      >
        <span className="block truncate">
          {selected ? selected.label : placeholder}
        </span>
        {selected?.sub && (
          <span className="mt-0.5 block truncate text-[11px] text-[var(--ink-3)]" dir="ltr">
            {toFaDigits(selected.sub)}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute z-40 mt-1 w-full rounded-[12px] border border-[var(--line)] bg-white shadow-lg dropdown-panel">
          <div className="border-b border-[var(--line)] p-2">
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => {
                setQ(convertEventDigitsToFa(e.target));
                setHighlight(0);
                onSearchChange?.(e.target.value);
              }}
              placeholder="نام یا شماره را بنویسید..."
              aria-label="جستجو در گزینه‌ها"
              className="w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[13px] outline-none focus:border-[var(--pomegranate)]"
              onKeyDown={onInputKeyDown}
            />
          </div>
          <ul id={listId} role="listbox" aria-label={label ?? "گزینه‌ها"} className="max-h-56 overflow-y-auto p-1">
            {filtered.length === 0 && (
              <li className="px-3 py-3 text-center text-[12px] text-[var(--ink-3)]">{emptyText}</li>
            )}
            {filtered.map((o, i) => {
              const active = o.id === value;
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    role="option"
                    id={`${listId}-opt-${o.id}`}
                    aria-selected={active}
                    onClick={() => choose(o)}
                    onMouseEnter={() => setHighlight(i)}
                    className={`w-full rounded-[8px] px-3 py-2 text-right text-[13px] hover:bg-[var(--paper-2)] ${
                      active ? "bg-[var(--paper-2)] font-bold" : ""
                    } ${i === highlight ? "ring-1 ring-[var(--pomegranate)]" : ""}`}
                  >
                    <span className="block truncate">{o.label}</span>
                    {o.sub && (
                      <span className="mt-0.5 block truncate text-[11px] text-[var(--ink-3)]" dir="ltr">
                        {toFaDigits(o.sub)}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {value && (
            <div className="border-t border-[var(--line)] p-1">
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setQ("");
                  setOpen(false);
                }}
                className="w-full rounded-[8px] px-3 py-1.5 text-right text-[12px] text-[var(--ink-3)] hover:bg-red-50 hover:text-red-600"
              >
                پاک کردن انتخاب
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
