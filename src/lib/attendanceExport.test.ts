import { describe, expect, it } from "vitest";
import {
  buildAttendanceExport,
  buildOverallSummary,
  parseExportMode,
  parseJalaliDateParam,
  validateExportRange,
} from "./attendanceExport";
import type { AttendanceSettings } from "./attendance";

const settings: AttendanceSettings = {
  officeLat: 0,
  officeLng: 0,
  radiusM: 100,
  officeIp: null,
  morningStart: "09:00",
  morningEnd: "13:00",
  eveningStart: "17:00",
  eveningEnd: "21:00",
  fridayOff: true,
};

// شنبه ۲۱ آذر ۱۴۰۵ تا دوشنبه ۲۳ آذر ۱۴۰۵ (میلادی 2026-12-12 تا 2026-12-14)
const from = { jy: 1405, jm: 9, jd: 21 };
const to = { jy: 1405, jm: 9, jd: 23 };
const today = { jy: 1405, jm: 9, jd: 24 };

function build() {
  return buildAttendanceExport({
    users: [
      { id: "u1", name: "مشاور یک" },
      { id: "u2", name: "مشاور دو" },
    ],
    records: [
      {
        userId: "u1",
        date: "2026-12-12",
        session: "MORNING",
        checkInAt: "2026-12-12T05:45:00.000Z", // ۰۹:۱۵ تهران
        checkOutAt: "2026-12-12T09:30:00.000Z", // ۱۳:۰۰ تهران
        lateMinutes: 0,
        checkOutBySystem: false,
      },
      {
        userId: "u1",
        date: "2026-12-12",
        session: "EVENING",
        checkInAt: "2026-12-12T14:00:00.000Z", // ۱۷:۳۰ تهران
        checkOutAt: null,
        lateMinutes: 10,
        checkOutBySystem: false,
      },
      {
        userId: "u1",
        date: "2026-12-13",
        session: "MORNING",
        checkInAt: "2026-12-13T05:30:00.000Z",
        checkOutAt: "2026-12-13T09:30:00.000Z",
        lateMinutes: 0,
        checkOutBySystem: true,
      },
    ],
    leaves: [
      { userId: "u1", date: "2026-12-13", scope: "EVENING", reason: "کار شخصی" },
      { userId: "u2", date: "2026-12-14", scope: "FULL_DAY", reason: null },
    ],
    from,
    to,
    settings,
    today,
  });
}

describe("parseJalaliDateParam", () => {
  it("تاریخ شمسی با خط تیره و اسلش و رقم فارسی را می‌خواند", () => {
    expect(parseJalaliDateParam("1405-09-21")).toEqual({ jy: 1405, jm: 9, jd: 21 });
    expect(parseJalaliDateParam("۱۴۰۵/۰۹/۲۱")).toEqual({ jy: 1405, jm: 9, jd: 21 });
  });
  it("تاریخ نامعتبر را رد می‌کند", () => {
    expect(parseJalaliDateParam("1405-13-01")).toBeNull();
    expect(parseJalaliDateParam("1405-09-31")).toBeNull();
    expect(parseJalaliDateParam("")).toBeNull();
    expect(parseJalaliDateParam(null)).toBeNull();
  });
});

describe("validateExportRange", () => {
  it("بازهٔ وارونه و بیش از ۹۳ روز را رد می‌کند", () => {
    expect(validateExportRange(to, from).ok).toBe(false);
    expect(validateExportRange({ jy: 1405, jm: 1, jd: 1 }, { jy: 1405, jm: 12, jd: 29 }).ok).toBe(false);
    expect(validateExportRange(from, to).ok).toBe(true);
  });
});

describe("buildAttendanceExport", () => {
  it("نام، روز، ساعت ورود و خروج و تاخیر را برای هر نفر می‌سازد", () => {
    const out = build();
    expect(out.users.map((u) => u.name)).toEqual(["مشاور یک", "مشاور دو"]);
    const u1 = out.users[0];
    expect(u1.rows).toHaveLength(3);
    const sat = u1.rows[0];
    expect(sat.jalali).toEqual({ jy: 1405, jm: 9, jd: 21 });
    expect(sat.weekday).toBe("شنبه");
    expect(sat.morning.checkInAt).toBe("2026-12-12T05:45:00.000Z");
    expect(sat.morning.checkOutAt).toBe("2026-12-12T09:30:00.000Z");
    expect(sat.morning.status).toBe("حاضر");
    expect(sat.evening.lateMinutes).toBe(10);
    expect(sat.evening.status).toBe("خروج ثبت نشده");
    // صبح ۲۲۵ دقیقه + عصرِ بدون خروج صفر
    expect(sat.dayMinutes).toBe(225);
  });

  it("مرخصی با بازه و دلیل مشخص است و غایب حساب نمی‌شود", () => {
    const out = build();
    const u1 = out.users[0];
    const sun = u1.rows[1];
    expect(sun.evening.status).toBe("مرخصی");
    expect(sun.leaveLabel).toBe("عصر");
    expect(sun.leaveReason).toBe("کار شخصی");
    expect(sun.morning.checkOutBySystem).toBe(true);
    const u2 = out.users[1];
    expect(u2.rows[2].morning.status).toBe("مرخصی");
    expect(u2.rows[2].evening.status).toBe("مرخصی");
    expect(u2.rows[2].leaveLabel).toBe("روز کامل");
  });

  it("غیبت فقط شیفت گذشتهٔ بدون ورود و مرخصی است و جمع‌بندی درست است", () => {
    const out = build();
    const u1 = out.users[0];
    // دوشنبه ۲۳ آذر: هر دو شیفت غایب
    expect(u1.rows[2].morning.status).toBe("غایب");
    expect(u1.rows[2].evening.status).toBe("غایب");
    expect(u1.summary.presentDays).toBe(2);
    expect(u1.summary.totalMinutes).toBe(225 + 240);
    expect(u1.summary.totalLateMinutes).toBe(10);
    expect(u1.summary.leaveDays).toBe(1);
    expect(u1.summary.absentSessions).toBe(2);
    expect(u1.summary.missingCheckouts).toBe(1);
    const u2 = out.users[1];
    // شنبه و یکشنبه هر دو شیفت غایب، دوشنبه مرخصی روز کامل
    expect(u2.summary.absentSessions).toBe(4);
    expect(u2.summary.leaveDays).toBe(1);
    expect(u2.summary.presentDays).toBe(0);
  });

  it("امروز و آینده غایب نیستند", () => {
    const out = buildAttendanceExport({
      users: [{ id: "u1", name: "مشاور یک" }],
      records: [],
      leaves: [],
      from: today,
      to: { jy: 1405, jm: 9, jd: 25 },
      settings,
      today,
    });
    expect(out.users[0].summary.absentSessions).toBe(0);
    expect(out.users[0].rows[0].morning.status).toBe("—");
  });
});

describe("parseExportMode", () => {
  it("حالت تفکیکی پیش‌فرض و کلی را می‌خواند و نامعتبر را رد می‌کند", () => {
    expect(parseExportMode(null)).toBe("detail");
    expect(parseExportMode("detail")).toBe("detail");
    expect(parseExportMode("overall")).toBe("overall");
    expect(parseExportMode("bogus")).toBeNull();
  });
});

describe("buildOverallSummary — جدول کلی یکجا", () => {
  it("هر ردیف دقیقاً جمع‌بندی تفکیکی همان نفر است", () => {
    const out = build();
    const overall = buildOverallSummary(out.users);
    expect(overall.rows.map((r) => r.name)).toEqual(["مشاور یک", "مشاور دو"]);
    for (const [i, row] of overall.rows.entries()) {
      expect(row.summary).toEqual(out.users[i].summary);
    }
  });

  it("ردیف جمع کل، جمع همهٔ مشاورهاست", () => {
    const out = build();
    const overall = buildOverallSummary(out.users);
    expect(overall.total).toEqual({
      presentDays: 2,
      totalMinutes: 225 + 240,
      totalLateMinutes: 10,
      lateSessions: 1,
      leaveDays: 2,
      absentSessions: 6,
      missingCheckouts: 1,
    });
  });

  it("بدون کاربر، جمع کل صفر است", () => {
    expect(buildOverallSummary([]).rows).toEqual([]);
    expect(buildOverallSummary([]).total.totalMinutes).toBe(0);
  });
});
