// خروجی PDF ورود و خروج — منطق خالص تجمیع بازهٔ تاریخ شمسی برای چاپ مدیر.
// داده از مدل‌های موجود می‌آید: Attendance (دو شیفت، ورود/خروج، تاخیر،
// خروج سیستمی) و Leave (صبح/عصر/روز کامل + دلیل). چیزی حدس زده نمی‌شود:
// شیفت بدون خروج ساعتش صفر و «خروج ثبت نشده» است؛ غیبت فقط شیفتِ روز
// کاریِ گذشته است که ورود و مرخصی ندارد و عصر پنجشنبهٔ دل‌بخواه نیست.
import {
  addJalaliDays,
  isOptionalSession,
  isWorkingDay,
  leaveCoversSession,
  LEAVE_SCOPE_LABELS,
  sessionMinutes,
  type AttendanceSessionKey,
  type AttendanceSettings,
  type LeaveScope,
} from "./attendance";
import { compareJalali, isValidJalaliDate, jalaliToGregorian, type JalaliDate } from "./jalali";
import { toFaDigits } from "./utils";

export const EXPORT_MAX_DAYS = 93;

/** تاریخ شمسی «1405-09-21» یا «۱۴۰۵/۰۹/۲۱» → اجزا؛ نامعتبر یعنی null. */
export function parseJalaliDateParam(s: string | null | undefined): JalaliDate | null {
  if (!s) return null;
  const latin = s
    .trim()
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(latin);
  if (!m) return null;
  const jy = Number(m[1]);
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  if (jy < 1300 || jy > 1500 || !isValidJalaliDate(jy, jm, jd)) return null;
  return { jy, jm, jd };
}

/** شمار روزهای بازهٔ شمسی (هر دو سر بازه شامل). */
export function jalaliRangeDays(from: JalaliDate, to: JalaliDate): number {
  const a = jalaliToGregorian(from.jy, from.jm, from.jd).getTime();
  const b = jalaliToGregorian(to.jy, to.jm, to.jd).getTime();
  return Math.round((b - a) / 86400000) + 1;
}

export function validateExportRange(
  from: JalaliDate,
  to: JalaliDate
): { ok: true } | { ok: false; message: string } {
  if (compareJalali(from, to) > 0) {
    return { ok: false, message: "تاریخ شروع بازه بعد از تاریخ پایان است." };
  }
  if (jalaliRangeDays(from, to) > EXPORT_MAX_DAYS) {
    return { ok: false, message: `بازهٔ خروجی حداکثر ${toFaDigits(String(EXPORT_MAX_DAYS))} روز است؛ بازه را کوتاه‌تر کنید.` };
  }
  return { ok: true };
}

export interface ExportRecord {
  userId: string;
  /** تاریخ میلادی روز به‌صورت "YYYY-MM-DD" (ستون @db.Date). */
  date: string;
  session: AttendanceSessionKey;
  checkInAt: Date | string | null;
  checkOutAt: Date | string | null;
  lateMinutes: number | null;
  checkOutBySystem: boolean;
}

export interface ExportLeave {
  userId: string;
  date: string;
  scope: LeaveScope;
  reason: string | null;
}

export interface ExportSessionCell {
  checkInAt: string | null;
  checkOutAt: string | null;
  lateMinutes: number;
  checkOutBySystem: boolean;
  /** حاضر / خروج ثبت نشده / مرخصی / غایب / تعطیل / دل‌بخواه / — */
  status: string;
}

export interface ExportDayRow {
  date: string;
  jalali: JalaliDate;
  weekday: string;
  morning: ExportSessionCell;
  evening: ExportSessionCell;
  /** برچسب مرخصی آن روز («صبح»/«عصر»/«روز کامل») یا null. */
  leaveLabel: string | null;
  leaveReason: string | null;
  dayMinutes: number;
}

export interface ExportUserSummary {
  presentDays: number;
  totalMinutes: number;
  totalLateMinutes: number;
  lateSessions: number;
  leaveDays: number;
  absentSessions: number;
  missingCheckouts: number;
}

export interface ExportUser {
  id: string;
  name: string;
  rows: ExportDayRow[];
  summary: ExportUserSummary;
}

export type ExportMode = "detail" | "overall";

/** حالت خروجی: detail = به تفکیک هر مشاور (پیش‌فرض)، overall = کلی یکجا. */
export function parseExportMode(s: string | null | undefined): ExportMode | null {
  if (!s || s === "detail") return "detail";
  if (s === "overall") return "overall";
  return null;
}

export interface OverallRow {
  id: string;
  name: string;
  summary: ExportUserSummary;
}

export interface OverallSummary {
  rows: OverallRow[];
  total: ExportUserSummary;
}

/**
 * جدول کلی یکجا: هر ردیف دقیقاً جمع‌بندی تفکیکی همان نفر است و
 * ردیف جمع کل، جمع همهٔ مشاورهاست؛ عدد تازه‌ای ساخته نمی‌شود.
 */
export function buildOverallSummary(users: ExportUser[]): OverallSummary {
  const total: ExportUserSummary = {
    presentDays: 0,
    totalMinutes: 0,
    totalLateMinutes: 0,
    lateSessions: 0,
    leaveDays: 0,
    absentSessions: 0,
    missingCheckouts: 0,
  };
  const rows = users.map((u) => {
    total.presentDays += u.summary.presentDays;
    total.totalMinutes += u.summary.totalMinutes;
    total.totalLateMinutes += u.summary.totalLateMinutes;
    total.lateSessions += u.summary.lateSessions;
    total.leaveDays += u.summary.leaveDays;
    total.absentSessions += u.summary.absentSessions;
    total.missingCheckouts += u.summary.missingCheckouts;
    return { id: u.id, name: u.name, summary: u.summary };
  });
  return { rows, total };
}

export interface AttendanceExport {
  from: JalaliDate;
  to: JalaliDate;
  mode: ExportMode;
  users: ExportUser[];
  overall: OverallSummary;
}

function gregorianDateStr(j: JalaliDate): string {
  const g = jalaliToGregorian(j.jy, j.jm, j.jd);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${g.getFullYear()}-${pad(g.getMonth() + 1)}-${pad(g.getDate())}`;
}

function weekdayName(j: JalaliDate): string {
  const g = jalaliToGregorian(j.jy, j.jm, j.jd);
  // ظهر UTC تا نام روز هفته به منطقهٔ زمانی اجراکننده حساس نباشد
  const noonUtc = new Date(Date.UTC(g.getFullYear(), g.getMonth(), g.getDate(), 12));
  return new Intl.DateTimeFormat("fa-IR", { timeZone: "UTC", weekday: "long" }).format(noonUtc);
}

function iso(v: Date | string | null): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function buildAttendanceExport(input: {
  users: { id: string; name: string }[];
  records: ExportRecord[];
  leaves: ExportLeave[];
  from: JalaliDate;
  to: JalaliDate;
  settings: AttendanceSettings;
  today: JalaliDate;
  mode?: ExportMode;
}): AttendanceExport {
  const { users, records, leaves, from, to, settings, today } = input;
  const dayCount = jalaliRangeDays(from, to);
  const days = Array.from({ length: dayCount }, (_, i) => {
    const jalali = addJalaliDays(from, i);
    return { jalali, date: gregorianDateStr(jalali), weekday: weekdayName(jalali) };
  });

  const outUsers: ExportUser[] = users.map((u) => {
    const myRecords = records.filter((r) => r.userId === u.id);
    const myLeaves = leaves.filter((l) => l.userId === u.id);
    const summary: ExportUserSummary = {
      presentDays: 0,
      totalMinutes: 0,
      totalLateMinutes: 0,
      lateSessions: 0,
      leaveDays: 0,
      absentSessions: 0,
      missingCheckouts: 0,
    };

    const rows: ExportDayRow[] = days.map((day) => {
      const dayLeaves = myLeaves.filter((l) => l.date === day.date);
      const leaveLabel =
        dayLeaves.length === 0
          ? null
          : dayLeaves.some((l) => l.scope === "FULL_DAY")
            ? LEAVE_SCOPE_LABELS.FULL_DAY
            : dayLeaves.map((l) => LEAVE_SCOPE_LABELS[l.scope]).join(" و ");
      const leaveReason = dayLeaves.map((l) => l.reason).filter(Boolean).join(" · ") || null;
      if (dayLeaves.length > 0) summary.leaveDays++;

      let dayMinutes = 0;
      let hasCheckIn = false;
      const cell = (session: AttendanceSessionKey): ExportSessionCell => {
        const rec = myRecords.find((r) => r.date === day.date && r.session === session);
        const checkInAt = iso(rec?.checkInAt ?? null);
        const checkOutAt = iso(rec?.checkOutAt ?? null);
        const lateMinutes = Math.max(0, rec?.lateMinutes ?? 0);
        if (checkInAt) {
          hasCheckIn = true;
          dayMinutes += sessionMinutes(checkInAt, checkOutAt) ?? 0;
          if (lateMinutes > 0) {
            summary.lateSessions++;
            summary.totalLateMinutes += lateMinutes;
          }
          if (!checkOutAt) summary.missingCheckouts++;
          return {
            checkInAt,
            checkOutAt,
            lateMinutes,
            checkOutBySystem: rec?.checkOutBySystem ?? false,
            status: checkOutAt ? "حاضر" : "خروج ثبت نشده",
          };
        }
        const onLeave = dayLeaves.some((l) => leaveCoversSession(l.scope, session));
        if (onLeave) {
          return { checkInAt: null, checkOutAt: null, lateMinutes: 0, checkOutBySystem: false, status: "مرخصی" };
        }
        if (!isWorkingDay(day.jalali, settings)) {
          return { checkInAt: null, checkOutAt: null, lateMinutes: 0, checkOutBySystem: false, status: "تعطیل" };
        }
        if (isOptionalSession(day.jalali, session)) {
          return { checkInAt: null, checkOutAt: null, lateMinutes: 0, checkOutBySystem: false, status: "دل‌بخواه" };
        }
        if (compareJalali(day.jalali, today) < 0) {
          summary.absentSessions++;
          return { checkInAt: null, checkOutAt: null, lateMinutes: 0, checkOutBySystem: false, status: "غایب" };
        }
        return { checkInAt: null, checkOutAt: null, lateMinutes: 0, checkOutBySystem: false, status: "—" };
      };

      const morning = cell("MORNING");
      const evening = cell("EVENING");
      if (hasCheckIn) summary.presentDays++;
      summary.totalMinutes += dayMinutes;
      return {
        date: day.date,
        jalali: day.jalali,
        weekday: day.weekday,
        morning,
        evening,
        leaveLabel,
        leaveReason,
        dayMinutes,
      };
    });

    return { id: u.id, name: u.name, rows, summary };
  });

  return { from, to, mode: input.mode ?? "detail", users: outUsers, overall: buildOverallSummary(outUsers) };
}
