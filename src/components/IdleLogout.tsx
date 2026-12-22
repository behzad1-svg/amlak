"use client";

import { useEffect, useRef } from "react";
import {
  IDLE_CHECK_INTERVAL_MS,
  IDLE_STORAGE_KEY,
  IDLE_TIMEOUT_MS,
  isIdleExpired,
  readLastActivity,
  recordActivity,
  shouldRecordActivity,
  shouldSendHeartbeat,
} from "@/lib/idleTimeout";

/** رویدادهایی که فعالیت کاربر شمرده می‌شوند. */
const ACTIVITY_EVENTS = ["pointerdown", "mousemove", "keydown", "touchstart", "wheel", "scroll"] as const;

/**
 * خروج خودکار پس از ۲۰ دقیقه بی‌فعالیتی (بهزاد ۱۴۰۵/۰۹/۰۱).
 * در layout داشبورد سوار می‌شود، پس روی همهٔ صفحه‌های واردشده فعال است و
 * روی صفحهٔ ورود نیست. چیزی رندر نمی‌کند.
 * آخرین فعالیت در localStorage مشترک بین تب‌هاست، پس فعالیت در یک تب،
 * تب‌های دیگر را هم زنده نگه می‌دارد.
 * (۱۴۰۵/۰۹/۰۲، بهزاد — برای همه:) هنگام بازشدن صفحه هم اول بررسی می‌شود:
 * اگر از آخرین فعالیت بیش از ۲۰ دقیقه گذشته باشد (مثلاً بعد از خاموش و
 * روشن‌کردن سیستم)، نشست بسته می‌شود؛ تایمر فقط وقتی تازه می‌شود که
 * آخرین فعالیت هنوز تازه باشد.
 */
export function IdleLogout() {
  const lastRecordedRef = useRef<number>(0);
  const lastActivityRef = useRef<number>(0);
  const loggingOutRef = useRef(false);
  const lastHeartbeatRef = useRef<number>(0);

  useEffect(() => {
    const now = Date.now();

    const doLogout = async () => {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      try {
        // خروج بی‌فعالیتی: فقط کوکی همین مرورگر پاک می‌شود؛ نشست‌های
        // دستگاه‌های دیگر دست نخورده می‌مانند (برخلاف خروج دستی که همهٔ
        // توکن‌ها را با tokenVersion باطل می‌کند).
        await fetch("/api/auth/logout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idle: true }),
        });
      } catch {
        // حتی اگر درخواست نرسد، به صفحهٔ ورود برو؛ پروکسی نشست را بررسی می‌کند
      } finally {
        const next = window.location.pathname + window.location.search;
        window.location.replace(`/login?next=${encodeURIComponent(next)}`);
      }
    };

    // بررسی هنگام بازشدن صفحه، پیش از تازه‌کردن تایمر: اگر از آخرین فعالیت
    // بیش از ۲۰ دقیقه گذشته باشد، نشست منقضی شده است — حتی اگر مرورگر یا
    // سیستم در این میان خاموش و روشن شده باشد. مقدار گم‌شده/نامعتبر یعنی
    // «منقضی نشده»، تا کاربر تازه‌واردشده بی‌دلیل بیرون انداخته نشود.
    if (isIdleExpired(readLastActivity(), now, IDLE_TIMEOUT_MS)) {
      void doLogout();
      return;
    }

    lastActivityRef.current = now;
    lastRecordedRef.current = now;
    // بارگذاری همین صفحه خودش یک درخواست به سرور بوده؛ ضربان از همین‌جا شمرده می‌شود
    lastHeartbeatRef.current = now;
    recordActivity(now);

    const checkIdle = () => {
      if (loggingOutRef.current) return;
      const stored = readLastActivity();
      const last = Math.max(lastActivityRef.current, stored ?? 0);
      if (isIdleExpired(last, Date.now(), IDLE_TIMEOUT_MS)) {
        void doLogout();
        return;
      }
      // ضربان فعالیت: فقط اگر کاربر بعد از ضربان قبلی واقعاً فعال بوده و تب
      // دیده می‌شود؛ بی‌فعالیتی واقعی هیچ ضربانی نمی‌فرستد و خروج ۲۰ دقیقه‌ای
      // سر جایش می‌ماند. کار طولانی روی گوشی (کارت تحویل) نشست را زنده نگه می‌دارد.
      const at = Date.now();
      if (shouldSendHeartbeat({
        lastActivityMs: last,
        lastHeartbeatMs: lastHeartbeatRef.current,
        nowMs: at,
        visible: !document.hidden,
      })) {
        lastHeartbeatRef.current = at;
        void fetch("/api/auth/activity", { method: "POST" }).catch(() => {
          // نرسیدن ضربان فقط یعنی ضربان بعدی دوباره تلاش می‌کند
          lastHeartbeatRef.current = at - 60 * 1000;
        });
      }
    };

    const noteActivity = () => {
      const at = Date.now();
      lastActivityRef.current = at;
      if (shouldRecordActivity(lastRecordedRef.current, at)) {
        lastRecordedRef.current = at;
        recordActivity(at);
      }
    };

    // فعالیت در تب دیگر (رویداد storage) هم این تب را زنده نگه می‌دارد
    const onStorage = (e: StorageEvent) => {
      if (e.key === IDLE_STORAGE_KEY) {
        const at = e.newValue ? Number(e.newValue) : NaN;
        if (Number.isFinite(at) && at > 0) {
          lastActivityRef.current = Math.max(lastActivityRef.current, at);
        }
      }
    };

    // وقتی تب دوباره دیده می‌شود، بی‌درنگ بررسی کن (تایمر در تب مخفی کند می‌شود)
    const onVisibility = () => {
      if (!document.hidden) checkIdle();
    };

    ACTIVITY_EVENTS.forEach((ev) => window.addEventListener(ev, noteActivity, { passive: true }));
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(checkIdle, IDLE_CHECK_INTERVAL_MS);
    return () => {
      ACTIVITY_EVENTS.forEach((ev) => window.removeEventListener(ev, noteActivity));
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
    // فقط یک بار هنگام mount — توابع داخلی عمداً در deps نیستند
  }, []);

  return null;
}
