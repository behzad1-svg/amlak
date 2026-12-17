import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

// کلیدهایی که مقدارشان هرگز در Audit ذخیره نمی‌شود (در هر عمقی از آبجکت).
const SENSITIVE_FIELDS = new Set([
  "password", "passwordhash", "tokenhash", "owner", "phone", "mobile",
  "shaba", "sheba", "iban", "cardnumber", "card", "nationalid", "nationalcode",
]);

function sanitizeValue(value: Record<string, unknown> | null): string | null {
  if (!value) return null;
  // پاک‌سازی عمیق: فیلدهای حساس در هر عمقی از آبجکت حذف می‌شوند، نه فقط سطح اول
  const deep = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(deep);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        if (SENSITIVE_FIELDS.has(k.toLowerCase())) continue;
        out[k] = deep(val);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(deep(value), (_key, val) =>
    typeof val === "bigint" ? val.toString() : val
  );
}

export async function createAuditLog(params: {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  ipAddress?: string;
  /** کلاینت تراکنش — اگر پاس داده شود، لاگ داخل همان تراکنش نوشته می شود. */
  client?: Prisma.TransactionClient;
}) {
  try {
    await (params.client ?? prisma).auditLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        oldValue: sanitizeValue(params.oldValue as Record<string, unknown> | null),
        newValue: sanitizeValue(params.newValue as Record<string, unknown> | null),
        ipAddress: params.ipAddress,
      },
    });
  } catch (e) {
    // داخل تراکنش: شکست Audit باید کل عملیات حساس را برگرداند تا هیچ
    // تغییری بی‌رد ثبت نشود. بیرون تراکنش عملیات اصلی نمی‌شکند ولی خطا
    // با صدای بلند در لاگ سرور می‌ماند، نه بی‌صدا.
    console.error("[audit] createAuditLog failed:", e instanceof Error ? e.message : e);
    if (params.client) throw e;
  }
}

/** تلفن برای Audit فقط با چهار رقم آخر می‌ماند؛ شماره کامل ذخیره نمی‌شود. */
export function maskPhoneForAudit(phone: unknown): string | null {
  if (typeof phone !== "string" || !phone) return null;
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 4 ? `***${digits.slice(-4)}` : "***";
}

/**
 * اختلاف فیلدهای حساس دو رکورد برای Audit: فقط فیلدهای عوض‌شده با مقدار
 * قبلی/جدید. BigInt و Date به رشته تبدیل می‌شوند و فیلد phone ماسک می‌شود.
 */
export function diffSensitiveFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: readonly string[]
): { oldValue: Record<string, unknown>; newValue: Record<string, unknown>; changedFields: string[] } {
  const norm = (field: string, v: unknown): unknown => {
    if (field === "phone") return maskPhoneForAudit(v);
    if (typeof v === "bigint") return v.toString();
    if (v instanceof Date) return v.toISOString();
    return v ?? null;
  };
  const oldValue: Record<string, unknown> = {};
  const newValue: Record<string, unknown> = {};
  const changedFields: string[] = [];
  for (const f of fields) {
    const o = norm(f, before[f]);
    const n = norm(f, after[f]);
    // تشخیص تغییر با مقدار خام است (تلفن با چهار رقم آخر یکسان هم تغییر است)؛
    // فقط چیزی که ذخیره می‌شود ماسک‌شده است.
    const rawChanged = String(before[f] ?? "") !== String(after[f] ?? "");
    if (rawChanged) {
      changedFields.push(f);
      oldValue[f === "phone" ? "phoneMasked" : f] = o;
      newValue[f === "phone" ? "phoneMasked" : f] = n;
    }
  }
  newValue.changedFields = changedFields;
  return { oldValue, newValue, changedFields };
}
