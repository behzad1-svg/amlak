// کارت «حضور امروز» در داشبورد — برای همهٔ کاربران واردشده.
// ورود/خروج با GPS گوشی ثبت می‌شود؛ اگر GPS در دسترس نباشد، ورود با
// وای‌فای دفتر (آی‌پی استاتیک دفتر) هم ثبت می‌شود. بدون عکس و بدون تشخیص چهره.
// اگر ورود دیر باشد، یک فیلد آزاد «دلیل تاخیر:» نشان داده می‌شود و
// مشاور دلیلش را خودش می‌نویسد — هیچ گزینهٔ آماده‌ای نیست.
"use client";
import { useCallback, useEffect, useState } from "react";
import { Check, Clock3 } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Label, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { JalaliDatePicker } from "@/components/ui/JalaliDatePicker";
import { apiJson, ApiError, errorMessage } from "@/lib/api";
import { toEnDigits, toFaDigits } from "@/lib/utils";
import { formatJalali, formatTehranTime } from "@/lib/jalali";
import {
  CHECKIN_CUTOFF,
  checkinCutoffMin,
  CHECKOUT_REASON_MAX,
  findOwnRow,
  groupLeaveItems,
  formatMinutes,
  LATE_GRACE_MINUTES,
  needsCheckoutConfirm,
  LATE_REASON_MAX,
  LEAVE_REASON_MAX,
  LEAVE_SCOPE_LABELS,
  type LeaveScope,
} from "@/lib/attendance";

type SessionKey = "MORNING" | "EVENING";
type SessionStatus = "done" | "working" | "late" | "absent" | "open" | "upcoming" | "off" | "leave" | "optional";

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
  checkInDistanceM: number | null;
  checkInMethod: string | null;
  checkInAccuracyM: number | null;
  checkOutAccuracyM: number | null;
  checkOutReason: string | null;
  checkOutDistanceM: number | null;
  leaveReason: string | null;
}

interface LeaveItem {
  id: string;
  userId: string;
  userName: string;
  date: string;
  scope: LeaveScope;
  scopeLabel: string;
  reason: string | null;
  /** ساعت دقیق ثبت مرخصی */
  createdAt: string;
}

interface TodayData {
  dateLabel: string;
  isWorkingDay: boolean;
  settings: { morningStart: string; morningEnd: string; eveningStart: string; eveningEnd: string; radiusM: number };
  users: { id: string; name: string; role: string; sessions: Record<SessionKey, SessionView> }[];
}

const STATUS_LABEL: Record<SessionStatus, string> = {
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

function timeHHMM(iso: string | null): string {
  if (!iso) return "—";
  return formatTehranTime(new Date(iso));
}

/** دقیقه‌های اکنون تهران — برای اینکه بدانیم ورود دیر است یا نه.
 *  از همان هلپر ساعت تهران استفاده می‌کند تا قالب‌بندی زمان یکدست بماند. */
function nowTehranMinutes(): number {
  const [h, m] = toEnDigits(formatTehranTime(new Date())).split(":").map(Number);
  return h * 60 + m;
}

function hhmmToMin(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

/** بهترین خوانش GPS در حداکثر ۱۰ ثانیه — watchPosition تا رسیدن به
 *  دقت ≤۳۵ متر ادامه می‌دهد و بهترین (کم‌خطاترین) خوانش را نگه می‌دارد؛
 *  یک خوانش تکی داخل ساختمان زیاد پرش دارد. */
function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("مرورگر شما موقعیت‌یابی ندارد."));
      return;
    }
    let best: GeolocationPosition | null = null;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      navigator.geolocation.clearWatch(watchId);
      clearTimeout(timer);
      if (best) resolve(best);
      else reject(new Error("موقعیت پیدا نشد — GPS گوشی را روشن کنید و دوباره تلاش کنید."));
    };
    const timer = setTimeout(finish, 10000);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
        if (pos.coords.accuracy <= 35) finish();
      },
      (err) => {
        if (best) { finish(); return; }
        if (settled) return;
        settled = true;
        navigator.geolocation.clearWatch(watchId);
        clearTimeout(timer);
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error("دسترسی به موقعیت رد شده است — از تنظیمات مرورگر اجازه بدهید و دوباره تلاش کنید."));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error("دریافت موقعیت طول کشید — دوباره تلاش کنید."));
        } else {
          reject(new Error("موقعیت پیدا نشد — GPS گوشی را روشن کنید و دوباره تلاش کنید."));
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

export function AttendanceTodayCard() {
  const [data, setData] = useState<TodayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<SessionKey | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  // فیلد دلیل تاخیر — فقط برای شیفتی که ورودش دیر است باز می‌شود
  const [reasonFor, setReasonFor] = useState<SessionKey | null>(null);
  const [reason, setReason] = useState("");
  // خروج از بیرون محدوده — اول پیام + فیلد دلیل، بعد ثبت با دلیل
  const [outOfRangeFor, setOutOfRangeFor] = useState<SessionKey | null>(null);
  // تأیید خروج زودهنگام — خروج در ۱۵ دقیقه اول بعد از ورود اول پاپ‌آپ
  // «مطمئنی؟» می‌گیرد تا دست اشتباهی خروج نزند (قانون بهزاد ۲۵ آذر ۱۴۰۵)
  const [confirmCheckoutFor, setConfirmCheckoutFor] = useState<SessionKey | null>(null);
  // پاپ‌آپ بسته‌شدن ورود — فقط وقتی مشاور بعد از ساعت ۱۱ صبح / ۷ عصر
  // دکمهٔ ورود را می‌زند (قانون بهزاد ۵ دی ۱۴۰۵)؛ جایی نوشته نمی‌شود.
  const [cutoffPopupFor, setCutoffPopupFor] = useState<{ session: SessionKey; optional: boolean } | null>(null);
  const [outReason, setOutReason] = useState("");
  const [pendingPos, setPendingPos] = useState<{ lat: number; lng: number; accuracyM?: number } | null>(null);
  const [outDistanceM, setOutDistanceM] = useState<number | null>(null);
  // مرخصی — بدون تایید مدیر؛ مهلت: روز قبل، یا در خودِ روز تا یک ساعت پس از شروع شیفت
  const [myLeaves, setMyLeaves] = useState<LeaveItem[]>([]);
  // ساعت حضور هفتهٔ جاریِ کاربرِ واردشده — ردیفش در پاسخ هفتگی با
  // شناسهٔ جلسه پیدا می‌شود، نه با ردیف اولِ فهرست مرتب‌شده
  const [weekly, setWeekly] = useState<{ totalMinutes: number; missingCheckouts: number; absentSessions: number; totalLateMinutes: number } | null>(null);
  // شناسهٔ کاربرِ واردشده — از /api/auth/me؛ کارتِ «حضور امروز» همیشه
  // مالِ همین کاربر است، چه مشاور باشد چه مدیر.
  const [meId, setMeId] = useState<string | null>(null);
  // خرابی /api/auth/me — ثانویه است، ولی نباید کارت را بی‌صدا ناپدید کند
  const [meFailed, setMeFailed] = useState(false);
  const [leaveDate, setLeaveDate] = useState<string | null>(null);
  const [leaveToDate, setLeaveToDate] = useState<string | null>(null);
  const [leaveScope, setLeaveScope] = useState<LeaveScope>("FULL_DAY");
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveBusy, setLeaveBusy] = useState(false);

  const loadLeaves = useCallback(async () => {
    try {
      const d = await apiJson<{ leaves: LeaveItem[] }>("/api/attendance/leave");
      setMyLeaves(d.leaves);
    } catch {
      // فهرست مرخصی فرعی است؛ خطایش کارت حضور را خراب نمی‌کند
    }
  }, []);

  const load = useCallback(async () => {
    // کاربرِ واردشده — شناسه‌اش از /api/auth/me می‌آید، نه از ردیف اولِ
    // /today: برای مدیر /today همهٔ مشاوران را برمی‌گرداند (مرتب به نام)
    // و ردیف اول مالِ مشاور دیگری است (باگ ۸ آذر: کارت مدیر ساج ساعت
    // آرتین حمیدی را نشان می‌داد).
    let me: string | undefined;
    try {
      const [d, m] = await Promise.all([
        apiJson<TodayData>("/api/attendance/today"),
        apiJson<{ user?: { id: string } }>("/api/auth/me").catch((e) => {
          console.error("[attendance] /api/auth/me failed:", e);
          return null;
        }),
      ]);
      setData(d);
      setLoadError(null);
      setMeFailed(m === null);
      me = m?.user?.id;
      setMeId(me ?? null);
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
    try {
      const w = await apiJson<{ users: { id: string; totalMinutes: number; missingCheckouts: number; absentSessions: number; totalLateMinutes: number }[] }>("/api/attendance/weekly");
      const row = me ? findOwnRow(w.users, me) : null;
      // ردیفِ خودم پیدا نشد ولی شناسه معلوم است → صفر نشان بده، هرگز
      // ساعتِ مشاورِ دیگری را نشان نده.
      setWeekly(row ?? (me ? { totalMinutes: 0, missingCheckouts: 0, absentSessions: 0, totalLateMinutes: 0 } : null));
    } catch {
      // ساعت هفتگی فرعی است؛ خطایش کارت حضور را خراب نمی‌کند
    }
  }, []);

  useEffect(() => {
    void (async () => { await load(); await loadLeaves(); })();
  }, [load, loadLeaves]);

  // به‌روزرسانی دوره‌ای تا دکمهٔ خروج پس از مهلت، بدون رفرش دستی ناپدید شود.
  useEffect(() => {
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [load]);

  function flash(ok: string, bad?: string) {
    setMsg(ok);
    setErr(bad ?? "");
    if (ok) setTimeout(() => setMsg(""), 3500);
  }

  async function submitCheckIn(sessionKey: SessionKey, reasonText: string) {
    setBusy(sessionKey);
    setErr("");
    try {
      // اول GPS؛ اگر موقعیت در دسترس نبود، بدون مختصات می‌فرستیم و سرور
      // از روی آی‌پی دفتر (وای‌فای دفتر) بررسی می‌کند.
      let lat: number | undefined;
      let lng: number | undefined;
      let accuracyM: number | undefined;
      try {
        const pos = await getPosition();
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
        accuracyM = Math.round(pos.coords.accuracy);
      } catch {
        // بدون GPS ادامه بده — سرور آی‌پی را چک می‌کند
      }
      await apiJson("/api/attendance/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(lat !== undefined && lng !== undefined ? { lat, lng, accuracyM } : {}),
          reason: reasonText.trim() || undefined,
        }),
      });
      setReasonFor(null);
      setReason("");
      flash("ورود ثبت شد.");
      await load();
    } catch (e) {
      // اگر در فاصلهٔ باز بودن فرم دلیل، ساعت از مهلت ورود گذشت، همان
      // پاپ‌آپ بسته‌شدن ورود را نشان بده، نه خطای متنی.
      if (errorMessage(e).includes("مهلت ورود")) {
        setReasonFor(null);
        setCutoffPopupFor({ session: sessionKey, optional: false });
      } else {
        flash("", errorMessage(e));
      }
    } finally {
      setBusy(null);
    }
  }

  async function onCheckIn(sessionKey: SessionKey, start: string, status: SessionStatus) {
    // از ساعت ۱۱ صبح / ۷ عصر به بعد ورود بسته است — پاپ‌آپ، بدون GPS و دلیل
    if (nowTehranMinutes() >= checkinCutoffMin(sessionKey)) {
      setCutoffPopupFor({ session: sessionKey, optional: status === "optional" });
      return;
    }
    // ورود دیر است؟ ۲۰ دقیقهٔ اول پس از شروع شیفت دیرکرد حساب نمی‌شود؛
    // فقط پس از آن اول دلیل را بگیر، بعد موقعیت و ثبت
    if (nowTehranMinutes() > hhmmToMin(start) + LATE_GRACE_MINUTES) {
      setReasonFor(sessionKey);
      setErr("");
      return;
    }
    await submitCheckIn(sessionKey, "");
  }

  async function submitCheckOut(sessionKey: SessionKey, reasonText: string, pos: { lat: number; lng: number; accuracyM?: number }) {
    setBusy(sessionKey);
    setErr("");
    try {
      await apiJson("/api/attendance/check-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: pos.lat, lng: pos.lng, accuracyM: pos.accuracyM, reason: reasonText.trim() || undefined }),
      });
      setOutOfRangeFor(null);
      setOutReason("");
      setPendingPos(null);
      setOutDistanceM(null);
      flash("خروج ثبت شد.");
      await load();
    } catch (e) {
      // بیرون محدودهٔ دفتر: خروج دلیل می‌خواهد، نه ردِ کامل
      if (e instanceof ApiError && e.data?.outOfRange === true) {
        setPendingPos(pos);
        setOutOfRangeFor(sessionKey);
        setOutDistanceM(typeof e.data.distanceM === "number" ? e.data.distanceM : null);
        return;
      }
      flash("", errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  // کلیک «ثبت خروج»: در ۱۵ دقیقه اول بعد از ورود اول تأیید می‌گیرد؛
  // بعد از آن مستقیم. تأیید همین‌جا یک بار گرفته می‌شود و مسیرهای
  // بیرون‌محدوده و بدون GPS داخل doCheckOut ادامه‌اش می‌دهند، بدون
  // تأیید دوباره.
  function onCheckOut(sessionKey: SessionKey, checkInAt: string | null) {
    if (needsCheckoutConfirm(checkInAt)) {
      setConfirmCheckoutFor(sessionKey);
      return;
    }
    void doCheckOut(sessionKey);
  }

  async function doCheckOut(sessionKey: SessionKey) {
    setBusy(sessionKey);
    setErr("");
    try {
      const pos = await getPosition();
      await submitCheckOut(sessionKey, "", { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: Math.round(pos.coords.accuracy) });
    } catch (e) {
      // اگر موقعیت در دسترس نبود، خروج بدون موقعیت هم قبول است
      if (e instanceof Error && e.message.includes("موقعیت")) {
        try {
          await apiJson("/api/attendance/check-out", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          });
          flash("خروج ثبت شد.");
          await load();
          return;
        } catch (e2) {
          flash("", errorMessage(e2));
        }
      } else {
        flash("", errorMessage(e));
      }
    } finally {
      setBusy(null);
    }
  }

  async function submitLeave() {
    if (!leaveDate) {
      flash("", "اول تاریخ شروع مرخصی را انتخاب کن.");
      return;
    }
    setLeaveBusy(true);
    setErr("");
    try {
      const res = await apiJson<{ createdCount: number; message: string }>("/api/attendance/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateIso: leaveDate,
          // تا تاریخ خالی یعنی تک‌روزه (از = تا)
          toDateIso: leaveToDate ?? leaveDate,
          scope: leaveScope,
          reason: leaveReason.trim() || undefined,
        }),
      });
      setLeaveDate(null);
      setLeaveToDate(null);
      setLeaveReason("");
      setErr(""); setMsg(res.message || "مرخصی ثبت شد.");
      await loadLeaves();
      await load();
    } catch (e) {
      flash("", errorMessage(e));
    } finally {
      setLeaveBusy(false);
    }
  }

  async function cancelLeave(id: string) {
    setLeaveBusy(true);
    setErr("");
    try {
      await apiJson(`/api/attendance/leave?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      flash("مرخصی لغو شد.");
      await loadLeaves();
      await load();
    } catch (e) {
      flash("", errorMessage(e));
    } finally {
      setLeaveBusy(false);
    }
  }

  if (loading) return null;
  if (loadError || !data) return null;
  if (meFailed) {
    return (
      <Card className="p-4">
        <p className="text-[13px] text-red-700">شناسه شما بارگذاری نشد — کارت حضور نمی‌تواند ردیف شما را پیدا کند.</p>
        <div className="mt-2">
          <Button size="sm" onClick={() => void load()}>
            تلاش دوباره
          </Button>
        </div>
      </Card>
    );
  }
  // کارتِ خودم: با شناسهٔ جلسه پیدا می‌شود. فقط وقتی فهرست یک‌نفره است
  // (مشاور: فقط خودش) ردیف اول همان خودم است؛ اگر شناسه معلوم نبود و
  // فهرست چندنفره بود، کارتِ مشاورِ دیگری را نشان نمی‌دهیم.
  const me = meId ? findOwnRow(data.users, meId) : (data.users.length === 1 ? data.users[0] : null);
  if (!me) return null;
  const sessions: SessionView[] = [me.sessions.MORNING, me.sessions.EVENING];

  return (
    <Card className="p-0">
      {/* بدون overflow-hidden: پاپ‌آور تقویم باید از کارت بیرون بزند، وگرنه روزهای پایین تقویم بریده می‌شوند */}
      <CardHeader className="px-4 pt-4">
        <CardTitle className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--sea)] text-white"><Clock3 className="h-4 w-4" /></span>
          حضور امروز
        </CardTitle>
        <span className="rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-2 py-0.5 text-[11px] font-bold">{toFaDigits(data.dateLabel)}</span>
      </CardHeader>
      <div className="px-4 pb-4 space-y-3">
        {!data.isWorkingDay ? (
          <p className="py-2 text-center text-[13px] text-[var(--ink-3)]">امروز جمعه است — روز غیرکاری.</p>
        ) : (
          sessions.map((s) => (
            <div key={s.session} className="rounded-xl border border-[var(--line)] bg-[var(--paper-2)] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-bold">
                    شیفت {s.session === "MORNING" ? "صبح" : "عصر"} · {toFaDigits(s.start)} تا {toFaDigits(s.end)}
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--ink-3)]">
                    وضعیت: {STATUS_LABEL[s.status]}
                    {s.checkInAt ? ` · ورود ${timeHHMM(s.checkInAt)}` : ""}
                    {s.checkOutAt ? ` · خروج ${timeHHMM(s.checkOutAt)}${s.checkOutBySystem ? " (سیستم)" : ""}` : ""}
                    {(s.lateMinutes ?? 0) > 0 ? ` · تاخیر ${toFaDigits(String(s.lateMinutes ?? 0))} دقیقه` : ""}
                    {s.lateReason ? ` · دلیل: ${s.lateReason}` : ""}
                    {s.checkOutReason ? ` · دلیل خروج: ${s.checkOutReason}` : ""}
                    {s.checkInMethod ? ` · روش ورود: ${s.checkInMethod === "WIFI_IP" ? "وای‌فای دفتر" : s.checkInMethod === "OWNER" ? "مدیر" : "GPS"}` : ""}
                    {s.checkInAccuracyM !== null && s.checkInAccuracyM !== undefined ? ` · دقت GPS ±${toFaDigits(String(s.checkInAccuracyM))} متر` : ""}
                    {s.status === "leave" && s.leaveReason ? ` · ${s.leaveReason}` : ""}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  {!s.checkInAt &&
                    (s.status === "open" ||
                      ((s.status === "absent" || s.status === "optional") && nowTehranMinutes() <= hhmmToMin(s.end))) && (
                    <Button size="sm" variant="sea" disabled={busy !== null} onClick={() => void onCheckIn(s.session, s.start, s.status)}>
                      {busy === s.session ? "در حال ثبت…" : "ثبت ورود"}
                    </Button>
                  )}
                  {s.checkInAt && !s.checkOutAt && !s.checkoutMissed && (
                    <Button size="sm" variant="danger" disabled={busy !== null} onClick={() => onCheckOut(s.session, s.checkInAt)}>
                      {busy === s.session ? "در حال ثبت…" : "ثبت خروج"}
                    </Button>
                  )}
                  {s.checkInAt && !s.checkOutAt && s.checkoutMissed && (
                    <span className="text-[12px] font-bold text-[var(--pomegranate)]">مشاور خروج نزده</span>
                  )}
                  {s.checkOutAt && <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[var(--sea)]"><Check className="h-3.5 w-3.5" /> ثبت شد</span>}
                </div>
              </div>
              {reasonFor === s.session && (
                <div className="mt-3 space-y-2 rounded-xl border border-[var(--line)] bg-white p-3">
                  <Label htmlFor={`late-reason-${s.session}`}>دلیل تاخیر:</Label>
                  <Input
                    id={`late-reason-${s.session}`}
                    value={reason}
                    maxLength={LATE_REASON_MAX}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="مثلا بازدید بودم"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" variant="sea" disabled={busy !== null} onClick={() => void submitCheckIn(s.session, reason)}>
                      {busy === s.session ? "در حال ثبت…" : "ثبت ورود"}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => { setReasonFor(null); setReason(""); }}>
                      انصراف
                    </Button>
                  </div>
                </div>
              )}
              {outOfRangeFor === s.session && (
                <div className="mt-3 space-y-2 rounded-xl border border-[var(--line)] bg-white p-3">
                  <p className="text-[13px] font-bold">
                    شما خارج از محدوده دفتر هستید
                    {outDistanceM !== null ? ` — فاصله‌تان ${toFaDigits(String(outDistanceM))} متر است` : ""}.
                  </p>
                  <Label htmlFor={`checkout-reason-${s.session}`}>دلیل خروج:</Label>
                  <Input
                    id={`checkout-reason-${s.session}`}
                    value={outReason}
                    maxLength={CHECKOUT_REASON_MAX}
                    onChange={(e) => setOutReason(e.target.value)}
                    placeholder="مثلا بازدید بودم"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" variant="danger" disabled={busy !== null || !outReason.trim() || !pendingPos} onClick={() => pendingPos && void submitCheckOut(s.session, outReason, pendingPos)}>
                      {busy === s.session ? "در حال ثبت…" : "ثبت خروج"}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => { setOutOfRangeFor(null); setOutReason(""); setPendingPos(null); setOutDistanceM(null); }}>
                      انصراف
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
        {msg && <p className="text-[13px] font-medium text-[var(--sea)]">{msg}</p>}
        {err && <p className="text-[13px] font-medium text-red-700">{err}</p>}
        {weekly && (
          <p className="text-[13px] text-[var(--ink-3)]">
            ساعت حضور این هفته: <span className="font-bold text-[var(--ink)]">{toFaDigits(formatMinutes(weekly.totalMinutes))}</span>
            {weekly.absentSessions > 0 ? (
              <span className="font-bold text-[var(--pomegranate)]"> · {toFaDigits(String(weekly.absentSessions))} شیفت غایب</span>
            ) : ""}
            {weekly.totalLateMinutes > 0 ? (
              <span className="font-bold text-[var(--amber)]"> · تاخیر {toFaDigits(String(weekly.totalLateMinutes))} دقیقه</span>
            ) : ""}
            {weekly.missingCheckouts > 0 ? (
              <span className="font-bold text-[var(--pomegranate)]"> · {toFaDigits(String(weekly.missingCheckouts))} شیفت خروج ثبت نشده</span>
            ) : ""}
          </p>
        )}
        <p className="text-[11px] text-[var(--ink-3)]">
          ورود فقط داخل شعاع {toFaDigits(String(data.settings.radiusM))} متری دفتر ثبت می‌شود؛ اگر به وای‌فای دفتر وصل باشید، ورود حتی بدون GPS هم ثبت می‌شود.
        </p>

        {/* ثبت مرخصی — بدون تایید مدیر */}
        <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] p-3">
          <div className="text-[13px] font-bold">ثبت مرخصی</div>
          <p className="text-[11px] text-[var(--ink-3)]">
            مرخصی را باید روز قبل ثبت کنی، یا در خودِ روز حداکثر تا یک ساعت پس از شروع شیفت؛ بعد از آن سیستم اجازه نمی‌دهد.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <Label htmlFor="leave-date">از تاریخ</Label>
              <JalaliDatePicker id="leave-date" value={leaveDate} onChange={setLeaveDate} placeholder="انتخاب روز" />
            </div>
            <div className="min-w-0">
              <Label htmlFor="leave-to-date">تا تاریخ</Label>
              <JalaliDatePicker id="leave-to-date" value={leaveToDate} onChange={setLeaveToDate} placeholder="همان روز" />
            </div>
          </div>
          <p className="text-[11px] text-[var(--ink-3)]">
            برای مرخصی چندروزه «تا تاریخ» را هم انتخاب کن؛ جمعه‌ها خودکار رد می‌شوند. خالی بماند یعنی فقط همان یک روز.
          </p>
          <div>
            <div>
              <Label htmlFor="leave-scope">بازه</Label>
              <Select id="leave-scope" value={leaveScope} onChange={(e) => setLeaveScope(e.target.value as LeaveScope)}>
                {(Object.keys(LEAVE_SCOPE_LABELS) as LeaveScope[]).map((k) => (
                  <option key={k} value={k}>{LEAVE_SCOPE_LABELS[k]}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="leave-reason">دلیل (اختیاری)</Label>
            <Input
              id="leave-reason"
              value={leaveReason}
              maxLength={LEAVE_REASON_MAX}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="مثلا کار شخصی"
            />
          </div>
          <div>
            <Button size="sm" disabled={leaveBusy || !leaveDate} onClick={() => void submitLeave()}>
              {leaveBusy ? "در حال ثبت…" : "ثبت مرخصی"}
            </Button>
          </div>
          {myLeaves.length > 0 && (
            <ul className="space-y-2 pt-1 text-[13px]">
              {groupLeaveItems(myLeaves).map((group) => {
                const first = group[0];
                const last = group[group.length - 1];
                return (
                  <li key={first.id} className="rounded-lg border border-[var(--line)] bg-[var(--paper)] p-2">
                    <span className="block min-w-0">
                      {first.userId !== meId ? `${first.userName} · ` : ""}
                      {group.length === 1
                        ? formatJalali(first.date)
                        : `از ${formatJalali(first.date)} تا ${formatJalali(last.date)} (${toFaDigits(String(group.length))} روز)`}
                      {" · "}{first.scopeLabel}
                      {first.reason ? ` · ${first.reason}` : ""}
                      <span className="block text-[11px] text-[var(--ink-3)]">
                        ثبت شده: {formatJalali(first.createdAt)} ساعت <bdi dir="ltr">{formatTehranTime(new Date(first.createdAt))}</bdi>
                      </span>
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {group.map((l) => (
                        <Button key={l.id} size="sm" variant="danger" disabled={leaveBusy} onClick={() => void cancelLeave(l.id)}>
                          لغو مرخصی {formatJalali(l.date)}
                        </Button>
                      ))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {confirmCheckoutFor && (
          <Modal onClose={() => setConfirmCheckoutFor(null)} ariaLabel="تأیید ثبت خروج">
            <div className="space-y-4">
              <p className="text-[15px] font-bold">مطمئنی می‌خوای خروج بزنی؟</p>
              <p className="text-[13px] text-[var(--ink-3)]">
                تازه ورود زدی — هنوز ۱۵ دقیقه از ورودت نگذشته. اگه دستت اشتباهی به دکمه خروج خورده، انصراف رو بزن.
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setConfirmCheckoutFor(null)}>
                  انصراف
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy !== null}
                  onClick={() => {
                    const key = confirmCheckoutFor;
                    setConfirmCheckoutFor(null);
                    void doCheckOut(key);
                  }}
                >
                  بله، خروج ثبت شود
                </Button>
              </div>
            </div>
          </Modal>
        )}
        {cutoffPopupFor && (
          <Modal onClose={() => setCutoffPopupFor(null)} ariaLabel="امکان ورود نیست">
            <div className="space-y-4">
              <p className="text-[15px] font-bold">امکان ورود نیست</p>
              <p className="text-[13px] text-[var(--ink-3)]">
                از ساعت {toFaDigits(CHECKIN_CUTOFF[cutoffPopupFor.session])} به بعد ورود ثبت نمی‌شود
                {cutoffPopupFor.optional ? "." : " و این شیفت غیبت محسوب می‌شود."}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="sea" onClick={() => setCutoffPopupFor(null)}>
                  متوجه شدم
                </Button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </Card>
  );
}
