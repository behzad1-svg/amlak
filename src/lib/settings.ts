import { isIP } from "node:net";
import { prisma } from "./prisma";
import { DEFAULT_PROPERTY_TYPES, DEFAULT_TAX_RATE_PCT, DEFAULT_ATTENDANCE_SETTINGS } from "./constants";
import { parseHHMM, type AttendanceSettings } from "./attendance";

/** پارس امن مقدار AppSetting — ردیف خراب به‌جای ۵۰۰، پیش‌فرض را برمی‌گرداند و خرابی را لاگ می‌کند. */
export function parseSettingValue<T>(value: string | null | undefined, fallback: T, key: string): T {
  if (value == null) return fallback;
  try {
    const parsed = JSON.parse(value) as T;
    return parsed ?? fallback;
  } catch (e) {
    console.error(`[settings] corrupt AppSetting "${key}", using default:`, e);
    return fallback;
  }
}

/** نرخ مالیات ارزش افزوده (٪) — عدد ۰ تا ۱۰۰؛ نامعتبر یا غایب یعنی پیش‌فرض. */
export async function getTaxRatePct(): Promise<number> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: "taxRate" } });
    if (row) {
      const n = Number(JSON.parse(row.value));
      if (Number.isFinite(n) && n >= 0 && n <= 100) return n;
    }
  } catch (e) {
    console.error("[settings] getTaxRatePct failed, using default:", e);
  }
  return DEFAULT_TAX_RATE_PCT;
}

export async function getPropertyTypes(): Promise<{ value: string; label: string }[]> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: "propertyTypes" } });
    if (row) return JSON.parse(row.value) as { value: string; label: string }[];
  } catch (e) {
    console.error("[settings] getPropertyTypes failed, using default:", e);
  }
  return [...DEFAULT_PROPERTY_TYPES];
}
/** تنظیمات حضور و غیاب — از AppSetting با کلید attendance خوانده می‌شود؛
 *  هر مقدار نامعتبر یا غایب به پیش‌فرض برمی‌گردد (مرکز دفتر تاییدشدهٔ بهزاد). */
export async function getAttendanceSettings(): Promise<AttendanceSettings> {
  const d: AttendanceSettings = { ...DEFAULT_ATTENDANCE_SETTINGS };
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: "attendance" } });
    if (!row) return d;
    const v = JSON.parse(row.value) as Partial<AttendanceSettings>;
    if (typeof v.officeLat === "number" && Number.isFinite(v.officeLat) && Math.abs(v.officeLat) <= 90) d.officeLat = v.officeLat;
    if (typeof v.officeLng === "number" && Number.isFinite(v.officeLng) && Math.abs(v.officeLng) <= 180) d.officeLng = v.officeLng;
    if (typeof v.radiusM === "number" && Number.isFinite(v.radiusM) && v.radiusM >= 10 && v.radiusM <= 2000) d.radiusM = Math.round(v.radiusM);
    // آی‌پی استاتیک دفتر — فقط یک IP معتبر (v4 یا v6)؛ خالی یعنی خاموش، نامعتبر یعنی پیش‌فرض.
    if (v.officeIp === null) d.officeIp = null;
    else if (typeof v.officeIp === "string") {
      const ip = v.officeIp.trim();
      if (ip === "") d.officeIp = null;
      else if (isIP(ip) !== 0) d.officeIp = ip;
    }
    if (typeof v.morningStart === "string" && parseHHMM(v.morningStart) !== null) d.morningStart = v.morningStart;
    if (typeof v.morningEnd === "string" && parseHHMM(v.morningEnd) !== null) d.morningEnd = v.morningEnd;
    if (typeof v.eveningStart === "string" && parseHHMM(v.eveningStart) !== null) d.eveningStart = v.eveningStart;
    if (typeof v.eveningEnd === "string" && parseHHMM(v.eveningEnd) !== null) d.eveningEnd = v.eveningEnd;
    if (typeof v.fridayOff === "boolean") d.fridayOff = v.fridayOff;
  } catch (e) {
    console.error("[settings] getAttendanceSettings failed, using default:", e);
  }
  return d;
}
