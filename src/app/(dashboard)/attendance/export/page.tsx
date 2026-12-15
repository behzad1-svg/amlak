// صفحهٔ چاپ خروجی PDF ورود و خروج — فقط مدیر؛ داده از
// /api/attendance/export می‌آید (مشاور آنجا ۴۰۳ می‌گیرد و اینجا هم خطا می‌بیند).
// مدیر با چاپ مرورگر PDF می‌گیرد، مثل قراردادها.
"use client";
import { useEffect, useState } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/Button";
import { PageError, PageSkeleton } from "@/components/ui/LoadState";
import { apiJson, errorMessage } from "@/lib/api";
import { toFaDigits } from "@/lib/utils";
import { formatTehranTime, MONTH_NAMES, toPersianDigits } from "@/lib/jalali";
import { formatMinutes } from "@/lib/attendance";
import type { AttendanceExport, ExportSessionCell } from "@/lib/attendanceExport";

function jalaliLabel(j: { jy: number; jm: number; jd: number }): string {
  return toPersianDigits(`${j.jd} ${MONTH_NAMES[j.jm - 1]} ${j.jy}`);
}

function timeLabel(iso: string | null): string {
  return iso ? formatTehranTime(new Date(iso)) : "—";
}

/** یک شیفت در جدول چاپ: ورود/خروج و وضعیت، تاخیر و خروج سیستمی مشخص. */
function SessionCell({ s }: { s: ExportSessionCell }) {
  if (!s.checkInAt) {
    return <span className={s.status === "غایب" ? "att-exp-absent" : s.status === "مرخصی" ? "att-exp-leave" : ""}>{s.status}</span>;
  }
  return (
    <span>
      {timeLabel(s.checkInAt)} تا {timeLabel(s.checkOutAt)}
      {s.checkOutBySystem ? " (سیستم)" : ""}
      {s.lateMinutes > 0 ? <span className="att-exp-late"> · {toFaDigits(String(s.lateMinutes))} دقیقه دیر</span> : ""}
      {s.status === "خروج ثبت نشده" ? <span className="att-exp-absent"> · خروج ثبت نشده</span> : ""}
    </span>
  );
}

export default function AttendanceExportPage() {
  const [data, setData] = useState<AttendanceExport | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    const mode = params.get("mode") === "overall" ? "overall" : "detail";
    void (async () => {
      try {
        const d = await apiJson<AttendanceExport>(
          `/api/attendance/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&mode=${mode}`
        );
        setData(d);
      } catch (e) {
        setLoadError(errorMessage(e));
      }
    })();
  }, []);

  if (loadError) {
    return (
      <div>
        <Header title="خروجی ورود و خروج" subtitle="فقط برای مدیر" />
        <div className="p-4 sm:p-6 max-w-2xl">
          <PageError message={loadError} />
        </div>
      </div>
    );
  }
  if (!data) return <PageSkeleton rows={3} />;

  return (
    <div>
      <div className="print:hidden">
        <Header title="خروجی ورود و خروج" subtitle="پیش‌نمایش چاپ — برای گرفتن PDF دکمهٔ چاپ را بزنید" />
      </div>
      <div className="p-4 sm:p-6 print:p-0">
        <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
          <Button onClick={() => window.print()}>چاپ / گرفتن PDF</Button>
          <span className="text-[12px] text-[var(--ink-3)]">در پنجرهٔ چاپ، مقصد را «Save as PDF» انتخاب کنید.</span>
        </div>

        <div className="attendance-export mx-auto max-w-[210mm] bg-white p-[8mm] text-neutral-900 shadow-sm ring-1 ring-neutral-200 print:shadow-none print:ring-0">
          <div className="att-exp-head">
            <div className="att-exp-title">گزارش ورود و خروج — مشاور املاک ساج</div>
            <div className="att-exp-range">
              از {jalaliLabel(data.from)} تا {jalaliLabel(data.to)}
              {data.mode === "overall" ? " — کلی یکجا" : " — به تفکیک هر مشاور"}
            </div>
          </div>

          {data.mode === "overall" ? (
            <div className="att-exp-overall-wrap">
            <table className="att-exp-table att-exp-overall">
              <thead>
                <tr>
                  <th>نام مشاور</th>
                  <th>روز حاضر</th>
                  <th>جمع ساعت حضور</th>
                  <th>تاخیر</th>
                  <th>مرخصی (روز)</th>
                  <th>غیبت (شیفت)</th>
                  <th>خروج ثبت‌نشده (شیفت)</th>
                </tr>
              </thead>
              <tbody>
                {data.overall.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="att-exp-overall-name">{r.name}</td>
                    <td>{toFaDigits(String(r.summary.presentDays))}</td>
                    <td>{toFaDigits(formatMinutes(r.summary.totalMinutes))}</td>
                    <td>
                      {r.summary.lateSessions > 0 ? (
                        <span className="att-exp-late">
                          {toFaDigits(String(r.summary.lateSessions))} شیفت ({toFaDigits(String(r.summary.totalLateMinutes))} دقیقه)
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{r.summary.leaveDays > 0 ? <span className="att-exp-leave">{toFaDigits(String(r.summary.leaveDays))}</span> : "—"}</td>
                    <td>{r.summary.absentSessions > 0 ? <span className="att-exp-absent">{toFaDigits(String(r.summary.absentSessions))}</span> : "—"}</td>
                    <td>{r.summary.missingCheckouts > 0 ? <span className="att-exp-absent">{toFaDigits(String(r.summary.missingCheckouts))}</span> : "—"}</td>
                  </tr>
                ))}
                <tr className="att-exp-summary att-exp-total">
                  <td>جمع کل ({toFaDigits(String(data.overall.rows.length))} نفر)</td>
                  <td>{toFaDigits(String(data.overall.total.presentDays))}</td>
                  <td>{toFaDigits(formatMinutes(data.overall.total.totalMinutes))}</td>
                  <td>
                    {toFaDigits(String(data.overall.total.lateSessions))} شیفت ({toFaDigits(String(data.overall.total.totalLateMinutes))} دقیقه)
                  </td>
                  <td>{toFaDigits(String(data.overall.total.leaveDays))}</td>
                  <td>{toFaDigits(String(data.overall.total.absentSessions))}</td>
                  <td>{toFaDigits(String(data.overall.total.missingCheckouts))}</td>
                </tr>
              </tbody>
            </table>
            </div>
          ) : null}

          {data.mode === "detail" ? data.users.map((u) => (
            <section key={u.id} className="att-exp-user">
              <h2 className="att-exp-name">{u.name}</h2>
              <table className="att-exp-table">
                <thead>
                  <tr>
                    <th>روز</th>
                    <th>تاریخ</th>
                    <th>شیفت صبح (ورود تا خروج)</th>
                    <th>شیفت عصر (ورود تا خروج)</th>
                    <th>مرخصی</th>
                    <th>جمع ساعت روز</th>
                  </tr>
                </thead>
                <tbody>
                  {u.rows.map((r) => (
                    <tr key={r.date}>
                      <td>{r.weekday}</td>
                      <td>{jalaliLabel(r.jalali)}</td>
                      <td><SessionCell s={r.morning} /></td>
                      <td><SessionCell s={r.evening} /></td>
                      <td>
                        {r.leaveLabel ? (
                          <span className="att-exp-leave">
                            {r.leaveLabel}
                            {r.leaveReason ? ` — ${r.leaveReason}` : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{r.dayMinutes > 0 ? toFaDigits(formatMinutes(r.dayMinutes)) : "—"}</td>
                    </tr>
                  ))}
                  <tr className="att-exp-summary">
                    <td colSpan={6}>
                      جمع‌بندی {u.name}: حاضر {toFaDigits(String(u.summary.presentDays))} روز · جمع ساعت{" "}
                      {toFaDigits(formatMinutes(u.summary.totalMinutes))} · تاخیر {toFaDigits(String(u.summary.lateSessions))} شیفت (
                      {toFaDigits(String(u.summary.totalLateMinutes))} دقیقه) · مرخصی {toFaDigits(String(u.summary.leaveDays))} روز ·
                      غایب {toFaDigits(String(u.summary.absentSessions))} شیفت · خروج ثبت‌نشده{" "}
                      {toFaDigits(String(u.summary.missingCheckouts))} شیفت
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          )) : null}

          <p className="att-exp-note">
            جمع ساعت هر روز مجموع (خروج − ورود) دو شیفت است؛ شیفتی که خروجش ثبت نشده صفر حساب شده و مشخص است. غایب فقط شیفتِ روز
            کاریِ گذشته است که ورود و مرخصی ندارد؛ عصر پنجشنبه دل‌بخواه است و غایب نمی‌شود.
          </p>
        </div>
      </div>
    </div>
  );
}
