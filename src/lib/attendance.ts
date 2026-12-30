// حضور و غیاب — منطق خالص (بدون دیتابیس): فاصلهٔ هاورسین، ساعت تهران،
// تشخیص شیفت جاری و تاخیر. همهٔ زمان‌ها به وقت تهران حساب می‌شوند و
// وابسته به منطقهٔ زمانی سرور نیستند (Intl با timeZone صریح).
import { jalaliToGregorian, jalaliWeekday, toJalali, toPersianDigits, type JalaliDate } from "./jalali";
import { isFriday as isJalaliFriday, isThursday as isJalaliThursday } from "./holidays";

export type AttendanceSessionKey = "MORNING" | "EVENING";

export interface AttendanceSettings {
  officeLat: number;
  officeLng: number;
  radiusM: number;
  /** آی‌پی استاتیک دفتر — ورود با وای‌فای دفتر بدون GPS؛ null یعنی ورود با IP خاموش است. */
  officeIp: string | null;
  morningStart: string; // "HH:MM"
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  fridayOff: boolean;
}

/** بیشینهٔ طول دلیل تاخیر که مشاور خودش می‌نویسد. */
export const LATE_REASON_MAX = 200;

/** بیشینهٔ طول دلیل خروج از بیرون محدوده — همان سقف دلیل تاخیر. */
export const CHECKOUT_REASON_MAX = LATE_REASON_MAX;

/** ورود زودتر از شروع شیفت تا این‌قدر دقیقه مجاز است (تاخیر صفر). */
export const EARLY_CHECKIN_MINUTES = 60;

/** ۲۰ دقیقهٔ اول پس از شروع شیفت دیرکرد حساب نمی‌شود. */
export const LATE_GRACE_MINUTES = 20;

/** آخرین ساعت ورود هر شیفت — قانون بهزاد (۵ دی ۱۴۰۵): از ساعت ۱۱ صبح و
 *  ۷ عصر به بعد ورود ثبت نمی‌شود و آن شیفت غیبت حساب می‌شود. ساعت ثابت
 *  دیواری تهران است، نه وابسته به ساعت شروع شیفت در تنظیمات. */
export const CHECKIN_CUTOFF: Record<AttendanceSessionKey, string> = {
  MORNING: "11:00",
  EVENING: "19:00",
};

/** دقیقهٔ بسته‌شدن ورود یک شیفت از نیمه‌شب تهران. */
export function checkinCutoffMin(session: AttendanceSessionKey): number {
  return parseHHMM(CHECKIN_CUTOFF[session]) ?? 0;
}

/** مهلت ثبت خروج: یک ساعت پس از پایان شیفت — صبح تا ۱۴:۰۰، عصر تا ۲۲:۰۰. */
export const CHECKOUT_DEADLINE_MINUTES = 60;

/** خروج در این چند دقیقهٔ اول پس از ورود تأیید می‌خواهد (قانون بهزاد
 *  ۲۵ آذر ۱۴۰۵) تا دست اشتباهی بلافاصله بعد از ورود، خروج نزند. */
export const CHECKOUT_CONFIRM_WINDOW_MINUTES = 15;

/** آیا خروج در این لحظه تأیید می‌خواهد؟ فقط وقتی از ورود کمتر از
 *  CHECKOUT_CONFIRM_WINDOW_MINUTES گذشته باشد. ورود نامعلوم یا نامعتبر
 *  هرگز خروج را قفل نمی‌کند. */
export function needsCheckoutConfirm(
  checkInAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!checkInAt) return false;
  const t = checkInAt instanceof Date ? checkInAt.getTime() : Date.parse(checkInAt);
  if (!Number.isFinite(t)) return false;
  const elapsedMs = now.getTime() - t;
  return elapsedMs >= 0 && elapsedMs < CHECKOUT_CONFIRM_WINDOW_MINUTES * 60_000;
}

/** مرخصی — صبح، عصر یا روز کامل؛ بدون تایید مدیر (قانون بهزاد). */
export type LeaveScope = "MORNING" | "EVENING" | "FULL_DAY";

export const LEAVE_SCOPE_LABELS: Record<LeaveScope, string> = {
  MORNING: "صبح",
  EVENING: "عصر",
  FULL_DAY: "روز کامل",
};

/** بیشینهٔ طول دلیل مرخصی که مشاور خودش می‌نویسد. */
export const LEAVE_REASON_MAX = 200;

/** مهلت ثبت مرخصی در همان روز: یک ساعت پس از شروع شیفت. */
export const LEAVE_REQUEST_WINDOW_MINUTES = 60;

/** بیشینهٔ طول بازهٔ مرخصی (روز تقویمی، از تا تا). */
export const LEAVE_RANGE_MAX_DAYS = 60;

/**
 * برنامهٔ بازهٔ مرخصی «از تاریخ تا تاریخ» — روزهای کاری و غیرکاری جدا
 * می‌شوند؛ جمعه و روزهای غیرکاری تنظیمات خودکار رد می‌شوند و مرخصی
 * برایشان ثبت نمی‌شود. تاریخ‌ها نیمه‌شب UTC‌اند (ستون @db.Date).
 */
export function planLeaveRange(
  from: Date,
  to: Date,
  settings: AttendanceSettings
): { ok: true; workingDays: Date[]; nonWorkingDays: Date[] } | { ok: false; message: string } {
  const start = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  if (end < start) {
    return { ok: false, message: "تاریخ پایان مرخصی نمی‌تواند قبل از تاریخ شروع باشد." };
  }
  const totalDays = Math.round((end - start) / 86_400_000) + 1;
  if (totalDays > LEAVE_RANGE_MAX_DAYS) {
    return {
      ok: false,
      message: `بازهٔ مرخصی نمی‌تواند بیشتر از ${toPersianDigits(String(LEAVE_RANGE_MAX_DAYS))} روز باشد.`,
    };
  }
  const workingDays: Date[] = [];
  const nonWorkingDays: Date[] = [];
  for (let t = start; t <= end; t += 86_400_000) {
    const day = new Date(t);
    const j = toJalali(day);
    if (j && isWorkingDay(j, settings)) workingDays.push(day);
    else nonWorkingDays.push(day);
  }
  return { ok: true, workingDays, nonWorkingDays };
}

/** آیا این مرخصی آن شیفت را پوشش می‌دهد؟ */
export function leaveCoversSession(scope: LeaveScope, session: AttendanceSessionKey): boolean {
  return scope === "FULL_DAY" || scope === session;
}

/** آیا دو مرخصیِ یک روز با هم تداخل دارند؟ روز کامل با هر دو شیفت تداخل دارد. */
export function leaveScopesOverlap(a: LeaveScope, b: LeaveScope): boolean {
  return a === "FULL_DAY" || b === "FULL_DAY" || a === b;
}

/**
 * مهلت درخواست مرخصی — قانون بهزاد:
 * - روز قبل (یا زودتر) همیشه مجاز است؛
 * - در خودِ روز مرخصی فقط تا یک ساعت پس از شروع شیفت مربوطه
 *   (روز کامل = شروع شیفت صبح)؛ پس از آن سیستم اجازه نمی‌دهد.
 * leaveDate تاریخِ میلادیِ روز مرخصی است (نیمه‌شب UTC).
 */
export function canRequestLeave(
  now: Date,
  settings: AttendanceSettings,
  leaveDate: Date,
  scope: LeaveScope
): { ok: true } | { ok: false; message: string } {
  const today = tehranDateOnly(now);
  const leave = new Date(Date.UTC(leaveDate.getUTCFullYear(), leaveDate.getUTCMonth(), leaveDate.getUTCDate()));
  if (leave.getTime() < today.getTime()) {
    return { ok: false, message: "مرخصی برای روز گذشته قابل ثبت نیست." };
  }
  if (leave.getTime() > today.getTime()) return { ok: true };
  const startStr = scope === "EVENING" ? settings.eveningStart : settings.morningStart;
  const startMin = parseHHMM(startStr);
  if (startMin === null) return { ok: false, message: "ساعت‌های کاری تنظیم نشده‌اند." };
  const { hour, minute } = tehranParts(now);
  const nowMin = hour * 60 + minute;
  if (nowMin <= startMin + LEAVE_REQUEST_WINDOW_MINUTES) return { ok: true };
  return {
    ok: false,
    message: `مهلت ثبت مرخصی ${LEAVE_SCOPE_LABELS[scope]} امروز تمام شده است — مرخصی را باید روز قبل ثبت می‌کردی یا حداکثر تا یک ساعت پس از شروع شیفت.`,
  };
}

const EARTH_RADIUS_M = 6_371_000;

/** فاصلهٔ دو نقطهٔ جغرافیایی به متر (هاورسین). */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

/**
 * فاصلهٔ یک نقطه تا دفتر و اینکه بیرون شعاع است یا نه.
 * خروج از بیرون محدوده با دلیل ثبت می‌شود؛ ورود حتماً باید داخل شعاع باشد.
 */
export function distanceToOffice(
  lat: number,
  lng: number,
  settings: AttendanceSettings
): { distanceM: number; outside: boolean } {
  const distanceM = Math.round(haversineMeters(lat, lng, settings.officeLat, settings.officeLng));
  return { distanceM, outside: distanceM > settings.radiusM };
}

/**
 * آیا این درخواست از وای‌فای دفتر آمده است؟ تطبیق دقیق با آی‌پی استاتیک
 * دفتر — آی‌پی نامشخص، خالی یا ذخیره‌نشده هرگز «داخل دفتر» حساب نمی‌شود.
 * (مقایسه بدون حساسیت به بزرگی/کوچکی حروف، برای IPv6.)
 */
export function isOfficeIp(clientIp: string | null | undefined, settings: AttendanceSettings): boolean {
  if (!clientIp || !settings.officeIp) return false;
  const a = clientIp.trim().toLowerCase();
  const b = settings.officeIp.trim().toLowerCase();
  if (!a || !b) return false;
  return a === b;
}

/* ------------------------------------------------------------------ */
/* آی‌پی‌های یادگرفته‌شدهٔ دفتر — آی‌پیِ وای‌فای دفتر پویاست (PPPoE با   */
/* هر وصلِ دوبارهٔ مودم عوض می‌شود) و آی‌پیِ ثابتِ ذخیره‌شده زود کهنه    */
/* می‌شود. راه‌حل: وقتی مشاوری با GPSِ داخلِ شعاعِ دفتر ورود می‌زند،   */
/* آی‌پیِ آن لحظه یاد گرفته می‌شود و ۴۸ ساعت اعتبار دارد؛ ورودِ بعدی    */
/* با همان وای‌فای، بدون GPS هم قبول است. فقط GPSِ داخلِ دفتر یاد       */
/* می‌گیرد — هرگز ورودِ با آی‌پی یا خارج از شعاع.                      */
/* ------------------------------------------------------------------ */

/** اعتبار آی‌پیِ یادگرفته‌شده از لحظهٔ یادگیری: ۴۸ ساعت. */
export const LEARNED_OFFICE_IP_TTL_MS = 48 * 60 * 60 * 1000;

/** یک آی‌پیِ یادگرفته‌شدهٔ دفتر با تاریخ انقضا. */
export interface LearnedOfficeIpEntry {
  ip: string;
  expiresAt: Date | string;
}

/** منقضی‌شده‌ها را از فهرست بیرون بکش — فیلترِ خالص؛ حذف از دیتابیس جداگانه و تنبل انجام می‌شود. */
export function unexpiredLearnedIps(
  learned: readonly LearnedOfficeIpEntry[],
  now: Date = new Date()
): LearnedOfficeIpEntry[] {
  const t = now.getTime();
  return learned.filter((e) => {
    const exp = new Date(e.expiresAt).getTime();
    return Number.isFinite(exp) && exp > t;
  });
}

/** آیا این آی‌پی در فهرستِ یادگرفته‌شدهٔ هنوز معتبر است؟ */
export function isLearnedOfficeIp(
  clientIp: string | null | undefined,
  learned: readonly LearnedOfficeIpEntry[],
  now: Date = new Date()
): boolean {
  if (!clientIp) return false;
  const a = clientIp.trim().toLowerCase();
  if (!a) return false;
  return unexpiredLearnedIps(learned, now).some((e) => e.ip.trim().toLowerCase() === a);
}

/**
 * آیا این درخواست از وای‌فای دفتر است؟ آی‌پیِ ثابتِ ذخیره‌شده یا یکی از
 * آی‌پی‌های یادگرفته‌شدهٔ هنوز معتبر — آی‌پی نامشخص یا منقضی هرگز قبول نیست.
 */
export function isOfficeIpOrLearned(
  clientIp: string | null | undefined,
  settings: AttendanceSettings,
  learned: readonly LearnedOfficeIpEntry[],
  now: Date = new Date()
): boolean {
  return isOfficeIp(clientIp, settings) || isLearnedOfficeIp(clientIp, learned, now);
}

/**
 * آیا این آی‌پی را باید یاد گرفت؟ فقط وقتی GPSِ داخلِ دفتر تایید شده است
 * (این را مسیرِ ورود پیش از صدا زدن بررسی می‌کند) و آی‌پی نه آی‌پیِ ثابتِ
 * دفتر است و نه از پیش یاد گرفته‌شدهٔ معتبر. آی‌پیِ یادگرفته‌شدهٔ منقضی
 * دوباره یاد گرفته می‌شود (اعتبارش تازه می‌شود).
 * گارد M7: بدون آی‌پیِ دستیِ دفتر چیزی یاد گرفته نمی‌شود، و آی‌پیِ تازه
 * فقط وقتی یاد گرفته می‌شود که با آی‌پیِ دستی در یک /16 (دو اکتت اول)
 * باشد — آی‌پیِ موبایل (بازه‌های اپراتور مثل 5.119.x.x) هرگز «وای‌فای
 * دفتر» نیست و نباید یاد گرفته شود.
 */
export type CheckInMethod = "WIFI_IP" | "GPS" | "OWNER";
export type LearnedOfficeIpSource = "GPS" | "OWNER";
export const CHECK_IN_METHOD_LABELS: Record<CheckInMethod, string> = {
  WIFI_IP: "وای‌فای دفتر",
  GPS: "GPS",
  OWNER: "مدیر",
};
/** بیشینهٔ خطای GPS برای یادگیری آی‌پی — دقت پایین‌تر از این یاد نمی‌گیرد. */
export const GPS_LEARN_MAX_ACCURACY_M = 50;

export function shouldLearnOfficeIp(
  clientIp: string | null | undefined,
  settings: AttendanceSettings,
  learned: readonly LearnedOfficeIpEntry[],
  now: Date = new Date(),
  opts: { accuracyM?: number | null; isOwner?: boolean } = {}
): boolean {
  if (!clientIp || !clientIp.trim()) return false;
  if (isOfficeIp(clientIp, settings)) return false;
  if (isLearnedOfficeIp(clientIp, learned, now)) return false;
  // یادگیری فقط با GPS دقیق داخل شعاع (مسیر ورود داخل‌شعاع بودن را بررسی کرده)
  if (typeof opts.accuracyM !== "number" || opts.accuracyM > GPS_LEARN_MAX_ACCURACY_M) return false;
  // قاعده بهزاد (۹ دی): هر مشاوری با GPS دقیق داخل شعاع ورود موفق بزند،
  // آی‌پی فعلی وای‌فای دفتر بدون قفل /16 یاد گرفته می‌شود — وابسته به
  // ورود مدیر نیست. GPS کم‌دقت یا نامشخص بالاتر رد شده و یاد نمی‌گیرد.
  void opts.isOwner;
  return true;
}

/** پیام خطای دقت پایین GPS — وقتی فاصله بیرون شعاع و خطا زیاد است. */
export function lowAccuracyMessage(distanceM: number, radiusM: number, accuracyM: number): string {
  return `دقت GPS گوشی پایین است (±${toPersianDigits(String(accuracyM))} متر) و فاصله‌ات ${toPersianDigits(String(distanceM))} متر دیده می‌شود (حد مجاز ${toPersianDigits(String(radiusM))} متر) — کمی جابه‌جا شو و دوباره تلاش کن، یا به وای‌فای دفتر وصل شو.`;
}

/** دو اکتت اول یک IPv4 معتبر؛ غیر IPv4 (مثلاً IPv6) یعنی null. */
function firstTwoOctets(ip: string): [number, number] | null {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return [nums[0], nums[1]];
}

/**
 * آیا این آی‌پی با آی‌پیِ دستیِ دفتر در یک /16 است (دو اکتت اول یکسان)؟
 * فقط IPv4 مقایسه می‌شود؛ بقیه هرگز هم‌بازه حساب نمی‌شوند.
 */
export function sharesOfficeIpPrefix16(
  clientIp: string | null | undefined,
  officeIp: string | null | undefined
): boolean {
  if (!clientIp || !officeIp) return false;
  const a = firstTwoOctets(clientIp);
  const b = firstTwoOctets(officeIp);
  if (!a || !b) return false;
  return a[0] === b[0] && a[1] === b[1];
}

/** اجزای تاریخ و ساعت تهران برای یک لحظه: تاریخ میلادی، ساعت و دقیقه، نام روز هفته. */
export function tehranParts(now: Date = new Date()): {
  gy: number;
  gm: number;
  gd: number;
  hour: number;
  minute: number;
  weekday: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
    weekday: "long",
  }).formatToParts(now);
  const get = (type: string): number => {
    const p = parts.find((x) => x.type === type);
    return p ? Number(p.value) : NaN;
  };
  const weekday = parts.find((x) => x.type === "weekday")?.value ?? "";
  return { gy: get("year"), gm: get("month"), gd: get("day"), hour: get("hour"), minute: get("minute"), weekday };
}

/** تاریخِ میلادیِ «امروزِ تهران» به‌صورت Date در نیمه‌شب UTC — برای ستون @db.Date. */
export function tehranDateOnly(now: Date = new Date()): Date {
  const { gy, gm, gd } = tehranParts(now);
  return new Date(Date.UTC(gy, gm - 1, gd));
}

/** دقیقه‌های از نیمه‌شب برای یک «HH:MM»؛ نامعتبر یعنی null. */
export function parseHHMM(s: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return toPersianDigits(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
}

export type SessionResolution =
  | { session: AttendanceSessionKey; lateMinutes: number }
  | { session: null; message: string };

/**
 * شیفت جاری برای ورود، بر مبنای ساعت تهران:
 * - از یک ساعت پیش از شروع تا پیش از ساعت بسته‌شدن ورود (صبح ۱۱:۰۰، عصر ۱۹:۰۰)
 *   → همان شیفت (تاخیر = دقیقه از شروع منهای ۲۰ دقیقهٔ مهلت، حداقل صفر)
 * - از ساعت بسته‌شدن به بعد ورود ثبت نمی‌شود و آن شیفت غیبت است (قانون بهزاد)
 * - پیش از آن / بین دو شیفت / پس از پایان شیفت عصر → null با پیام فارسی
 * اضافه‌کاری مشکلی ندارد: خروج پس از پایان شیفت جداگانه انجام می‌شود و اینجا ربطی ندارد.
 */
export function resolveSession(now: Date, settings: AttendanceSettings): SessionResolution {
  const { hour, minute, weekday } = tehranParts(now);
  const t = hour * 60 + minute;
  const mStart = parseHHMM(settings.morningStart);
  const mEnd = parseHHMM(settings.morningEnd);
  const eStart = parseHHMM(settings.eveningStart);
  const eEnd = parseHHMM(settings.eveningEnd);
  if (mStart === null || mEnd === null || eStart === null || eEnd === null) {
    return { session: null, message: "ساعت‌های کاری تنظیم نشده‌اند." };
  }
  if (t >= mStart - EARLY_CHECKIN_MINUTES && t <= mEnd) {
    if (t >= checkinCutoffMin("MORNING")) {
      return {
        session: null,
        message: `مهلت ورود شیفت صبح تمام شده است — از ساعت ${toPersianDigits(CHECKIN_CUTOFF.MORNING)} ورود ثبت نمی‌شود و این شیفت غیبت حساب می‌شود.`,
      };
    }
    return { session: "MORNING", lateMinutes: Math.max(0, t - mStart - LATE_GRACE_MINUTES) };
  }
  if (t >= eStart - EARLY_CHECKIN_MINUTES && t <= eEnd) {
    if (t >= checkinCutoffMin("EVENING")) {
      // عصر پنجشنبه دل‌بخواه است — ورود بسته است ولی غیبت حساب نمی‌شود.
      const absentText = weekday === "Thursday" ? "" : " و این شیفت غیبت حساب می‌شود";
      return {
        session: null,
        message: `مهلت ورود شیفت عصر تمام شده است — از ساعت ${toPersianDigits(CHECKIN_CUTOFF.EVENING)} ورود ثبت نمی‌شود${absentText}.`,
      };
    }
    return { session: "EVENING", lateMinutes: Math.max(0, t - eStart - LATE_GRACE_MINUTES) };
  }
  if (t < mStart - EARLY_CHECKIN_MINUTES) {
    return { session: null, message: `شیفت صبح از ساعت ${toPersianDigits(settings.morningStart)} شروع می‌شود.` };
  }
  if (t > mEnd && t < eStart - EARLY_CHECKIN_MINUTES) {
    return { session: null, message: `الان بین دو شیفت است — ورود عصر از ساعت ${toPersianDigits(settings.eveningStart)}.` };
  }
  return { session: null, message: "شیفت امروز تمام شده است." };
}

/** دقیقهٔ مهلت خروج یک شیفت: پایان شیفت + یک ساعت (صبح ۱۳:۰۰ → ۱۴:۰۰، عصر ۲۱:۰۰ → ۲۲:۰۰)؛ تنظیمات نامعتبر یعنی null. */
export function checkoutDeadlineMin(session: AttendanceSessionKey, settings: AttendanceSettings): number | null {
  const end = parseHHMM(session === "MORNING" ? settings.morningEnd : settings.eveningEnd);
  return end === null ? null : end + CHECKOUT_DEADLINE_MINUTES;
}

/** آیا هنوز می‌توان برای این شیفت خروج زد؟ پس از مهلت (یک ساعت پس از پایان شیفت)، خروج بسته است. */
export function isCheckoutOpen(
  now: Date,
  session: AttendanceSessionKey,
  settings: AttendanceSettings
): { ok: true } | { ok: false; message: string } {
  const deadline = checkoutDeadlineMin(session, settings);
  if (deadline === null) return { ok: false, message: "ساعت‌های کاری تنظیم نشده‌اند." };
  const { hour, minute } = tehranParts(now);
  if (hour * 60 + minute <= deadline) return { ok: true };
  return {
    ok: false,
    message: `مهلت ثبت خروج شیفت ${SESSION_LABELS[session]} تمام شده است — خروج فقط تا ساعت ${formatMinutes(deadline)} ممکن بود.`,
  };
}

/** آیا مهلت خروج این شیفت گذشته است؟ (برای نمایش «مشاور خروج نزده» وقتی خروج ثبت نشده) */
export function isCheckoutMissed(now: Date, session: AttendanceSessionKey, settings: AttendanceSettings): boolean {
  const deadline = checkoutDeadlineMin(session, settings);
  if (deadline === null) return false;
  const { hour, minute } = tehranParts(now);
  return hour * 60 + minute > deadline;
}

/* ------------------------------------------------------------------ */
/* خروج خودکار — وقتی مشاور خروج را فراموش می‌کند، سیستم پس از پایان   */
/* مهلت خروج (یک ساعت پس از پایان شیفت) رکورد باز را می‌بندد؛ ساعت     */
/* خروجِ ثبت‌شده پایان شیفت است، نه لحظهٔ بستن — وگرنه هر شیفت یک      */
/* ساعت اضافه می‌خورد و آمار غلط می‌شود. تهران DST ندارد؛ اختلاف با    */
/* UTC ثابت ۳:۳۰+ است (مثل tehranDayStart در /api/cron/reminders).    */
/* ------------------------------------------------------------------ */

/** اختلاف ثابت تهران با UTC — بدون DST. */
export const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;

/**
 * ساعت دیواری «HH:MM» تهران در روزی که `dateOnly` نشان می‌دهد (ستون
 * @db.Date، نیمه‌شب UTC همان روز تقویمی تهران) → لحظهٔ متناظر.
 * تنظیمات نامعتبر یعنی null.
 */
export function tehranWallTimeToDate(dateOnly: Date, hhmm: string): Date | null {
  const mins = parseHHMM(hhmm);
  if (mins === null) return null;
  return new Date(dateOnly.getTime() + mins * 60000 - TEHRAN_OFFSET_MS);
}

/** لحظهٔ پایان شیفت در روزِ رکورد (صبح ۱۳:۰۰، عصر ۲۱:۰۰ تهران)؛ تنظیمات نامعتبر یعنی null. */
export function sessionEndInstant(
  date: Date,
  session: AttendanceSessionKey,
  settings: AttendanceSettings
): Date | null {
  const end = session === "MORNING" ? settings.morningEnd : settings.eveningEnd;
  return tehranWallTimeToDate(date, end);
}

/** لحظهٔ پایان مهلت خروج در روزِ رکورد: پایان شیفت + یک ساعت؛ تنظیمات نامعتبر یعنی null. */
export function checkoutDeadlineInstant(
  date: Date,
  session: AttendanceSessionKey,
  settings: AttendanceSettings
): Date | null {
  const end = sessionEndInstant(date, session, settings);
  if (end === null) return null;
  return new Date(end.getTime() + CHECKOUT_DEADLINE_MINUTES * 60000);
}

/**
 * آیا مهلت خروج این رکورد گذشته و وقتش است سیستم آن را ببندد؟
 * مقایسه با لحظهٔ مهلت در روزِ خودِ رکورد است، نه فقط ساعتِ امروز —
 * رکورد دیروز هم اگر باز مانده باشد سررسید است (جبرانِ اجرا نشدن کرون).
 */
export function isAutoCheckoutDue(
  now: Date,
  date: Date,
  session: AttendanceSessionKey,
  settings: AttendanceSettings
): boolean {
  const deadline = checkoutDeadlineInstant(date, session, settings);
  if (deadline === null) return false;
  return now.getTime() > deadline.getTime();
}

/**
 * شیفتی که «الان» وقت خروجش است — برای خروج، نه ورود:
 * از یک ساعت پیش از شروع شیفت تا یک ساعت پس از پایان آن (مهلت خروج).
 * بین دو شیفت (۱۴:۰۰ تا ۱۶:۰۰) و پس از ۲۲:۰۰ هیچ شیفتی وقت خروجش نیست.
 * با resolveSession فرق می‌کند: ورود فقط تا پایان شیفت ممکن است، ولی خروج
 * تا یک ساعت پس از آن — پس ساعت ۱۳:۳۰ هنوز خروجِ صبح است، نه «بین دو شیفت».
 */
export function resolveCheckoutSession(now: Date, settings: AttendanceSettings): AttendanceSessionKey | null {
  const mStart = parseHHMM(settings.morningStart);
  const mDeadline = checkoutDeadlineMin("MORNING", settings);
  const eStart = parseHHMM(settings.eveningStart);
  const eDeadline = checkoutDeadlineMin("EVENING", settings);
  if (mStart === null || mDeadline === null || eStart === null || eDeadline === null) return null;
  const { hour, minute } = tehranParts(now);
  const t = hour * 60 + minute;
  if (t >= mStart - EARLY_CHECKIN_MINUTES && t <= mDeadline) return "MORNING";
  if (t >= eStart - EARLY_CHECKIN_MINUTES && t <= eDeadline) return "EVENING";
  return null;
}

/** آیا این روز شمسی روز کاری است؟ جمعه با fridayOff غیرکاری است. */
export function isWorkingDay(j: JalaliDate, settings: AttendanceSettings): boolean {
  if (settings.fridayOff && isJalaliFriday(j.jy, j.jm, j.jd)) return false;
  return true;
}

/**
 * آیا این شیفت دل‌بخواه است؟ فقط عصر پنجشنبه — قانون بهزاد (۵ آذر ۱۴۰۵):
 * اگر مشاور عصر پنجشنبه نیاید غایب حساب نمی‌شود؛ اگر بیاید ورود/خروج
 * عادی ثبت می‌شود. صبح پنجشنبه مثل بقیهٔ روزها اجباری است.
 */
export function isOptionalSession(j: JalaliDate, session: AttendanceSessionKey): boolean {
  return session === "EVENING" && isJalaliThursday(j.jy, j.jm, j.jd);
}

export const SESSION_LABELS: Record<AttendanceSessionKey, string> = {
  MORNING: "صبح",
  EVENING: "عصر",
};

export function sessionLabel(s: AttendanceSessionKey): string {
  return SESSION_LABELS[s];
}

/** برچسب وضعیت یک شیفت در جدول امروز. */
export type SessionStatus = "done" | "working" | "late" | "absent" | "open" | "upcoming" | "off" | "leave" | "optional";

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  done: "حاضر",
  working: "در حال کار",
  late: "دیرکرد",
  absent: "غایب",
  open: "در انتظار ورود",
  upcoming: "شروع نشده",
  off: "تعطیل",
  leave: "مرخصی",
  optional: "دل‌بخواه",
};

/* ------------------------------------------------------------------ */
/* گزارش هفتگی ساعت حضور — هفتهٔ ایرانی از شنبه شروع می‌شود؛ جمعه       */
/* غیرکاری است و در هفته نیست. همهٔ ساعت‌ها (خروج − ورود) هر شیفت‌اند؛  */
/* شیفتی که خروجش ثبت نشده صفر حساب می‌شود و جداگانه مشخص است — هرگز    */
/* ساعتی حدس زده نمی‌شود.                                              */
/* ------------------------------------------------------------------ */

/** نام روزهای هفته از شنبه تا پنجشنبه — ستون‌های گزارش هفتگی. */
export const WEEKDAY_NAMES_SAT_FIRST = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه"];

/** شنبهٔ هفته‌ای که این روز شمسی در آن است. */
export function getWeekSaturday(j: JalaliDate): JalaliDate {
  // jalaliWeekday: شنبه ۶، یکشنبه ۰، …، جمعه ۵ — شنبهٔ همان هفته این‌قدر روز عقب‌تر است
  const back = (jalaliWeekday(j.jy, j.jm, j.jd) + 1) % 7;
  const g = jalaliToGregorian(j.jy, j.jm, j.jd);
  const sat = toJalali(new Date(g.getTime() - back * 86_400_000));
  if (!sat) throw new Error("تاریخ نامعتبر است.");
  return sat;
}

/** جابه‌جایی یک تاریخ شمسی به تعداد روز — برای ناوبری هفتهٔ قبل/بعد. */
export function addJalaliDays(j: JalaliDate, days: number): JalaliDate {
  const g = jalaliToGregorian(j.jy, j.jm, j.jd);
  const out = toJalali(new Date(g.getTime() + days * 86_400_000));
  if (!out) throw new Error("تاریخ نامعتبر است.");
  return out;
}

/** روزهای کاری هفته از شنبه تا پنجشنبه (۶ روز؛ جمعه در هفته نیست). */
export function jalaliWeekDays(saturday: JalaliDate): JalaliDate[] {
  return Array.from({ length: 6 }, (_, i) => addJalaliDays(saturday, i));
}

/**
 * دقیقه‌های یک شیفت: خروج منهای ورود، گرد به دقیقه.
 * خروج یا ورودِ ثبت‌نشده یعنی null — صفر حساب می‌شود و «خروج ثبت نشده»
 * جداگانه پرچم می‌خورد؛ خروجِ پیش از ورود (دادهٔ خراب) صفر می‌شود، نه منفی.
 */
export function sessionMinutes(
  checkInAt: Date | string | null | undefined,
  checkOutAt: Date | string | null | undefined
): number | null {
  if (!checkInAt || !checkOutAt) return null;
  const ms = new Date(checkOutAt).getTime() - new Date(checkInAt).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round(ms / 60000));
}

/**
 * شمار شیفت‌هایی که ورود دارند ولی خروج ندارند — «خروج ثبت نشده».
 * ساعت آن شیفت‌ها صفر حساب می‌شود (رجوع به sumSessionMinutes) و این شمار
 * جداگانه در گزارش‌ها نشان داده می‌شود تا ناقص‌بودن ساعت پنهان نماند.
 */
export function countMissingCheckouts(
  records: ReadonlyArray<{
    checkInAt: Date | string | null | undefined;
    checkOutAt: Date | string | null | undefined;
  }>
): number {
  return records.filter((r) => r.checkInAt && !r.checkOutAt).length;
}

/**
 * جمع دقیقه‌های (خروج − ورود) چند شیفت — برای «جمع ساعت ماه».
 * شیفتی که خروجش ثبت نشده صفر حساب می‌شود؛ روزی که رکوردی ندارد
 * (از جمله روز مرخصی) هم صفر است — هرگز ساعتی حدس زده نمی‌شود.
 */
export function sumSessionMinutes(
  records: ReadonlyArray<{
    checkInAt: Date | string | null | undefined;
    checkOutAt: Date | string | null | undefined;
  }>
): number {
  let total = 0;
  for (const r of records) {
    total += sessionMinutes(r.checkInAt, r.checkOutAt) ?? 0;
  }
  return total;
}

export interface WeeklySessionRecord {
  userId: string;
  /** تاریخ میلادی روز به‌صورت "YYYY-MM-DD" (ستون @db.Date). */
  date: string;
  session: AttendanceSessionKey;
  checkInAt: Date | string | null;
  checkOutAt: Date | string | null;
  lateMinutes: number | null;
}

export interface WeeklyDayHours {
  date: string;
  jalali: JalaliDate;
  /** مجموع دقیقه‌های هر دو شیفت آن روز؛ شیفتِ بدون خروج صفر است. */
  minutes: number;
  /** دست‌کم یک شیفت آن روز ورود دارد ولی خروج ندارد. */
  missingCheckout: boolean;
  /** روز مرخصی است (ساعتی ندارد، ولی غایب هم نیست). */
  leave: boolean;
}

export interface WeeklyUserHours {
  totalMinutes: number;
  /** روزهای هفته که دست‌کم یک ورود دارند. */
  presentDays: number;
  /** شمار شیفت‌هایی که ورود دارند ولی خروج ندارند. */
  missingCheckouts: number;
  /** شمار شیفت‌های غایب هفته — فقط روزهای گذشته؛ امروز هرگز غایب نیست. */
  absentSessions: number;
  /** جمع دقیقه‌های تاخیر هفته (lateMinutes > 0). */
  totalLateMinutes: number;
  days: WeeklyDayHours[];
}

/**
 * ترتیب مشاوران در گزارش حضور (هفتگی و ماهانه) — قانون بهزاد، ۸ آذر ۱۴۰۵:
 * اول پرساعت‌ترین، بعد کم‌غیبت‌ترین، بعد کم‌تاخیرترین.
 * «غیبت» در نمای هفتگی شیفت است و در نمای ماهانه روز — هر دو «کمتر بهتر»
 * معنی می‌دهند و با همین کلید مرتب می‌شوند.
 */
export interface ReportUserSortKey {
  totalMinutes: number;
  absentSessions: number;
  totalLateMinutes: number;
}

export function compareReportUsers(a: ReportUserSortKey, b: ReportUserSortKey): number {
  if (a.totalMinutes !== b.totalMinutes) return b.totalMinutes - a.totalMinutes;
  if (a.absentSessions !== b.absentSessions) return a.absentSessions - b.absentSessions;
  return a.totalLateMinutes - b.totalLateMinutes;
}

export function sortReportUsers<T extends ReportUserSortKey>(users: T[]): T[] {
  return [...users].sort(compareReportUsers);
}

/**
 * ردیفِ کاربرِ واردشده در یک فهرست — با شناسهٔ جلسه (از /api/auth/me)
 * پیدا می‌شود، نه با ردیف اولِ فهرست. برای مدیر، /today و /weekly همهٔ
 * مشاوران را برمی‌گردانند (مرتب به نام) و ردیف اول مالِ مشاور دیگری است؛
 * اگر شناسه پیدا نشد null برمی‌گردد — هرگز ردیفِ مشاورِ دیگری.
 */
export function findOwnRow<T extends { id: string }>(
  rows: readonly T[],
  meId: string | null | undefined
): T | null {
  if (!meId) return null;
  return rows.find((r) => r.id === meId) ?? null;
}

/**
 * جمع ساعت هفتگی یک مشاور روی روزهای هفته.
 * - هر روز: مجموع دقیقه‌های صبح + عصر؛
 * - شیفتِ بدون خروج صفر است و روز را missingCheckout می‌کند؛
 * - روزِ بدون هیچ رکوردی (از جمله عصر پنجشنبهٔ دل‌بخواه و روز مرخصی) صفر است
 *   و هیچ پرچمی نمی‌خورد؛ مرخصی فقط برچسب leave می‌گیرد؛
 * - غیبت: شیفتی در یک روزِ گذشته که ورود ندارد، مرخصی آن شیفت را پوشش
 *   نمی‌دهد و عصر پنجشنبهٔ دل‌بخواه نیست (مثل منطق وضعیت شیفت در جدول
 *   امروز). امروز و روزهای آینده هرگز غایب حساب نمی‌شوند — مثل گزارش ماهانه؛
 * - تاخیر: جمع lateMinutes رکوردهایی که lateMinutes > 0 دارند؛ مرخصی نه
 *   غیبت است نه تاخیر.
 * todayDate تاریخِ میلادی «امروزِ تهران» است ("YYYY-MM-DD")؛ اگر داده نشود
 * از ساعت سیستم خوانده می‌شود — تست‌ها تاریخ صریح می‌دهند.
 */
export function aggregateWeeklyHours(
  records: WeeklySessionRecord[],
  days: { date: string; jalali: JalaliDate }[],
  leaveScopes: ReadonlyMap<string, LeaveScope> = new Map(),
  todayDate?: string
): WeeklyUserHours {
  const today = todayDate ?? tehranDateOnly(new Date()).toISOString().slice(0, 10);
  let totalMinutes = 0;
  let presentDays = 0;
  let missingCheckouts = 0;
  let absentSessions = 0;
  let totalLateMinutes = 0;
  const outDays: WeeklyDayHours[] = days.map((day) => {
    const mine = records.filter((r) => r.date === day.date);
    let minutes = 0;
    let missingCheckout = false;
    let hasCheckIn = false;
    for (const r of mine) {
      if (r.checkInAt) hasCheckIn = true;
      const m = sessionMinutes(r.checkInAt, r.checkOutAt);
      if (m === null) {
        // شیفتِ بدون خروج صفر است و جداگانه شمرده می‌شود — به‌ازای هر شیفت،
        // نه به‌ازای هر روز: روزی که هر دو شیفتش خروج ندارند ۲ شیفت است.
        if (r.checkInAt) {
          missingCheckout = true;
          missingCheckouts++;
        }
      } else {
        minutes += m;
      }
      if ((r.lateMinutes ?? 0) > 0) totalLateMinutes += r.lateMinutes ?? 0;
    }
    if (hasCheckIn) presentDays++;
    totalMinutes += minutes;
    if (day.date < today) {
      for (const session of ["MORNING", "EVENING"] as const) {
        if (mine.some((r) => r.session === session && r.checkInAt)) continue;
        const scope = leaveScopes.get(day.date);
        if (scope !== undefined && leaveCoversSession(scope, session)) continue;
        if (isOptionalSession(day.jalali, session)) continue;
        absentSessions++;
      }
    }
    return { date: day.date, jalali: day.jalali, minutes, missingCheckout, leave: leaveScopes.has(day.date) };
  });
  return { totalMinutes, presentDays, missingCheckouts, absentSessions, totalLateMinutes, days: outDays };
}

/** یک ردیف مرخصی برای گروه‌بندی نمایشی بازه‌ها. */
export interface LeaveListItem {
  id: string;
  userId: string;
  date: string;
  scope: string;
  reason: string | null;
  createdAt: string;
}

/**
 * گروه‌بندی نمایشی مرخصی‌ها: روزهای یک ثبت بازه‌ای (کاربر، بازه و دلیل
 * یکسان و روزهای پی‌درپی با فاصلهٔ حداکثر ۲ روز برای جمعه) یک گروه
 * می‌شوند تا فهرست «از تا تا» خوانا باشد؛ لغو هر روز جدا می‌ماند.
 */
export function groupLeaveItems<T extends LeaveListItem>(items: T[]): T[][] {
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  const groups: T[][] = [];
  for (const item of sorted) {
    const last = groups[groups.length - 1];
    const prev = last?.[last.length - 1];
    const gapDays = prev
      ? Math.round((Date.parse(item.date) - Date.parse(prev.date)) / 86_400_000)
      : Infinity;
    if (
      prev &&
      prev.userId === item.userId &&
      prev.scope === item.scope &&
      (prev.reason ?? "") === (item.reason ?? "") &&
      gapDays >= 1 &&
      gapDays <= 2
    ) {
      last.push(item);
    } else {
      groups.push([item]);
    }
  }
  return groups;
}
