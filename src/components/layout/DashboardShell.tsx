"use client";
import { useState, useEffect, createContext } from "react";
import { Menu } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { SidebarMini } from "./SidebarMini";
import { ThemeToggle } from "@/components/ThemeToggle";
import { IdleLogout } from "@/components/IdleLogout";
import { formatJalaliDayMonth, formatTehranTime, getTehranWeekdayLong } from "@/lib/jalali";

/** نقش کاربر — layout سرور آن را می‌دهد تا صفحات نیازی به فراخوانی /api/auth/me نداشته باشند (نقد ۸) */
export const RoleContext = createContext<string | null>(null);

// ساعت زندهٔ سربرگ — روز + تاریخ شمسی + ساعت تهران، کنار «سامانه CRM بنگاه»
// فقط بعد از mount رندر می‌شود تا هیدریشن سرور/کلاینت ناسازگار نشود؛ هر ۲۰ ثانیه به‌روز می‌شود.
function HeaderClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // setNow اولیه با تأخیر صفر است تا setState همگام در افکت نباشد (react-hooks/set-state-in-effect)
    const t0 = setTimeout(() => setNow(new Date()), 0);
    const t = setInterval(() => setNow(new Date()), 20000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, []);
  if (!now) return null;
  return (
    <span className="whitespace-nowrap text-[11px] text-[var(--ink-3)] sm:text-[12px]">
      {getTehranWeekdayLong(now)} {formatJalaliDayMonth(now)} · {formatTehranTime(now)}
    </span>
  );
}

export function DashboardShell({
  role,
  userName,
  unreadCount,
  unreadMatchCount,
  pendingSessionCardCount,
  canContracts,
  children,
}: {
  role?: string;
  userName?: string;
  unreadCount?: number;
  unreadMatchCount?: number;
  pendingSessionCardCount?: number;
  canContracts?: boolean;
  children: React.ReactNode;
}) {
  // حالت اولیه "hidden" است تا در اولین رندر موبایل، کشو باز دیده نشود؛
  // افکت زیر روی دسکتاپ آن را "full" می‌کند
  const [mode, setMode] = useState<"full" | "mini" | "hidden">("hidden");
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      const desktop = mql.matches;
      setIsDesktop(desktop);
      setMode(desktop ? "full" : "hidden");
    };
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  function toggleDesktop() {
    setMode((m) => (m === "full" ? "mini" : "full"));
  }
  function toggleMobile() {
    setMode((m) => (m === "hidden" ? "full" : "hidden"));
  }

  const showMini = isDesktop && mode === "mini";
  const showFull = mode === "full"; // eslint-disable-line @typescript-eslint/no-unused-vars -- kept for layout clarity
  const drawerOpen = mode === "full" && !isDesktop;

  // Escape منوی موبایل را می‌بندد (نقد ۱۰)
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMode("hidden");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);
  // عرض سایدبار دسکتاپ با کلاس (۶۴/۲۷۲/۰) — جایگزین inline style شد تا style-src-attr از CSP حذف شود.
  const sidebarWidthClass = !isDesktop ? "w-0" : mode === "mini" ? "w-16" : mode === "full" ? "w-[272px]" : "w-0";
  return (
    <RoleContext.Provider value={role ?? null}>
    <IdleLogout />
    <div className="flex min-h-screen bg-[var(--paper)]">
      {/* Desktop: inline sidebar — full or mini. sticky is on the aside itself: an overflow-hidden ancestor would break sticky, so the aside carries sticky + h-screen. The aside itself scrolls (overflow-y-auto) so the whole menu stays reachable on short screens; its own overflow does not break its own stickiness. */}
      <aside className={`print:hidden hidden lg:flex lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen overflow-y-auto border-l border-[var(--line)] bg-white transition-[width] duration-200 ease-out ${sidebarWidthClass}`}>
        {showMini ? <SidebarMini role={role} userName={userName} unreadCount={unreadCount} unreadMatchCount={unreadMatchCount} pendingSessionCardCount={pendingSessionCardCount} canContracts={canContracts} onExpand={toggleDesktop} /> : <Sidebar role={role} userName={userName} unreadCount={unreadCount} unreadMatchCount={unreadMatchCount} pendingSessionCardCount={pendingSessionCardCount} canContracts={canContracts} />}
      </aside>

      {/* Mobile: overlay + drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-30 bg-[rgba(22,26,36,0.32)] backdrop-blur-[2px] drawer-overlay lg:hidden" onClick={() => setMode("hidden")} />
      )}
      <div
        inert={!drawerOpen}
        aria-hidden={!drawerOpen}
        className={`print:hidden fixed inset-y-0 right-0 z-40 flex w-[272px] flex-col bg-white border-l border-[var(--line)] shadow-xl pb-[env(safe-area-inset-bottom,0px)] transition-transform lg:hidden ${
          drawerOpen ? "translate-x-0 duration-[250ms] ease-drawer" : "translate-x-full duration-200 ease-out"
        }`}
      >
        <Sidebar role={role} userName={userName} unreadCount={unreadCount} unreadMatchCount={unreadMatchCount} pendingSessionCardCount={pendingSessionCardCount} canContracts={canContracts} onClose={() => setMode("hidden")} />
      </div>

      {/* Main */}
      <div className="flex flex-1 flex-col min-w-0">
        <div className="print:hidden sticky top-0 z-20 flex min-h-[calc(52px+env(safe-area-inset-top,0px))] items-center gap-2 border-b sm:gap-3 border-[var(--line)] bg-white/85 px-3 pt-[env(safe-area-inset-top,0px)] backdrop-blur">
          <button
            onClick={isDesktop ? toggleDesktop : toggleMobile}
            className="rounded-[12px] border border-[var(--line)] bg-white p-2 hover:bg-[var(--paper-2)] pressable"
            aria-label="تغییر نمایش منو"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="whitespace-nowrap text-[13px] font-extrabold tracking-tight">املاک ساج</span>
          <span className="hidden sm:inline text-[11px] text-[var(--ink-3)]">بوشهر · SAJ</span>
          <span className="mr-auto hidden sm:inline text-[12px] text-[var(--ink-3)]">سامانه CRM بنگاه</span>
          <HeaderClock />
          <ThemeToggle />
        </div>
        <div className="flex-1 bg-[var(--paper)]">{children}</div>
      </div>
    </div>
    </RoleContext.Provider>
  );
}
