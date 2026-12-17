// Audit قرارداد: فقط فرادادهٔ امن ثبت می‌شود، نه مقدارهای فرم.
//
// دادهٔ فرم قرارداد (Contract.data) آرایه‌ای موقعیتی از مقدار ورودی‌هاست
// ({ values: [{ v, c }] }) و نام فیلد ندارد؛ جای هر مقدار با تعداد طرف‌ها
// جابه‌جا می‌شود. پس سمت سرور نمی‌شود فهمید کدام خانه شبا، شماره کارت،
// تلفن یا مبلغ است. ذخیرهٔ خام آن در Audit یعنی ذخیرهٔ احتمالی شبا/کارت/
// تلفن کامل طرف‌ها — ممنوع. به‌جای آن: نوع، نام طرف‌ها، ارجاع مشتری/ملک،
// تاریخ پایان اجاره، تعداد طرف‌ها و تعداد خانه‌های پرشده ثبت می‌شود و
// هنگام ویرایش، تعداد خانه‌های فرم که مقدارشان عوض شده (بدون خود مقدار).

export type ContractAuditSource = {
  kind: string;
  data: unknown;
  partyAName: string | null;
  partyBName: string | null;
  customerAId: string | null;
  customerBId: string | null;
  propertyId: string | null;
  rentEndAt: Date | null;
  archivedAt?: Date | null;
  archivedById?: string | null;
  deletedAt?: Date | null;
  deletedById?: string | null;
};

type FormValue = { v?: unknown; c?: unknown };

function formValues(data: unknown): FormValue[] {
  if (!data || typeof data !== "object") return [];
  const values = (data as { values?: unknown }).values;
  return Array.isArray(values) ? (values as FormValue[]) : [];
}

function partyCount(data: unknown, key: "countA" | "countB"): number | null {
  if (!data || typeof data !== "object") return null;
  const n = (data as Record<string, unknown>)[key];
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

export function contractAuditSnapshot(c: ContractAuditSource): Record<string, unknown> {
  const values = formValues(c.data);
  return {
    kind: c.kind,
    partyAName: c.partyAName,
    partyBName: c.partyBName,
    customerAId: c.customerAId,
    customerBId: c.customerBId,
    propertyId: c.propertyId,
    rentEndAt: c.rentEndAt ? c.rentEndAt.toISOString() : null,
    partyCountA: partyCount(c.data, "countA"),
    partyCountB: partyCount(c.data, "countB"),
    filledFieldCount: values.filter((x) => x && (x.v || x.c)).length,
    archivedAt: c.archivedAt ? c.archivedAt.toISOString() : null,
    archivedById: c.archivedById ?? null,
    deletedAt: c.deletedAt ? c.deletedAt.toISOString() : null,
    deletedById: c.deletedById ?? null,
  };
}

/** تعداد خانه‌های فرم که مقدار یا تیکشان عوض شده — بدون ذخیرهٔ خود مقدارها. */
export function contractFormChangedCount(before: unknown, after: unknown): number {
  const a = formValues(before);
  const b = formValues(after);
  const len = Math.max(a.length, b.length);
  let changed = 0;
  for (let i = 0; i < len; i++) {
    const av = a[i]?.v ?? "";
    const bv = b[i]?.v ?? "";
    const ac = Boolean(a[i]?.c);
    const bc = Boolean(b[i]?.c);
    if (av !== bv || ac !== bc) changed++;
  }
  return changed;
}

const SNAPSHOT_FIELDS = [
  "kind",
  "partyAName",
  "partyBName",
  "customerAId",
  "customerBId",
  "propertyId",
  "rentEndAt",
  "partyCountA",
  "partyCountB",
  "filledFieldCount",
] as const;

/**
 * اختلاف فرادادهٔ قرارداد برای Audit ویرایش: فقط فیلدهای عوض‌شده با
 * مقدار قبلی/جدید، به‌علاوهٔ شمار خانه‌های فرمِ عوض‌شده.
 */
export function contractAuditDiff(
  before: ContractAuditSource,
  after: ContractAuditSource
): { oldValue: Record<string, unknown>; newValue: Record<string, unknown>; changedFields: string[] } {
  const oldSnap = contractAuditSnapshot(before);
  const newSnap = contractAuditSnapshot(after);
  const oldValue: Record<string, unknown> = {};
  const newValue: Record<string, unknown> = {};
  const changedFields: string[] = [];
  for (const f of SNAPSHOT_FIELDS) {
    if (oldSnap[f] !== newSnap[f]) {
      changedFields.push(f);
      oldValue[f] = oldSnap[f];
      newValue[f] = newSnap[f];
    }
  }
  const formChanged = contractFormChangedCount(before.data, after.data);
  if (formChanged > 0) {
    changedFields.push("formValues");
    newValue.formValuesChangedCount = formChanged;
  }
  newValue.changedFields = changedFields;
  return { oldValue, newValue, changedFields };
}
