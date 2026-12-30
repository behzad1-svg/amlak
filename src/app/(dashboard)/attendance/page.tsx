// صفحهٔ مدیر «حضور و غیاب»: جدول امروز همهٔ مشاوران، گزارش حضور (هفتگی/ماهانه) و
// تنظیمات (مرکز دفتر، شعاع، ساعت شیفت‌ها، جمعه غیرکاری).
// فقط مدیر می‌بیند؛ مشاور حضور خودش را از کارت داشبورد ثبت می‌کند.
"use client";
import { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/layout/Header";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SaveButton } from "@/components/ui/SaveButton";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input, Label, Select, NumberInput } from "@/components/ui/Input";
import { PageError, PageSkeleton } from "@/components/ui/LoadState";
import { useRole } from "@/hooks/useRole";
import { apiJson, errorMessage } from "@/lib/api";
import { toEnDigits, toFaDigits } from "@/lib/utils";
import { formatJalali, formatJalaliDayMonth, formatTehranTime, getTodayJalali, MONTH_NAMES } from "@/lib/jalali";
import {
  addJalaliDays,
  formatMinutes,
  groupLeaveItems,
  getWeekSaturday,
  SESSION_STATUS_LABELS,
  type SessionStatus,
} from "@/lib/attendance";

type SessionKey = "MORNING" | "EVENING";

interface SessionView {
  session: SessionKey;
  start: string;
  end: string;
  status: SessionStatus;
  checkInAt: string | null;
  checkOutAt: string | null;
  /** خروج توسط سیستم بسته شده (خروج خودکار پس از مهلت) — نه توسط خود مشاور */
  checkOutBySystem: boolean;
  /** ورود ثبت شده ولی خروج نه، و مهلت خروج گذشته — «مشاور خروج نزده» */
  checkoutMissed: boolean;
  lateMinutes: number | null;
  lateReason: string | null;
  checkOutReason: string | null;
  leaveReason: string | null;
  checkInMethod: string | null;
  checkInAccuracyM: number | null;
}

interface TodayData {
  dateLabel: string;
  isWorkingDay: boolean;
  settings: { morningStart: string; morningEnd: string; eveningStart: string; eveningEnd: string; radiusM: number };
  users: { id: string; name: string; role: string; sessions: Record<SessionKey, SessionView> }[];
}

interface ReportData {
  month: string;
  monthLabel: string;
  workingDays: number;
  users: { id: string; name: string; totalMinutes: number; presentDays: number; lateSessions: number; leaveDays: number; absentDays: number; missingCheckouts: number }[];
}

interface WeeklyDay {
  date: string;
  jalali: { jy: number; jm: number; jd: number };
  weekday: string;
}

interface WeeklyUser {
  id: string;
  name: string;
  totalMinutes: number;
  presentDays: number;
  missingCheckouts: number;
  absentSessions: number;
  totalLateMinutes: number;
  days: { date: string; minutes: number; missingCheckout: boolean; leave: boolean }[];
}

interface WeeklyData {
  week: string;
  weekLabel: string;
  days: WeeklyDay[];
  users: WeeklyUser[];
}

/** شنبهٔ هفتهٔ جاری به‌صورت "YYYY-MM-DD" شمسی — پیش‌فرض گزارش هفتگی. */
function currentWeekString(): string {
  const s = getWeekSaturday(getTodayJalali());
  return `${s.jy}-${String(s.jm).padStart(2, "0")}-${String(s.jd).padStart(2, "0")}`;
}

/** جابه‌جایی هفته به تعداد هفته — برای دکمه‌های هفتهٔ قبل/بعد. */
function shiftWeek(w: string, deltaWeeks: number): string {
  const [jy, jm, jd] = w.split("-").map(Number);
  const d = addJalaliDays({ jy, jm, jd }, deltaWeeks * 7);
  return `${d.jy}-${String(d.jm).padStart(2, "0")}-${String(d.jd).padStart(2, "0")}`;
}

interface LeaveItem {
  id: string;
  userId: string;
  userName: string;
  date: string;
  scope: string;
  scopeLabel: string;
  reason: string | null;
  /** ساعت دقیق ثبت مرخصی */
  createdAt: string;
}

interface AttendanceSettings {
  officeLat: number;
  officeLng: number;
  radiusM: number;
  officeIp: string | null;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  fridayOff: boolean;
}

/** یک آی‌پیِ یادگرفته‌شدهٔ دفتر با تاریخ انقضا و نامِ یادگیرنده. */
interface LearnedIpItem {
  ip: string;
  learnedAt: string;
  expiresAt: string;
  learnedFromUserName: string | null;
  source: string;
}

function timeHHMM(iso: string | null): string {
  if (!iso) return "—";
  return formatTehranTime(new Date(iso));
}

/** تاریخ و ساعت تهران (روز و ماه شمسی + ساعت) — برای نمایش انقضای آی‌پیِ یادگرفته‌شده. */
function formatTehranDateTime(iso: string): string {
  return `${formatJalaliDayMonth(iso)} ساعت ${formatTehranTime(new Date(iso))}`;
}

/** رنگ برچسب وضعیت یک شیفت — حاضر سبز، دیرکرد کهربایی، غایب اناری، مرخصی آبی.
    همه از توکن‌های برنامه‌اند تا در تم تاریک هم خوانا بمانند. */
function statusClass(status: SessionStatus): string {
  if (status === "done" || status === "working") return "font-bold text-[var(--sea)]";
  if (status === "late") return "font-bold text-[var(--amber)]";
  if (status === "absent") return "font-bold text-[var(--pomegranate)]";
  if (status === "leave") return "font-bold text-[#2F5D8A]";
  return "text-[var(--ink-3)]";
}

/** نقطهٔ انار — امضای اقلام عقب‌افتاده (خروج ثبت‌نشده) و تاریخ امروز. */
function PomegranateDot() {
  return <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--pomegranate)]" />;
}

/** یک شیفت در یک سلول: ساعت ورود/خروج و وضعیت — بدون ستون‌های جدا. */
function ShiftCell({ s }: { s: SessionView }) {
  if (s.status === "leave") {
    return (
      <div>
        <span className={statusClass(s.status)}>{SESSION_STATUS_LABELS[s.status]}</span>
      </div>
    );
  }
  if (!s.checkInAt && (s.status === "open" || s.status === "upcoming" || s.status === "off" || s.status === "optional")) {
    return <span className={statusClass(s.status)}>{SESSION_STATUS_LABELS[s.status]}</span>;
  }
  return (
    <div>
      <div>
        ورود {timeHHMM(s.checkInAt)}
        {(s.lateMinutes ?? 0) > 0 ? <span className="font-bold text-[var(--amber)]"> ({toFaDigits(String(s.lateMinutes))} دقیقه دیر)</span> : ""}
        {s.checkOutAt ? (
          <>
            {" · "}خروج {timeHHMM(s.checkOutAt)}
            {s.checkOutBySystem ? <span className="text-[var(--ink-3)]"> (سیستم)</span> : ""}
          </>
        ) : s.checkoutMissed ? (
          <>{" · "}
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--pomegranate)]">
              <PomegranateDot />
              مشاور خروج نزده
            </span>
          </>
        ) : (
          <>{" · "}خروج —</>
        )}
      </div>
      <div className={statusClass(s.status)}>{SESSION_STATUS_LABELS[s.status]}</div>
      {s.checkInMethod ? (
        <div className="text-[11px] text-[var(--ink-3)]">
          روش ورود: {s.checkInMethod === "WIFI_IP" ? "وای‌فای دفتر" : s.checkInMethod === "OWNER" ? "مدیر" : "GPS"}
          {s.checkInAccuracyM !== null ? ` · دقت ±${toFaDigits(String(s.checkInAccuracyM))} متر` : ""}
        </div>
      ) : null}
    </div>
  );
}

/** ماه‌های شمسی برای انتخاب گزارش: ماه جاری و ۵ ماه پیش. */
function monthOptions(): { value: string; label: string }[] {
  const t = getTodayJalali();
  const out: { value: string; label: string }[] = [];
  let jy = t.jy;
  let jm = t.jm;
  for (let i = 0; i < 6; i++) {
    out.push({
      value: `${jy}-${String(jm).padStart(2, "0")}`,
      label: toFaDigits(`${MONTH_NAMES[jm - 1]} ${jy}`),
    });
    jm--;
    if (jm === 0) {
      jm = 12;
      jy--;
    }
  }
  return out;
}

export default function AttendancePage() {
  const { role, loading: roleLoading } = useRole();
  const [today, setToday] = useState<TodayData | null>(null);
  const [report, setReport] = useState<ReportData | null>(null);
  const [leaves, setLeaves] = useState<LeaveItem[]>([]);
  const [settings, setSettings] = useState<AttendanceSettings | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<AttendanceSettings | null>(null);
  const [learnedIps, setLearnedIps] = useState<LearnedIpItem[]>([]);
  const [removingIp, setRemovingIp] = useState<string | null>(null);
  const [month, setMonth] = useState(() => {
    const t = getTodayJalali();
    return `${t.jy}-${String(t.jm).padStart(2, "0")}`;
  });
  const [week, setWeek] = useState(currentWeekString);
  const [weekly, setWeekly] = useState<WeeklyData | null>(null);
  /** نمای گزارش حضور: هفتگی پیش‌فرض است؛ ماهانه با همان کارت عوض می‌شود. */
  const [period, setPeriod] = useState<"weekly" | "monthly">("weekly");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [locating, setLocating] = useState(false);
  const [registeringIp, setRegisteringIp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  /** بازهٔ خروجی PDF ورود و خروج — پیش‌فرض اول ماه جاری تا امروز (شمسی). */
  const [exportFrom, setExportFrom] = useState(() => {
    const t = getTodayJalali();
    return `${t.jy}/${String(t.jm).padStart(2, "0")}/01`;
  });
  const [exportTo, setExportTo] = useState(() => {
    const t = getTodayJalali();
    return `${t.jy}/${String(t.jm).padStart(2, "0")}/${String(t.jd).padStart(2, "0")}`;
  });
  /** حالت خروجی: detail = به تفکیک هر مشاور، overall = کلی یکجا. */
  const [exportMode, setExportMode] = useState<"detail" | "overall">("detail");

  const loadToday = useCallback(async () => {
    const d = await apiJson<TodayData>("/api/attendance/today");
    setToday(d);
  }, []);
  const loadReport = useCallback(async (m: string) => {
    const d = await apiJson<ReportData>(`/api/attendance/report?month=${m}`);
    setReport(d);
  }, []);
  const loadWeekly = useCallback(async (w: string) => {
    const d = await apiJson<WeeklyData>(`/api/attendance/weekly?week=${w}`);
    setWeekly(d);
  }, []);
  const loadLeaves = useCallback(async () => {
    const d = await apiJson<{ leaves: LeaveItem[] }>("/api/attendance/leave");
    setLeaves(d.leaves);
  }, []);
  const loadSettings = useCallback(async () => {
    const d = await apiJson<AttendanceSettings>("/api/attendance/settings");
    setSettings(d);
    setSettingsDraft(d);
  }, []);
  const loadLearnedIps = useCallback(async () => {
    const d = await apiJson<{ learnedIps: LearnedIpItem[] }>("/api/attendance/settings/learned-ips");
    setLearnedIps(d.learnedIps);
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([loadToday(), loadReport(month), loadSettings(), loadLeaves(), loadLearnedIps()]);
  }, [loadToday, loadReport, loadSettings, loadLeaves, loadLearnedIps, month]);

  // در حال بارگذاری = نقش هنوز معلوم نیست، یا داده‌های امروز/تنظیمات هنوز
  // نرسیده‌اند (بدون setState در افکت — مقدار در رندر محاسبه می‌شود).
  const loading = roleLoading || (role === "OWNER" && (today === null || settings === null) && loadError === null);

  useEffect(() => {
    if (roleLoading || role !== "OWNER") return;
    void (async () => {
      try {
        await loadAll();
      } catch (e) {
        setLoadError(errorMessage(e));
      }
    })();
  }, [role, roleLoading, loadAll]);

  useEffect(() => {
    if (role !== "OWNER" || !today) return;
    void (async () => {
      try {
        await loadReport(month);
      } catch (e) {
        setErr(errorMessage(e));
      }
    })();
  }, [month, role, today, loadReport]);

  useEffect(() => {
    if (role !== "OWNER" || !today) return;
    void (async () => {
      try {
        await loadWeekly(week);
      } catch (e) {
        setErr(errorMessage(e));
      }
    })();
  }, [week, role, today, loadWeekly]);

  function flash(ok: string, bad?: string) {
    setMsg(ok);
    setErr(bad ?? "");
    if (ok) setTimeout(() => setMsg(""), 3500);
  }

  async function captureOfficeLocation() {
    if (!("geolocation" in navigator)) {
      flash("", "مرورگر شما موقعیت‌یابی ندارد.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setSettingsDraft((d) =>
          d ? { ...d, officeLat: Number(pos.coords.latitude.toFixed(6)), officeLng: Number(pos.coords.longitude.toFixed(6)) } : d
        );
        flash("موقعیت فعلی گرفته شد — برای اعمال، ذخیره را بزنید.");
      },
      (e) => {
        setLocating(false);
        flash("", e.code === e.PERMISSION_DENIED ? "دسترسی به موقعیت رد شده است." : "موقعیت پیدا نشد — GPS گوشی را روشن کنید.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function registerOfficeIp() {
    setRegisteringIp(true);
    setErr("");
    try {
      const d = await apiJson<{ officeIp: string }>("/api/attendance/settings/register-office-ip", { method: "POST" });
      setSettingsDraft((draft) => (draft ? { ...draft, officeIp: d.officeIp } : draft));
      flash(`آی‌پی فعلی (${d.officeIp}) گرفته شد — برای اعمال، ذخیره را بزنید.`);
    } catch (e) {
      flash("", errorMessage(e));
    } finally {
      setRegisteringIp(false);
    }
  }

  async function removeLearnedIp(ip: string) {
    setRemovingIp(ip);
    setErr("");
    try {
      await apiJson("/api/attendance/settings/learned-ips", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip }),
      });
      setLearnedIps((list) => list.filter((x) => x.ip !== ip));
      flash("آی‌پی حذف شد.");
    } catch (e) {
      flash("", errorMessage(e));
    } finally {
      setRemovingIp(null);
    }
  }

  async function saveSettings() {
    if (!settingsDraft) return;
    setSaving(true);
    setErr("");
    try {
      const d = await apiJson<AttendanceSettings>("/api/attendance/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settingsDraft),
      });
      setSettings(d);
      setSettingsDraft(d);
      flash("تنظیمات ذخیره شد.");
      setSaved(true);
      setTimeout(() => setSaved(false), 1600);
    } catch (e) {
      flash("", errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (loading || roleLoading) return <PageSkeleton rows={3} />;
  if (loadError) return <PageError message={loadError} onRetry={() => { setLoadError(null); void loadAll().catch((e) => setLoadError(errorMessage(e))); }} />;
  if (role !== "OWNER") {
    return (
      <div>
        <Header title="حضور و غیاب" subtitle="جدول امروز، گزارش حضور و تنظیمات" />
        <div className="p-4 sm:p-6 max-w-2xl">
          <div className="rounded-[12px] bg-[var(--pomegranate-soft)] px-3 py-2 text-sm text-[var(--pomegranate)]">این صفحه فقط برای مدیر است.</div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Header title="حضور و غیاب" subtitle="جدول امروز، گزارش حضور و تنظیمات" />
      <div className="p-4 sm:p-6 max-w-[1120px] space-y-6">
        {msg && <div className="rounded-[12px] bg-[var(--sea-soft)] px-3 py-2 text-sm text-[var(--sea)]">{msg}</div>}
        {err && <div className="rounded-[12px] bg-[var(--pomegranate-soft)] px-3 py-2 text-sm text-[var(--pomegranate)]" role="alert">{err}</div>}

        {/* جدول امروز */}
        <Card className="p-0 overflow-hidden">
          <CardHeader className="px-4 pt-4">
            <CardTitle>
              امروز{" "}
              {today ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--pomegranate)]">
                  <PomegranateDot />
                  {toFaDigits(today.dateLabel)}
                </span>
              ) : (
                ""
              )}
            </CardTitle>
            {today && !today.isWorkingDay && (
              <span className="rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-2 py-0.5 text-[11px] font-bold">امروز جمعه است — روز غیرکاری</span>
            )}
            <Button size="sm" variant="outline" onClick={() => void loadToday().catch((e) => setErr(errorMessage(e)))}>به‌روز کردن</Button>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="bg-[var(--paper-2)] text-[11px] text-[var(--ink-3)]">
                  <th className="py-2.5 ps-4 text-start font-medium">مشاور</th>
                  <th className="py-2.5 text-start font-medium">صبح · {today ? toFaDigits(today.settings.morningStart) : ""}–{today ? toFaDigits(today.settings.morningEnd) : ""}</th>
                  <th className="py-2.5 text-start font-medium">عصر · {today ? toFaDigits(today.settings.eveningStart) : ""}–{today ? toFaDigits(today.settings.eveningEnd) : ""}</th>
                  <th className="py-2.5 text-start font-medium">توضیحات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {(today?.users ?? []).map((u) => {
                  const notes = [u.sessions.MORNING, u.sessions.EVENING]
                    .flatMap((s) => [s.lateReason, s.checkOutReason, s.leaveReason])
                    .filter((x): x is string => !!x);
                  return (
                    <tr key={u.id} className="hover:bg-[var(--paper-2)]/60">
                      <td className="py-3 ps-4 font-medium">{u.name}</td>
                      <td className="py-3"><ShiftCell s={u.sessions.MORNING} /></td>
                      <td className="py-3"><ShiftCell s={u.sessions.EVENING} /></td>
                      <td className="max-w-[220px] truncate py-3">{notes.length > 0 ? notes.join(" · ") : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* مرخصی‌های پیش‌رو */}
        {leaves.length > 0 && (
          <Card className="p-0 overflow-hidden">
            <CardHeader className="px-4 pt-4">
              <CardTitle>مرخصی‌های پیش‌رو</CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-[var(--paper-2)] text-[11px] text-[var(--ink-3)]">
                    <th className="py-2.5 ps-4 text-start font-medium">مشاور</th>
                    <th className="py-2.5 text-start font-medium">روز</th>
                    <th className="py-2.5 text-start font-medium">بازه</th>
                    <th className="py-2.5 text-start font-medium">ثبت شده</th>
                    <th className="py-2.5 text-start font-medium">دلیل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {groupLeaveItems(leaves).map((group) => {
                    const l = group[0];
                    const last = group[group.length - 1];
                    return (
                      <tr key={l.id} className="hover:bg-[var(--paper-2)]/60">
                        <td className="py-3 ps-4 font-medium">{l.userName}</td>
                        <td className="py-3">
                          {group.length === 1
                            ? formatJalali(l.date)
                            : `از ${formatJalali(l.date)} تا ${formatJalali(last.date)} (${toFaDigits(String(group.length))} روز)`}
                        </td>
                        <td className="py-3">{l.scopeLabel}</td>
                        <td className="whitespace-nowrap py-3">
                          {formatJalali(l.createdAt)} ساعت <bdi dir="ltr">{formatTehranTime(new Date(l.createdAt))}</bdi>
                        </td>
                        <td className="max-w-[220px] truncate py-3">{l.reason ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* گزارش حضور — یک کارت، دو نما: هفتگی و ماهانه؛ با دکمه عوض می‌شود */}
        <Card className="p-0 overflow-hidden">
          <CardHeader className="px-4 pt-4">
            <CardTitle>
              گزارش حضور{" "}
              {period === "weekly"
                ? weekly
                  ? `· ${toFaDigits(weekly.weekLabel)}`
                  : ""
                : report
                  ? `· ${toFaDigits(report.monthLabel)}`
                  : ""}
            </CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={period === "monthly" ? "primary" : "outline"} onClick={() => setPeriod("monthly")}>
                ماهانه
              </Button>
              <Button size="sm" variant={period === "weekly" ? "primary" : "outline"} onClick={() => setPeriod("weekly")}>
                هفتگی
              </Button>
              {period === "weekly" ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => setWeek((w) => shiftWeek(w, -1))}>هفتهٔ قبل</Button>
                  <Button size="sm" variant="outline" onClick={() => setWeek(currentWeekString())}>هفتهٔ جاری</Button>
                  <Button size="sm" variant="outline" onClick={() => setWeek((w) => shiftWeek(w, 1))}>هفتهٔ بعد</Button>
                </>
              ) : (
                <Select value={month} onChange={(e) => setMonth(e.target.value)} className="w-[160px]">
                  {monthOptions().map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              )}
            </div>
          </CardHeader>
          {period === "monthly" ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="bg-[var(--paper-2)] text-[11px] text-[var(--ink-3)]">
                      <th className="py-2.5 ps-4 text-start font-medium">مشاور</th>
                      <th className="py-2.5 text-center font-medium">حاضر</th>
                      <th className="py-2.5 text-center font-medium">دیرکرد (شیفت)</th>
                      <th className="py-2.5 text-center font-medium">مرخصی</th>
                      <th className="py-2.5 text-center font-medium">غایب</th>
                      <th className="py-2.5 text-center font-medium">خروج ثبت نشده</th>
                      <th className="py-2.5 text-center font-medium">جمع ساعت ماه</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {(report?.users ?? []).map((u) => (
                      <tr key={u.id} className="hover:bg-[var(--paper-2)]/60">
                        <td className="py-3 ps-4 font-medium">{u.name}</td>
                        <td className="text-center">{toFaDigits(String(u.presentDays))}</td>
                        <td className="text-center">{toFaDigits(String(u.lateSessions))}</td>
                        <td className="text-center">{u.leaveDays > 0 ? <span className="font-bold text-[#2F5D8A]">{toFaDigits(String(u.leaveDays))}</span> : "۰"}</td>
                        <td className="text-center">{u.absentDays > 0 ? <span className="font-bold text-[var(--pomegranate)]">{toFaDigits(String(u.absentDays))}</span> : "۰"}</td>
                        <td className="text-center">{u.missingCheckouts > 0 ? <span className="font-bold text-[var(--pomegranate)]">{toFaDigits(String(u.missingCheckouts))}</span> : "۰"}</td>
                        <td className="py-3 text-center font-bold">{toFaDigits(formatMinutes(u.totalMinutes))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {report && (
                <p className="px-4 pb-3 text-[11px] text-[var(--ink-3)]">
                  {toFaDigits(report.monthLabel)} · {toFaDigits(String(report.workingDays))} روز کاری · غایب فقط روزهای کاریِ گذشته شمرده می‌شود؛ امروز غایب حساب نمی‌شود؛ روز مرخصی غایب نیست. جمع ساعت ماه = مجموع (خروج − ورود) هر شیفت؛ شیفتی که خروجش ثبت نشده صفر حساب می‌شود و شمارش در ستون «خروج ثبت نشده» می‌آید. مشاوران از پرساعت‌ترین به کم‌ساعت‌ترین مرتب‌اند؛ اگر ساعت برابر بود کم‌غیبت‌ترین، بعد کم‌تاخیرترین اول است.
                </p>
              )}
            </>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="bg-[var(--paper-2)] text-[11px] text-[var(--ink-3)]">
                      <th className="py-2.5 ps-4 text-start font-medium">مشاور</th>
                      {(weekly?.days ?? []).map((d) => (
                        <th key={d.date} className="py-2.5 text-center font-medium">
                          {d.weekday} {toFaDigits(String(d.jalali.jd))}
                        </th>
                      ))}
                      <th className="py-2.5 text-center font-medium">جمع ساعت هفته</th>
                      <th className="py-2.5 text-center font-medium">شیفت غایب</th>
                      <th className="py-2.5 text-center font-medium">جمع تاخیر (دقیقه)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {(weekly?.users ?? []).map((u) => (
                      <tr key={u.id} className="hover:bg-[var(--paper-2)]/60">
                        <td className="py-3 ps-4 font-medium">{u.name}</td>
                        {u.days.map((d) => (
                          <td key={d.date} className="py-3 text-center">
                            {d.leave ? (
                              <span className="font-bold text-[#2F5D8A]">مرخصی</span>
                            ) : d.minutes > 0 ? (
                              <div>
                                <div>{toFaDigits(formatMinutes(d.minutes))}</div>
                                {d.missingCheckout && (
                                  <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[var(--pomegranate)]">
                                    <PomegranateDot />
                                    خروج ثبت نشده
                                  </div>
                                )}
                              </div>
                            ) : d.missingCheckout ? (
                              <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[var(--pomegranate)]">
                                <PomegranateDot />
                                خروج ثبت نشده
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                        ))}
                        <td className="py-3 text-center font-bold">{toFaDigits(formatMinutes(u.totalMinutes))}</td>
                        <td className="py-3 text-center">
                          {u.absentSessions > 0 ? (
                            <span className="font-bold text-[var(--pomegranate)]">{toFaDigits(String(u.absentSessions))}</span>
                          ) : (
                            "۰"
                          )}
                        </td>
                        <td className="py-3 text-center">
                          {u.totalLateMinutes > 0 ? (
                            <span className="font-bold text-[var(--amber)]">{toFaDigits(String(u.totalLateMinutes))}</span>
                          ) : (
                            "۰"
                          )}
                        </td>
                      </tr>
                    ))}
                    {(weekly?.users?.length ?? 0) > 0 && (
                      <tr className="font-bold bg-[var(--paper-2)]">
                        <td className="py-2.5 ps-4 text-start">جمع کل</td>
                        {(weekly?.days ?? []).map((d) => {
                          const dayTotal = (weekly?.users ?? []).reduce(
                            (sum, u) => sum + (u.days.find((x) => x.date === d.date)?.minutes ?? 0),
                            0
                          );
                          return <td key={d.date} className="py-2.5 text-center">{toFaDigits(formatMinutes(dayTotal))}</td>;
                        })}
                        <td className="py-2.5 text-center">
                          {toFaDigits(formatMinutes((weekly?.users ?? []).reduce((s, u) => s + u.totalMinutes, 0)))}
                        </td>
                        <td className="py-2.5 text-center">
                          {toFaDigits(String((weekly?.users ?? []).reduce((s, u) => s + u.absentSessions, 0)))}
                        </td>
                        <td className="py-2.5 text-center">
                          {toFaDigits(String((weekly?.users ?? []).reduce((s, u) => s + u.totalLateMinutes, 0)))}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="px-4 pb-3 text-[11px] text-[var(--ink-3)]">
                جمع ساعت = مجموع (خروج − ورود) هر شیفت؛ شیفتی که خروجش ثبت نشده صفر حساب می‌شود و قرمز مشخص است. غایب فقط شیفت‌های روزهای گذشته است؛ امروز و روزهای آینده غایب نیستند؛ عصر پنجشنبه دل‌بخواه است و غایب نمی‌شود؛ روز مرخصی نه غایب است نه تاخیر. مشاوران از پرساعت‌ترین به کم‌ساعت‌ترین مرتب‌اند؛ اگر ساعت برابر بود کم‌غیبت‌ترین، بعد کم‌تاخیرترین اول است.
              </p>
            </>
          )}
        </Card>

        {/* خروجی PDF ورود و خروج — فقط مدیر؛ بازهٔ تاریخ شمسی انتخاب می‌شود */}
        <Card className="p-4 space-y-3">
          <h3 className="font-bold text-[14px]">خروجی PDF ورود و خروج</h3>
          <p className="text-[12px] text-[var(--ink-3)]">
            بازهٔ تاریخ شمسی را انتخاب کنید؛ خروجی همهٔ بچه‌ها با نام، روز، ساعت ورود و خروج، تاخیر و مرخصی در صفحهٔ چاپ باز می‌شود و از آنجا PDF می‌گیرید.
            «به تفکیک هر مشاور» جدول روزبه‌روز هر نفر است؛ «کلی یکجا» همهٔ مشاورها را در یک جدول با ردیف جمع کل می‌آورد.
          </p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="حالت خروجی">
            {([
              { value: "detail", label: "به تفکیک هر مشاور" },
              { value: "overall", label: "کلی یکجا" },
            ] as const).map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={exportMode === o.value}
                onClick={() => setExportMode(o.value)}
                className={
                  exportMode === o.value
                    ? "rounded-full border border-[var(--sea)] bg-[var(--sea)] px-3 py-1.5 text-[12px] font-bold text-white morph-state pressable"
                    : "rounded-full border border-[var(--line-2)] bg-[var(--sea-soft)] px-3 py-1.5 text-[12px] font-bold text-[var(--ink-2)] morph-state pressable"
                }
              >
                {o.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label htmlFor="att-export-from">از تاریخ</Label>
              <Input id="att-export-from" value={toFaDigits(exportFrom)} onChange={(e) => setExportFrom(toEnDigits(e.target.value))} placeholder="۱۴۰۵/۰۹/۰۱" className="w-[140px] text-center" />
            </div>
            <div>
              <Label htmlFor="att-export-to">تا تاریخ</Label>
              <Input id="att-export-to" value={toFaDigits(exportTo)} onChange={(e) => setExportTo(toEnDigits(e.target.value))} placeholder="۱۴۰۵/۰۹/۳۰" className="w-[140px] text-center" />
            </div>
            <Button
              onClick={() => {
                const from = exportFrom.trim().replace(/\//g, "-");
                const to = exportTo.trim().replace(/\//g, "-");
                window.open(`/attendance/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&mode=${exportMode}`, "_blank");
              }}
            >
              گرفتن خروجی PDF
            </Button>
          </div>
        </Card>

        {/* تنظیمات — جمع‌شونده؛ کم تغییر می‌کند */}
        {settingsDraft && (
          <>
            <Button variant="sea" size="sm" onClick={() => setShowSettings((v) => !v)}>
              {showSettings ? "بستن تنظیمات" : "تنظیمات حضور و غیاب"}
            </Button>
            {showSettings && (
          <Card className="p-4 space-y-4">
            <h3 className="font-bold text-[14px]">تنظیمات حضور و غیاب</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="att-lat">عرض جغرافیایی دفتر</Label>
                <Input id="att-lat" keepLatinDigits dir="ltr" inputMode="decimal" value={settingsDraft.officeLat} onChange={(e) => setSettingsDraft({ ...settingsDraft, officeLat: Number(e.target.value) || 0 })} />
              </div>
              <div>
                <Label htmlFor="att-lng">طول جغرافیایی دفتر</Label>
                <Input id="att-lng" keepLatinDigits dir="ltr" inputMode="decimal" value={settingsDraft.officeLng} onChange={(e) => setSettingsDraft({ ...settingsDraft, officeLng: Number(e.target.value) || 0 })} />
              </div>
              <div>
                <Label htmlFor="att-radius">شعاع مجاز (متر)</Label>
                <NumberInput id="att-radius" value={settingsDraft.radiusM} onChange={(e) => setSettingsDraft({ ...settingsDraft, radiusM: Number(e.target.value) || 0 })} />
              </div>
              <div className="flex items-end">
                <Button variant="sea" disabled={locating} onClick={() => void captureOfficeLocation()}>
                  {locating ? "در حال گرفتن موقعیت…" : "ثبت موقعیت فعلی به‌عنوان دفتر"}
                </Button>
              </div>
              <div>
                <Label htmlFor="att-ip">آی‌پی استاتیک دفتر</Label>
                <Input id="att-ip" keepLatinDigits dir="ltr" inputMode="decimal" value={settingsDraft.officeIp ?? ""} onChange={(e) => setSettingsDraft({ ...settingsDraft, officeIp: e.target.value || null })} placeholder="آی‌پی استاتیک دفتر" />
                <p className="mt-1 text-[11px] text-[var(--ink-3)]">ورود با وای‌فای دفتر بدون GPS؛ خالی یعنی ورود با IP خاموش است.</p>
              </div>
              <div className="flex items-end">
                <Button variant="sea" disabled={registeringIp} onClick={() => void registerOfficeIp()}>
                  {registeringIp ? "در حال گرفتن آی‌پی…" : "ثبت IP فعلی"}
                </Button>
              </div>
              <div className="sm:col-span-2">
                <div className="text-[13px] font-bold">آی‌پی‌های یادگرفته‌شدهٔ دفتر</div>
                <p className="mt-1 text-[11px] text-[var(--ink-3)]">
                  وقتی هر مشاوری با GPS دقیق داخل دفتر ورود می‌زند، آی‌پیِ وای‌فایِ آن لحظه یاد گرفته می‌شود و ۴۸ ساعت اعتبار دارد؛ اگر آی‌پیِ مودم عوض شد، اولین ورودِ GPSدارِ داخل دفتر آی‌پیِ تازه را بدون تغییر دستی یاد می‌گیرد — وابسته به ورود مدیر نیست.
                </p>
                {learnedIps.length === 0 ? (
                  <p className="mt-2 text-[12px] text-[var(--ink-3)]">هنوز آی‌پی‌ای یاد گرفته نشده است.</p>
                ) : (
                  <ul className="mt-2 space-y-1">
                    {learnedIps.map((item) => (
                      <li key={item.ip} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--line)] px-2 py-1.5 text-[12px]">
                        <span dir="ltr" className="font-bold">{item.ip}</span>
                        <span className="text-[var(--ink-3)]">
                          منبع: {item.source === "OWNER" ? "مدیر" : "GPS"} · آخرین مشاهده: {formatTehranDateTime(item.learnedAt)} · تا {formatTehranDateTime(item.expiresAt)}
                          {item.learnedFromUserName ? ` · یادگیرنده: ${item.learnedFromUserName}` : ""}
                        </span>
                        <Button size="sm" variant="ghost" disabled={removingIp === item.ip} onClick={() => void removeLearnedIp(item.ip)}>
                          {removingIp === item.ip ? "در حال حذف…" : "حذف"}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <Label htmlFor="att-m-start">شروع شیفت صبح</Label>
                <Input id="att-m-start" dir="ltr" value={toFaDigits(settingsDraft.morningStart)} onChange={(e) => setSettingsDraft({ ...settingsDraft, morningStart: toEnDigits(e.target.value) })} placeholder="۰۹:۰۰" />
              </div>
              <div>
                <Label htmlFor="att-m-end">پایان شیفت صبح</Label>
                <Input id="att-m-end" dir="ltr" value={toFaDigits(settingsDraft.morningEnd)} onChange={(e) => setSettingsDraft({ ...settingsDraft, morningEnd: toEnDigits(e.target.value) })} placeholder="۱۳:۰۰" />
              </div>
              <div>
                <Label htmlFor="att-e-start">شروع شیفت عصر</Label>
                <Input id="att-e-start" dir="ltr" value={toFaDigits(settingsDraft.eveningStart)} onChange={(e) => setSettingsDraft({ ...settingsDraft, eveningStart: toEnDigits(e.target.value) })} placeholder="۱۷:۰۰" />
              </div>
              <div>
                <Label htmlFor="att-e-end">پایان شیفت عصر</Label>
                <Input id="att-e-end" dir="ltr" value={toFaDigits(settingsDraft.eveningEnd)} onChange={(e) => setSettingsDraft({ ...settingsDraft, eveningEnd: toEnDigits(e.target.value) })} placeholder="۲۱:۰۰" />
              </div>
            </div>
            <div className="flex items-center gap-2 text-[13px] cursor-pointer" onClick={() => setSettingsDraft({ ...settingsDraft, fridayOff: !settingsDraft.fridayOff })}>
              <Checkbox
                checked={settingsDraft.fridayOff}
                onChange={(v) => setSettingsDraft({ ...settingsDraft, fridayOff: v })}
                label="جمعه روز غیرکاری است"
              />
              جمعه روز غیرکاری است
            </div>
            <div className="flex gap-2">
              <SaveButton state={saving ? "saving" : saved ? "success" : "idle"} idleLabel="ذخیره تنظیمات" onClick={() => void saveSettings()} />
              {settings && (
                <Button variant="ghost" disabled={saving} onClick={() => setSettingsDraft(settings)}>بازگردانی</Button>
              )}
            </div>
          </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
