import { describe, expect, it } from "vitest";
import {
  addJalaliDays,
  aggregateWeeklyHours,
  canRequestLeave,
  checkoutDeadlineInstant,
  checkoutDeadlineMin,
  countMissingCheckouts,
  distanceToOffice,
  findOwnRow,
  getWeekSaturday,
  haversineMeters,
  isAutoCheckoutDue,
  isCheckoutMissed,
  isCheckoutOpen,
  isLearnedOfficeIp,
  isOfficeIp,
  isOfficeIpOrLearned,
  isOptionalSession,
  isWorkingDay,
  jalaliWeekDays,
  LEARNED_OFFICE_IP_TTL_MS,
  leaveCoversSession,
  lowAccuracyMessage,
  needsCheckoutConfirm,
  planLeaveRange,
  groupLeaveItems,
  CHECKOUT_CONFIRM_WINDOW_MINUTES,
  parseHHMM,
  resolveCheckoutSession,
  resolveSession,
  sessionEndInstant,
  sessionMinutes,
  sharesOfficeIpPrefix16,
  shouldLearnOfficeIp,
  sortReportUsers,
  sumSessionMinutes,
  tehranDateOnly,
  tehranParts,
  tehranWallTimeToDate,
  unexpiredLearnedIps,
  type AttendanceSettings,
  type LearnedOfficeIpEntry,
  type LeaveScope,
  type WeeklySessionRecord,
} from "./attendance";

const SETTINGS: AttendanceSettings = {
  officeLat: 28.96246,
  officeLng: 50.838971,
  radiusM: 100,
  officeIp: "2.183.32.111",
  morningStart: "09:00",
  morningEnd: "13:00",
  eveningStart: "17:00",
  eveningEnd: "21:00",
  fridayOff: true,
};

// تهران UTC+3:30 است؛ این لحظه‌ها به وقت تهران نوشته شده‌اند.
const atTehran = (isoTehranWall: string) => {
  // ورودی «YYYY-MM-DDTHH:mm» به وقت تهران → لحظهٔ UTC متناظر
  const [d, t] = isoTehranWall.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  return new Date(Date.UTC(y, mo - 1, da, h - 3, mi - 30));
};

describe("haversineMeters", () => {
  it("same point is zero", () => {
    expect(haversineMeters(28.96246, 50.838971, 28.96246, 50.838971)).toBe(0);
  });
  it("100 metres north of the office is ~100 m", () => {
    // یک درجه عرض جغرافیایی ≈ ۱۱۱٬۳۲۰ متر
    const d = haversineMeters(28.96246, 50.838971, 28.96246 + 100 / 111320, 50.838971);
    expect(d).toBeGreaterThan(95);
    expect(d).toBeLessThan(105);
  });
  it("1 km east of the office is ~1000 m", () => {
    const d = haversineMeters(28.96246, 50.838971, 28.96246, 50.838971 + 1000 / (111320 * Math.cos((28.96246 * Math.PI) / 180)));
    expect(d).toBeGreaterThan(950);
    expect(d).toBeLessThan(1050);
  });
  it("a point 150 m away is outside the 100 m radius", () => {
    const d = haversineMeters(28.96246, 50.838971, 28.96246 + 150 / 111320, 50.838971);
    expect(d).toBeGreaterThan(SETTINGS.radiusM);
  });
});

describe("distanceToOffice", () => {
  it("office point is inside with distance 0", () => {
    expect(distanceToOffice(28.96246, 50.838971, SETTINGS)).toEqual({ distanceM: 0, outside: false });
  });
  it("50 m north is inside the 100 m radius", () => {
    const r = distanceToOffice(28.96246 + 50 / 111320, 50.838971, SETTINGS);
    expect(r.outside).toBe(false);
    expect(r.distanceM).toBeGreaterThan(45);
    expect(r.distanceM).toBeLessThan(55);
  });
  it("150 m north is outside with distance ~150 m", () => {
    const r = distanceToOffice(28.96246 + 150 / 111320, 50.838971, SETTINGS);
    expect(r.outside).toBe(true);
    expect(r.distanceM).toBeGreaterThan(145);
    expect(r.distanceM).toBeLessThan(155);
  });
  it("Tehran is far outside", () => {
    const r = distanceToOffice(35.68, 51.41, SETTINGS);
    expect(r.outside).toBe(true);
    expect(r.distanceM).toBeGreaterThan(700_000);
  });
});

describe("isOfficeIp — ورود با وای‌فای دفتر (آی‌پی استاتیک)", () => {
  it("exact match is in-office", () => {
    expect(isOfficeIp("2.183.32.111", SETTINGS)).toBe(true);
  });
  it("a different IP is not in-office", () => {
    expect(isOfficeIp("2.183.32.112", SETTINGS)).toBe(false);
    expect(isOfficeIp("185.10.20.30", SETTINGS)).toBe(false);
  });
  it("no stored office IP means GPS only — never in-office by IP", () => {
    expect(isOfficeIp("2.183.32.111", { ...SETTINGS, officeIp: null })).toBe(false);
    expect(isOfficeIp("2.183.32.111", { ...SETTINGS, officeIp: "" })).toBe(false);
  });
  it("empty or unknown client IP never counts as in-office", () => {
    expect(isOfficeIp(null, SETTINGS)).toBe(false);
    expect(isOfficeIp(undefined, SETTINGS)).toBe(false);
    expect(isOfficeIp("", SETTINGS)).toBe(false);
    expect(isOfficeIp("   ", SETTINGS)).toBe(false);
  });
  it("surrounding whitespace is ignored", () => {
    expect(isOfficeIp("  2.183.32.111  ", SETTINGS)).toBe(true);
  });
  it("IPv6 hex case does not matter", () => {
    const v6 = { ...SETTINGS, officeIp: "2001:DB8::1" };
    expect(isOfficeIp("2001:db8::1", v6)).toBe(true);
    expect(isOfficeIp("2001:db8::2", v6)).toBe(false);
  });
});

describe("آی‌پی‌های یادگرفته‌شدهٔ دفتر — ورود با وای‌فای وقتی آی‌پیِ مودم عوض شده", () => {
  // «الان» ۸ آذر ۱۴۰۵ ساعت ۱۵:۳۰ تهران است.
  const NOW = new Date(Date.UTC(2026, 10, 29, 12, 0));
  const LEARNED: LearnedOfficeIpEntry[] = [
    // هنوز معتبر — تا فردا همین ساعت
    { ip: "2.183.45.94", expiresAt: new Date(Date.UTC(2026, 10, 30, 12, 0)) },
    // منقضی — دیروز همین ساعت تمام شده
    { ip: "2.183.99.99", expiresAt: new Date(Date.UTC(2026, 10, 28, 12, 0)) },
  ];

  it("اعتبار یادگیری ۴۸ ساعت است", () => {
    expect(LEARNED_OFFICE_IP_TTL_MS).toBe(48 * 60 * 60 * 1000);
  });

  it("unexpiredLearnedIps فقط هنوز معتبرها را نگه می‌دارد", () => {
    const kept = unexpiredLearnedIps(LEARNED, NOW);
    expect(kept.map((e) => e.ip)).toEqual(["2.183.45.94"]);
    expect(unexpiredLearnedIps([], NOW)).toEqual([]);
  });

  it("isLearnedOfficeIp — فقط معتبرِ یادگرفته‌شده قبول است", () => {
    expect(isLearnedOfficeIp("2.183.45.94", LEARNED, NOW)).toBe(true);
    expect(isLearnedOfficeIp("2.183.99.99", LEARNED, NOW)).toBe(false); // منقضی
    expect(isLearnedOfficeIp("2.183.32.111", LEARNED, NOW)).toBe(false); // آی‌پیِ ثابت، نه یادگرفته‌شده
    expect(isLearnedOfficeIp("185.10.20.30", LEARNED, NOW)).toBe(false);
    expect(isLearnedOfficeIp(null, LEARNED, NOW)).toBe(false);
    expect(isLearnedOfficeIp("", LEARNED, NOW)).toBe(false);
  });

  it("isLearnedOfficeIp — بزرگی/کوچکی حروف IPv6 مهم نیست", () => {
    const v6: LearnedOfficeIpEntry[] = [{ ip: "2001:DB8::1", expiresAt: new Date(Date.UTC(2026, 10, 30, 12, 0)) }];
    expect(isLearnedOfficeIp("2001:db8::1", v6, NOW)).toBe(true);
    expect(isLearnedOfficeIp("2001:db8::2", v6, NOW)).toBe(false);
  });

  it("isOfficeIpOrLearned — آی‌پیِ ثابت یا یادگرفته‌شدهٔ معتبر، هر دو داخل دفترند", () => {
    expect(isOfficeIpOrLearned("2.183.32.111", SETTINGS, LEARNED, NOW)).toBe(true); // ثابت
    expect(isOfficeIpOrLearned("2.183.45.94", SETTINGS, LEARNED, NOW)).toBe(true); // یادگرفته‌شده
    expect(isOfficeIpOrLearned("2.183.99.99", SETTINGS, LEARNED, NOW)).toBe(false); // منقضی
    expect(isOfficeIpOrLearned("185.10.20.30", SETTINGS, LEARNED, NOW)).toBe(false);
    expect(isOfficeIpOrLearned(null, SETTINGS, LEARNED, NOW)).toBe(false);
    // بدون آی‌پیِ ثابتِ ذخیره‌شده هم یادگرفته‌شده کار می‌کند
    expect(isOfficeIpOrLearned("2.183.45.94", { ...SETTINGS, officeIp: null }, LEARNED, NOW)).toBe(true);
    expect(isOfficeIpOrLearned("2.183.32.111", { ...SETTINGS, officeIp: null }, LEARNED, NOW)).toBe(false);
  });

  it("shouldLearnOfficeIp — فقط آی‌پیِ تازه، نه ثابت و نه از پیش یادگرفته‌شده", () => {
    expect(shouldLearnOfficeIp("2.183.45.95", SETTINGS, LEARNED, NOW, { accuracyM: 20 })).toBe(true); // تازه
    expect(shouldLearnOfficeIp("2.183.32.111", SETTINGS, LEARNED, NOW, { accuracyM: 20 })).toBe(false); // همان آی‌پیِ ثابت
    expect(shouldLearnOfficeIp("2.183.45.94", SETTINGS, LEARNED, NOW, { accuracyM: 20 })).toBe(false); // از پیش یادگرفته‌شدهٔ معتبر
    expect(shouldLearnOfficeIp("2.183.99.99", SETTINGS, LEARNED, NOW, { accuracyM: 20 })).toBe(true); // منقضی — دوباره یاد گرفته می‌شود
    expect(shouldLearnOfficeIp(null, SETTINGS, LEARNED, NOW, { accuracyM: 20 })).toBe(false);
    expect(shouldLearnOfficeIp("   ", SETTINGS, LEARNED, NOW, { accuracyM: 20 })).toBe(false);
  });

  it("shouldLearnOfficeIp — گارد /16 (یافته M7): فقط هم‌بازهٔ آی‌پیِ دستیِ دفتر یاد گرفته می‌شود", () => {
    // آی‌پیِ دستیِ دفتر 2.183.45.94 است (وای‌فای دفتر)؛ 2.183.25.253 هم همان بازهٔ TCI است
    const office = { ...SETTINGS, officeIp: "2.183.45.94" };
    expect(shouldLearnOfficeIp("2.183.25.253", office, [], NOW, { accuracyM: 20 })).toBe(true);
    expect(shouldLearnOfficeIp("2.183.45.94", office, [], NOW, { accuracyM: 20 })).toBe(false); // خودِ آی‌پیِ ثابت، یادگیری نمی‌خواهد
    // آی‌پی‌های موبایل (بازه‌های اپراتور) هرگز یاد گرفته نمی‌شوند
    expect(shouldLearnOfficeIp("5.119.20.30", office, [], NOW, { accuracyM: 20 })).toBe(true); // GPS دقیق: بدون قفل /16
    expect(shouldLearnOfficeIp("5.120.44.12", office, [], NOW, { accuracyM: 20 })).toBe(true);
    expect(shouldLearnOfficeIp("37.63.10.5", office, [], NOW, { accuracyM: 20 })).toBe(true);
    expect(shouldLearnOfficeIp("91.133.8.8", office, [], NOW, { accuracyM: 20 })).toBe(true);
    expect(shouldLearnOfficeIp("135.136.2.2", office, [], NOW, { accuracyM: 20 })).toBe(true);
    // اکتت دوم متفاوت هم کافی است — /16 یعنی دو اکتت اول
    expect(shouldLearnOfficeIp("2.184.45.94", office, [], NOW, { accuracyM: 20 })).toBe(true);
    expect(shouldLearnOfficeIp("2.183.45.95", office, [], NOW, { accuracyM: 20 })).toBe(true);
  });

  it("shouldLearnOfficeIp — بدون آی‌پیِ دستی هم با GPS دقیق یاد گرفته می‌شود", () => {
    expect(shouldLearnOfficeIp("2.183.25.253", { ...SETTINGS, officeIp: null }, [], NOW, { accuracyM: 20 })).toBe(true);
    expect(shouldLearnOfficeIp("2.183.25.253", { ...SETTINGS, officeIp: null }, [], NOW, { accuracyM: 200 })).toBe(false);
  });

  it("shouldLearnOfficeIp — هر مشاور با GPS دقیق بدون قفل /16 یاد می‌گیرد", () => {
    const office = { ...SETTINGS, officeIp: "2.183.45.94" };
    expect(shouldLearnOfficeIp("5.119.20.30", office, [], NOW, { accuracyM: 20, isOwner: true })).toBe(true);
    expect(shouldLearnOfficeIp("5.119.20.30", { ...SETTINGS, officeIp: null }, [], NOW, { accuracyM: 20 })).toBe(true);
    expect(shouldLearnOfficeIp("5.119.20.30", office, [], NOW, { accuracyM: 20, isOwner: false })).toBe(true);
  });

  it("shouldLearnOfficeIp — GPS کم‌دقت یاد نمی‌گیرد، حتی برای OWNER", () => {
    const office = { ...SETTINGS, officeIp: "2.183.45.94" };
    expect(shouldLearnOfficeIp("2.183.25.253", office, [], NOW, { accuracyM: 51 })).toBe(false);
    expect(shouldLearnOfficeIp("2.183.25.253", office, [], NOW, { accuracyM: 50 })).toBe(true);
    expect(shouldLearnOfficeIp("5.119.20.30", office, [], NOW, { accuracyM: 200, isOwner: true })).toBe(false);
    expect(shouldLearnOfficeIp("2.183.25.253", office, [], NOW, {})).toBe(false);
  });

  it("lowAccuracyMessage — دقت و پیشنهاد وای‌فای را می‌گوید", () => {
    const m = lowAccuracyMessage(180, 50, 140);
    expect(m).toContain("دقت GPS");
    expect(m).toContain("وای‌فای دفتر");
  });

  it("sharesOfficeIpPrefix16 — فقط دو اکتت اول IPv4 مقایسه می‌شود", () => {
    expect(sharesOfficeIpPrefix16("2.183.25.253", "2.183.45.94")).toBe(true);
    expect(sharesOfficeIpPrefix16("2.183.45.94", "2.183.45.94")).toBe(true);
    expect(sharesOfficeIpPrefix16("5.119.20.30", "2.183.45.94")).toBe(false);
    expect(sharesOfficeIpPrefix16("2.184.45.94", "2.183.45.94")).toBe(false);
    expect(sharesOfficeIpPrefix16("2001:db8::1", "2.183.45.94")).toBe(false);
    expect(sharesOfficeIpPrefix16(null, "2.183.45.94")).toBe(false);
    expect(sharesOfficeIpPrefix16("2.183.25.253", null)).toBe(false);
    expect(sharesOfficeIpPrefix16("not-an-ip", "2.183.45.94")).toBe(false);
  });
});

describe("tehranParts / tehranDateOnly", () => {
  it("23:30 Tehran on 2 Azar is still 2 Azar", () => {
    // 2026-11-23 23:30 تهران = 20:00 UTC همان روز
    const now = new Date(Date.UTC(2026, 10, 23, 20, 0));
    const p = tehranParts(now);
    expect(p.gy).toBe(2026);
    expect(p.gm).toBe(11);
    expect(p.gd).toBe(23);
    expect(p.hour).toBe(23);
    expect(p.minute).toBe(30);
    expect(tehranDateOnly(now).toISOString()).toBe("2026-11-23T00:00:00.000Z");
  });
  it("00:30 Tehran is the next Gregorian day", () => {
    // 2026-11-24 00:30 تهران = 21:00 UTC روز ۲۳
    const now = new Date(Date.UTC(2026, 10, 23, 21, 0));
    const p = tehranParts(now);
    expect(p.gd).toBe(24);
    expect(p.hour).toBe(0);
    expect(p.minute).toBe(30);
    expect(tehranDateOnly(now).toISOString()).toBe("2026-11-24T00:00:00.000Z");
  });
});

describe("resolveSession", () => {
  it("09:02 is MORNING, on time (inside the 20-minute grace)", () => {
    expect(resolveSession(atTehran("2026-11-23T09:02"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 0 });
  });
  it("09:15 is MORNING, on time (inside the 20-minute grace)", () => {
    expect(resolveSession(atTehran("2026-11-23T09:15"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 0 });
  });
  it("09:20 is MORNING, on time (grace boundary)", () => {
    expect(resolveSession(atTehran("2026-11-23T09:20"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 0 });
  });
  it("09:21 is MORNING, 1 minute late (grace just passed)", () => {
    expect(resolveSession(atTehran("2026-11-23T09:21"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 1 });
  });
  it("09:25 is MORNING, 5 minutes late (25 past start minus 20 grace)", () => {
    expect(resolveSession(atTehran("2026-11-23T09:25"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 5 });
  });
  it("08:30 is MORNING, on time (early check-in)", () => {
    expect(resolveSession(atTehran("2026-11-23T08:30"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 0 });
  });
  it("08:45 is MORNING, on time (early window)", () => {
    expect(resolveSession(atTehran("2026-11-23T08:45"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 0 });
  });
  it("08:00 is the earliest MORNING check-in (60 min early)", () => {
    expect(resolveSession(atTehran("2026-11-23T08:00"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 0 });
  });
  it("07:59 is too early", () => {
    const r = resolveSession(atTehran("2026-11-23T07:59"), SETTINGS);
    expect(r.session).toBeNull();
  });
  it("10:59 is the last MORNING check-in, 99 minutes late (قانون بهزاد ۵ دی ۱۴۰۵)", () => {
    expect(resolveSession(atTehran("2026-11-23T10:59"), SETTINGS)).toEqual({ session: "MORNING", lateMinutes: 99 });
  });
  it("11:00 MORNING check-in is closed and counts as absent", () => {
    const r = resolveSession(atTehran("2026-11-23T11:00"), SETTINGS);
    expect(r.session).toBeNull();
    if (r.session === null) expect(r.message).toContain("غیبت");
  });
  it("13:00 MORNING check-in is closed (past the 11:00 cutoff)", () => {
    const r = resolveSession(atTehran("2026-11-23T13:00"), SETTINGS);
    expect(r.session).toBeNull();
  });
  it("14:00 is between sessions", () => {
    const r = resolveSession(atTehran("2026-11-23T14:00"), SETTINGS);
    expect(r.session).toBeNull();
  });
  it("16:00 is the earliest EVENING check-in", () => {
    expect(resolveSession(atTehran("2026-11-23T16:00"), SETTINGS)).toEqual({ session: "EVENING", lateMinutes: 0 });
  });
  it("17:20 is EVENING, on time (grace boundary)", () => {
    expect(resolveSession(atTehran("2026-11-23T17:20"), SETTINGS)).toEqual({ session: "EVENING", lateMinutes: 0 });
  });
  it("17:30 is EVENING, 10 minutes late (30 past start minus 20 grace)", () => {
    expect(resolveSession(atTehran("2026-11-23T17:30"), SETTINGS)).toEqual({ session: "EVENING", lateMinutes: 10 });
  });
  it("18:59 is the last EVENING check-in, 99 minutes late (قانون بهزاد ۵ دی ۱۴۰۵)", () => {
    expect(resolveSession(atTehran("2026-11-23T18:59"), SETTINGS)).toEqual({ session: "EVENING", lateMinutes: 99 });
  });
  it("19:00 EVENING check-in is closed and counts as absent", () => {
    const r = resolveSession(atTehran("2026-11-23T19:00"), SETTINGS);
    expect(r.session).toBeNull();
    if (r.session === null) expect(r.message).toContain("غیبت");
  });
  it("21:00 EVENING check-in is closed (past the 19:00 cutoff)", () => {
    const r = resolveSession(atTehran("2026-11-23T21:00"), SETTINGS);
    expect(r.session).toBeNull();
  });
  it("Thursday 19:00 EVENING check-in is closed but not absent (optional session)", () => {
    const r = resolveSession(atTehran("2026-11-26T19:00"), SETTINGS);
    expect(r.session).toBeNull();
    if (r.session === null) expect(r.message).not.toContain("غیبت");
  });
  it("21:01 is past the day", () => {
    const r = resolveSession(atTehran("2026-11-23T21:01"), SETTINGS);
    expect(r.session).toBeNull();
  });
});

describe("isWorkingDay", () => {
  it("Friday 6 Azar 1405 is not a working day", () => {
    // ۶ آذر ۱۴۰۵ جمعه است (۲۷ نوامبر ۲۰۲۶)
    expect(isWorkingDay({ jy: 1405, jm: 9, jd: 6 }, SETTINGS)).toBe(false);
  });
  it("Saturday 7 Azar 1405 is a working day", () => {
    expect(isWorkingDay({ jy: 1405, jm: 9, jd: 7 }, SETTINGS)).toBe(true);
  });
  it("Friday is working when fridayOff is false", () => {
    expect(isWorkingDay({ jy: 1405, jm: 9, jd: 6 }, { ...SETTINGS, fridayOff: false })).toBe(true);
  });
});

describe("isOptionalSession — عصر پنجشنبه دل‌بخواه (قانون بهزاد، ۵ آذر ۱۴۰۵)", () => {
  it("Thursday 5 Azar 1405: evening is optional, morning is not", () => {
    // ۵ آذر ۱۴۰۵ پنجشنبه است (۲۶ نوامبر ۲۰۲۶)
    expect(isOptionalSession({ jy: 1405, jm: 9, jd: 5 }, "EVENING")).toBe(true);
    expect(isOptionalSession({ jy: 1405, jm: 9, jd: 5 }, "MORNING")).toBe(false);
  });
  it("the next Thursday 12 Azar 1405: evening is optional", () => {
    expect(isOptionalSession({ jy: 1405, jm: 9, jd: 12 }, "EVENING")).toBe(true);
    expect(isOptionalSession({ jy: 1405, jm: 9, jd: 12 }, "MORNING")).toBe(false);
  });
  it("Friday 6 Azar and Saturday 7 Azar: no session is optional", () => {
    expect(isOptionalSession({ jy: 1405, jm: 9, jd: 6 }, "EVENING")).toBe(false);
    expect(isOptionalSession({ jy: 1405, jm: 9, jd: 6 }, "MORNING")).toBe(false);
    expect(isOptionalSession({ jy: 1405, jm: 9, jd: 7 }, "EVENING")).toBe(false);
    expect(isOptionalSession({ jy: 1405, jm: 9, jd: 7 }, "MORNING")).toBe(false);
  });
});

describe("parseHHMM", () => {
  it("parses valid times", () => {
    expect(parseHHMM("09:00")).toBe(540);
    expect(parseHHMM("21:30")).toBe(1290);
  });
  it("rejects invalid times", () => {
    expect(parseHHMM("9:00")).toBeNull();
    expect(parseHHMM("24:00")).toBeNull();
    expect(parseHHMM("ab:cd")).toBeNull();
  });
});

describe("leaveCoversSession", () => {
  it("FULL_DAY covers both sessions", () => {
    expect(leaveCoversSession("FULL_DAY", "MORNING")).toBe(true);
    expect(leaveCoversSession("FULL_DAY", "EVENING")).toBe(true);
  });
  it("a session leave covers only its own session", () => {
    expect(leaveCoversSession("MORNING", "MORNING")).toBe(true);
    expect(leaveCoversSession("MORNING", "EVENING")).toBe(false);
    expect(leaveCoversSession("EVENING", "MORNING")).toBe(false);
  });
});

describe("canRequestLeave", () => {
  // سه‌شنبه ۳ آذر ۱۴۰۵ = ۲۰۲۶-۱۱-۲۴؛ شیفت صبح ۰۹:۰۰، عصر ۱۷:۰۰
  const day = new Date(Date.UTC(2026, 10, 24));
  const nextDay = new Date(Date.UTC(2026, 10, 25));
  const pastDay = new Date(Date.UTC(2026, 10, 23));

  it("the day before (or earlier) is always allowed", () => {
    expect(canRequestLeave(atTehran("2026-11-23T12:00"), SETTINGS, day, "MORNING").ok).toBe(true);
    expect(canRequestLeave(atTehran("2026-11-23T12:00"), SETTINGS, nextDay, "FULL_DAY").ok).toBe(true);
  });
  it("same day within one hour after shift start is allowed", () => {
    expect(canRequestLeave(atTehran("2026-11-24T09:30"), SETTINGS, day, "MORNING").ok).toBe(true);
    expect(canRequestLeave(atTehran("2026-11-24T10:00"), SETTINGS, day, "MORNING").ok).toBe(true);
    expect(canRequestLeave(atTehran("2026-11-24T17:45"), SETTINGS, day, "EVENING").ok).toBe(true);
    // روز کامل از شروع صبح حساب می‌شود
    expect(canRequestLeave(atTehran("2026-11-24T09:45"), SETTINGS, day, "FULL_DAY").ok).toBe(true);
  });
  it("same day after the one-hour window is rejected", () => {
    expect(canRequestLeave(atTehran("2026-11-24T10:01"), SETTINGS, day, "MORNING").ok).toBe(false);
    expect(canRequestLeave(atTehran("2026-11-24T12:00"), SETTINGS, day, "MORNING").ok).toBe(false);
    expect(canRequestLeave(atTehran("2026-11-24T18:01"), SETTINGS, day, "EVENING").ok).toBe(false);
    // عصر هنوز باز است، ولی مهلت صبح تمام شده
    expect(canRequestLeave(atTehran("2026-11-24T12:00"), SETTINGS, day, "EVENING").ok).toBe(true);
  });
  it("a past day is rejected", () => {
    expect(canRequestLeave(atTehran("2026-11-24T08:00"), SETTINGS, pastDay, "MORNING").ok).toBe(false);
  });
});

describe("planLeaveRange", () => {
  const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
  it("single day (from = to) is one working day", () => {
    const r = planLeaveRange(d("2027-06-03"), d("2027-06-03"), SETTINGS);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.workingDays).toHaveLength(1); expect(r.nonWorkingDays).toHaveLength(0); }
  });
  it("multi-day range skips Friday automatically", () => {
    // پنجشنبه ۲۰۲۷-۰۶-۰۳ تا یکشنبه ۲۰۲۷-۰۶-۰۶؛ جمعه ۴ ژوئن غیرکاری است
    const r = planLeaveRange(d("2027-06-03"), d("2027-06-06"), SETTINGS);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.workingDays.map((x) => x.toISOString().slice(0, 10))).toEqual(["2027-06-03", "2027-06-05", "2027-06-06"]);
      expect(r.nonWorkingDays.map((x) => x.toISOString().slice(0, 10))).toEqual(["2027-06-04"]);
    }
  });
  it("reversed range and over-60-day range are rejected", () => {
    expect(planLeaveRange(d("2027-06-06"), d("2027-06-03"), SETTINGS).ok).toBe(false);
    expect(planLeaveRange(d("2027-06-01"), d("2027-09-01"), SETTINGS).ok).toBe(false);
  });
});

describe("groupLeaveItems", () => {
  const item = (id: string, date: string) => ({ id, userId: "u1", date, scope: "FULL_DAY", reason: null, createdAt: "2027-06-01T00:00:00.000Z" });
  it("groups consecutive days of one range, Friday gap included", () => {
    const g = groupLeaveItems([item("3", "2027-06-06"), item("1", "2027-06-03"), item("2", "2027-06-05")]);
    expect(g).toHaveLength(1);
    expect(g[0].map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
  it("separate ranges stay separate", () => {
    const g = groupLeaveItems([item("1", "2027-06-03"), item("2", "2027-06-20")]);
    expect(g).toHaveLength(2);
  });
});

describe("checkoutDeadlineMin / isCheckoutOpen / isCheckoutMissed", () => {
  // مهلت خروج: یک ساعت پس از پایان شیفت — صبح تا ۱۴:۰۰، عصر تا ۲۲:۰۰.
  it("morning deadline is 14:00, evening deadline is 22:00", () => {
    expect(checkoutDeadlineMin("MORNING", SETTINGS)).toBe(14 * 60);
    expect(checkoutDeadlineMin("EVENING", SETTINGS)).toBe(22 * 60);
  });
  it("check-out at 13:59 for the morning session is still open", () => {
    expect(isCheckoutOpen(atTehran("2026-11-23T13:59"), "MORNING", SETTINGS).ok).toBe(true);
  });
  it("check-out at exactly 14:00 for the morning session is still open", () => {
    expect(isCheckoutOpen(atTehran("2026-11-23T14:00"), "MORNING", SETTINGS).ok).toBe(true);
  });
  it("check-out at 14:01 for the morning session is closed", () => {
    const r = isCheckoutOpen(atTehran("2026-11-23T14:01"), "MORNING", SETTINGS);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("۱۴:۰۰");
  });
  it("check-out at 22:00 for the evening session is still open", () => {
    expect(isCheckoutOpen(atTehran("2026-11-23T22:00"), "EVENING", SETTINGS).ok).toBe(true);
  });
  it("check-out at 22:01 for the evening session is closed", () => {
    const r = isCheckoutOpen(atTehran("2026-11-23T22:01"), "EVENING", SETTINGS);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("۲۲:۰۰");
  });
  it("the morning deadline does not close the evening check-out", () => {
    expect(isCheckoutOpen(atTehran("2026-11-23T18:00"), "EVENING", SETTINGS).ok).toBe(true);
  });
  it("isCheckoutMissed is true only after the deadline", () => {
    expect(isCheckoutMissed(atTehran("2026-11-23T14:00"), "MORNING", SETTINGS)).toBe(false);
    expect(isCheckoutMissed(atTehran("2026-11-23T14:01"), "MORNING", SETTINGS)).toBe(true);
    expect(isCheckoutMissed(atTehran("2026-11-23T21:59"), "EVENING", SETTINGS)).toBe(false);
    expect(isCheckoutMissed(atTehran("2026-11-23T22:01"), "EVENING", SETTINGS)).toBe(true);
  });
});

describe("خروج خودکار — sessionEndInstant / checkoutDeadlineInstant / isAutoCheckoutDue", () => {
  // روز رکورد ۲۰۲۶-۱۱-۲۳ (دوشنبه)؛ تاریخ ستون @db.Date نیمه‌شب UTC همان روز است.
  const day = new Date("2026-11-23T00:00:00.000Z");
  const yesterday = new Date("2026-11-22T00:00:00.000Z");

  it("tehranWallTimeToDate maps a Tehran wall time on the record date to the right instant", () => {
    expect(tehranWallTimeToDate(day, "13:00")?.toISOString()).toBe("2026-11-23T09:30:00.000Z");
    expect(tehranWallTimeToDate(day, "21:00")?.toISOString()).toBe("2026-11-23T17:30:00.000Z");
    expect(tehranWallTimeToDate(day, "xx")).toBeNull();
  });
  it("session end is 13:00 for the morning and 21:00 for the evening (Tehran)", () => {
    expect(sessionEndInstant(day, "MORNING", SETTINGS)?.toISOString()).toBe("2026-11-23T09:30:00.000Z");
    expect(sessionEndInstant(day, "EVENING", SETTINGS)?.toISOString()).toBe("2026-11-23T17:30:00.000Z");
  });
  it("checkout deadline instant is one hour after session end", () => {
    expect(checkoutDeadlineInstant(day, "MORNING", SETTINGS)?.toISOString()).toBe("2026-11-23T10:30:00.000Z");
    expect(checkoutDeadlineInstant(day, "EVENING", SETTINGS)?.toISOString()).toBe("2026-11-23T18:30:00.000Z");
  });
  it("not due before or exactly at the deadline — manual check-out is still open then", () => {
    expect(isAutoCheckoutDue(atTehran("2026-11-23T13:30"), day, "MORNING", SETTINGS)).toBe(false);
    expect(isAutoCheckoutDue(atTehran("2026-11-23T14:00"), day, "MORNING", SETTINGS)).toBe(false);
    expect(isAutoCheckoutDue(atTehran("2026-11-23T22:00"), day, "EVENING", SETTINGS)).toBe(false);
  });
  it("due one minute after the deadline", () => {
    expect(isAutoCheckoutDue(atTehran("2026-11-23T14:01"), day, "MORNING", SETTINGS)).toBe(true);
    expect(isAutoCheckoutDue(atTehran("2026-11-23T22:01"), day, "EVENING", SETTINGS)).toBe(true);
  });
  it("yesterday's open record is due this morning (catch-up)", () => {
    expect(isAutoCheckoutDue(atTehran("2026-11-23T09:00"), yesterday, "MORNING", SETTINGS)).toBe(true);
    expect(isAutoCheckoutDue(atTehran("2026-11-23T09:00"), yesterday, "EVENING", SETTINGS)).toBe(true);
  });
  it("invalid settings never close anything", () => {
    const bad = { ...SETTINGS, morningEnd: "xx", eveningEnd: "yy" };
    expect(sessionEndInstant(day, "MORNING", bad)).toBeNull();
    expect(isAutoCheckoutDue(atTehran("2026-11-23T15:00"), day, "MORNING", bad)).toBe(false);
  });
});

describe("resolveCheckoutSession — شیفتی که الان وقت خروجش است (یافته m-19)", () => {
  it("13:30 is still the morning check-out window — unlike resolveSession, which ends at 13:00", () => {
    expect(resolveCheckoutSession(atTehran("2026-11-23T13:30"), SETTINGS)).toBe("MORNING");
    expect(resolveCheckoutSession(atTehran("2026-11-23T14:00"), SETTINGS)).toBe("MORNING");
  });
  it("14:01 is past the morning deadline and before the evening window — no session", () => {
    expect(resolveCheckoutSession(atTehran("2026-11-23T14:01"), SETTINGS)).toBeNull();
    expect(resolveCheckoutSession(atTehran("2026-11-23T15:30"), SETTINGS)).toBeNull();
  });
  it("16:00 to 22:00 is the evening check-out window", () => {
    expect(resolveCheckoutSession(atTehran("2026-11-23T16:00"), SETTINGS)).toBe("EVENING");
    expect(resolveCheckoutSession(atTehran("2026-11-23T20:00"), SETTINGS)).toBe("EVENING");
    expect(resolveCheckoutSession(atTehran("2026-11-23T22:00"), SETTINGS)).toBe("EVENING");
  });
  it("22:01 is past the day — no session", () => {
    expect(resolveCheckoutSession(atTehran("2026-11-23T22:01"), SETTINGS)).toBeNull();
  });
  it("an early 08:30 check-out still belongs to the morning session", () => {
    expect(resolveCheckoutSession(atTehran("2026-11-23T08:30"), SETTINGS)).toBe("MORNING");
  });
});

// گزارش هفتگی ساعت حضور — هفته از شنبه شروع می‌شود.
// تاریخ‌های مرجع: شنبه ۷ آذر ۱۴۰۵ = ۲۰۲۶-۱۱-۲۸، یکشنبه ۸ آذر = ۲۰۲۶-۱۱-۲۹.
describe("getWeekSaturday", () => {
  it("Saturday stays on itself", () => {
    expect(getWeekSaturday({ jy: 1405, jm: 9, jd: 7 })).toEqual({ jy: 1405, jm: 9, jd: 7 });
  });
  it("Sunday snaps back to the previous Saturday", () => {
    expect(getWeekSaturday({ jy: 1405, jm: 9, jd: 8 })).toEqual({ jy: 1405, jm: 9, jd: 7 });
  });
  it("Thursday snaps back five days", () => {
    expect(getWeekSaturday({ jy: 1405, jm: 9, jd: 12 })).toEqual({ jy: 1405, jm: 9, jd: 7 });
  });
  it("Friday snaps back six days — Friday is not in the week", () => {
    expect(getWeekSaturday({ jy: 1405, jm: 9, jd: 13 })).toEqual({ jy: 1405, jm: 9, jd: 7 });
  });
  it("a week crossing the month boundary lands on the last Saturday of the previous month", () => {
    // ۱ آذر ۱۴۰۵ یکشنبه است؛ شنبهٔ همان هفته ۳۰ آبان است
    expect(getWeekSaturday({ jy: 1405, jm: 9, jd: 1 })).toEqual({ jy: 1405, jm: 8, jd: 30 });
  });
});

describe("addJalaliDays / jalaliWeekDays", () => {
  it("adds days across the month boundary", () => {
    expect(addJalaliDays({ jy: 1405, jm: 8, jd: 30 }, 1)).toEqual({ jy: 1405, jm: 9, jd: 1 });
    expect(addJalaliDays({ jy: 1405, jm: 9, jd: 7 }, 6)).toEqual({ jy: 1405, jm: 9, jd: 13 });
  });
  it("subtracts a whole week", () => {
    expect(addJalaliDays({ jy: 1405, jm: 9, jd: 7 }, -7)).toEqual({ jy: 1405, jm: 8, jd: 30 });
  });
  it("a week is six days, Saturday to Thursday — Friday is not included", () => {
    const days = jalaliWeekDays({ jy: 1405, jm: 9, jd: 7 });
    expect(days).toHaveLength(6);
    expect(days[0]).toEqual({ jy: 1405, jm: 9, jd: 7 });
    expect(days[5]).toEqual({ jy: 1405, jm: 9, jd: 12 });
  });
});

describe("sessionMinutes", () => {
  const at = (y: number, m: number, d: number, h: number, mi: number) =>
    new Date(Date.UTC(y, m - 1, d, h, mi));
  it("a 09:00–13:00 shift is 240 minutes", () => {
    expect(sessionMinutes(at(2026, 11, 28, 9, 0), at(2026, 11, 28, 13, 0))).toBe(240);
  });
  it("rounds to the nearest minute", () => {
    expect(sessionMinutes(at(2026, 11, 28, 17, 0), at(2026, 11, 28, 21, 30))).toBe(270);
    expect(sessionMinutes(at(2026, 11, 28, 9, 10), at(2026, 11, 28, 12, 50))).toBe(220);
  });
  it("a missing check-out or check-in is null, never invented hours", () => {
    expect(sessionMinutes(at(2026, 11, 28, 9, 0), null)).toBeNull();
    expect(sessionMinutes(null, at(2026, 11, 28, 13, 0))).toBeNull();
  });
  it("check-out before check-in clamps to zero, not negative", () => {
    expect(sessionMinutes(at(2026, 11, 28, 13, 0), at(2026, 11, 28, 9, 0))).toBe(0);
  });
});

describe("aggregateWeeklyHours", () => {
  // هفتهٔ ۷ تا ۱۲ آذر ۱۴۰۵: شنبه ۲۰۲۶-۱۱-۲۸ تا پنجشنبه ۲۰۲۶-۱۲-۰۳
  const days = jalaliWeekDays({ jy: 1405, jm: 9, jd: 7 }).map((j, i) => {
    const g = new Date(Date.UTC(2026, 10, 28 + i));
    return { date: g.toISOString().slice(0, 10), jalali: j };
  });
  const at = (dayIdx: number, h: number, mi: number) =>
    new Date(Date.UTC(2026, 10, 28 + dayIdx, h - 3, mi - 30)); // ساعت تهران
  const rec = (dayIdx: number, session: "MORNING" | "EVENING", inH: number, inM: number, outH: number | null, outM: number | null, late = 0): WeeklySessionRecord => ({
    userId: "u1",
    date: days[dayIdx].date,
    session,
    checkInAt: at(dayIdx, inH, inM),
    checkOutAt: outH === null ? null : at(dayIdx, outH, outM ?? 0),
    lateMinutes: late,
  });

  it("sums both sessions per day and across the week", () => {
    const records = [
      rec(0, "MORNING", 9, 0, 13, 0), // شنبه صبح ۲۴۰
      rec(0, "EVENING", 17, 0, 21, 0), // شنبه عصر ۲۴۰
      rec(3, "MORNING", 9, 0, 13, 0), // سه‌شنبه ۲۴۰
    ];
    const r = aggregateWeeklyHours(records, days);
    expect(r.days[0].minutes).toBe(480);
    expect(r.days[3].minutes).toBe(240);
    expect(r.totalMinutes).toBe(720);
    expect(r.presentDays).toBe(2);
    expect(r.missingCheckouts).toBe(0);
  });

  it("a session with a check-in but no check-out counts zero and is flagged", () => {
    const records = [
      rec(1, "MORNING", 9, 10, 12, 50), // یکشنبه صبح ۲۲۰
      rec(1, "EVENING", 17, 5, null, null), // یکشنبه عصر: ورود هست، خروج نه
    ];
    const r = aggregateWeeklyHours(records, days);
    expect(r.days[1].minutes).toBe(220);
    expect(r.days[1].missingCheckout).toBe(true);
    expect(r.missingCheckouts).toBe(1);
    expect(r.totalMinutes).toBe(220);
    expect(r.presentDays).toBe(1);
  });

  it("a leave day counts zero and is labelled leave, not absent", () => {
    // شنبه و یکشنبه حاضرند؛ دوشنبه مرخصی روز کامل است؛ امروز سه‌شنبه است
    const records = [
      rec(0, "MORNING", 9, 0, 13, 0),
      rec(0, "EVENING", 17, 0, 21, 0),
      rec(1, "MORNING", 9, 0, 13, 0),
      rec(1, "EVENING", 17, 0, 21, 0),
    ];
    const leaves = new Map<string, LeaveScope>([[days[2].date, "FULL_DAY"]]);
    const r = aggregateWeeklyHours(records, days, leaves, "2026-12-01");
    expect(r.days[2].minutes).toBe(0);
    expect(r.days[2].leave).toBe(true);
    expect(r.days[2].missingCheckout).toBe(false);
    expect(r.totalMinutes).toBe(960);
    expect(r.presentDays).toBe(2);
    expect(r.absentSessions).toBe(0);
    expect(r.totalLateMinutes).toBe(0);
  });

  it("a Thursday with only the morning session is fine — the optional evening adds nothing and is not flagged", () => {
    const records = [rec(5, "MORNING", 9, 0, 13, 0)];
    const r = aggregateWeeklyHours(records, days);
    expect(r.days[5].minutes).toBe(240);
    expect(r.days[5].missingCheckout).toBe(false);
    expect(r.missingCheckouts).toBe(0);
  });

  it("a day with no records at all is zero with no flags", () => {
    const r = aggregateWeeklyHours([], days);
    expect(r.days[4].minutes).toBe(0);
    expect(r.days[4].missingCheckout).toBe(false);
    expect(r.days[4].leave).toBe(false);
    expect(r.totalMinutes).toBe(0);
  });

  it("missing check-outs are counted per session, not per day (M8)", () => {
    // یکشنبه: هر دو شیفت ورود دارند و هیچ‌کدام خروج ندارند → ۲ شیفت، نه ۱ روز
    const records = [
      rec(1, "MORNING", 9, 10, null, null),
      rec(1, "EVENING", 17, 5, null, null),
      rec(3, "MORNING", 9, 0, 13, 0),
    ];
    const r = aggregateWeeklyHours(records, days);
    expect(r.days[1].minutes).toBe(0);
    expect(r.days[1].missingCheckout).toBe(true);
    expect(r.missingCheckouts).toBe(2);
    expect(r.totalMinutes).toBe(240);
    expect(r.presentDays).toBe(2);
  });
});

describe("aggregateWeeklyHours — absent shifts and lateness", () => {
  // همان هفتهٔ ۷ تا ۱۲ آذر ۱۴۰۵: شنبه ۲۰۲۶-۱۱-۲۸ … پنجشنبه ۲۰۲۶-۱۲-۰۳.
  const days = jalaliWeekDays({ jy: 1405, jm: 9, jd: 7 }).map((j, i) => {
    const g = new Date(Date.UTC(2026, 10, 28 + i));
    return { date: g.toISOString().slice(0, 10), jalali: j };
  });
  const at = (dayIdx: number, h: number, mi: number) =>
    new Date(Date.UTC(2026, 10, 28 + dayIdx, h - 3, mi - 30)); // ساعت تهران
  const rec = (dayIdx: number, session: "MORNING" | "EVENING", inH: number, inM: number, outH: number | null, outM: number | null, late = 0): WeeklySessionRecord => ({
    userId: "u1",
    date: days[dayIdx].date,
    session,
    checkInAt: at(dayIdx, inH, inM),
    checkOutAt: outH === null ? null : at(dayIdx, outH, outM ?? 0),
    lateMinutes: late,
  });

  it("counts absent shifts only on past days, and sums late minutes", () => {
    // امروز سه‌شنبه ۱ دسامبر است (روز ۳ از هفته)
    const records = [
      rec(0, "MORNING", 9, 30, 13, 0, 10), // شنبه صبح: ۱۰ دقیقه دیر
      rec(0, "EVENING", 17, 0, 21, 0, 0),
      rec(1, "MORNING", 9, 25, 12, 50, 5), // یکشنبه صبح: ۵ دقیقه دیر، خروج دارد
      // یکشنبه عصر هیچ ورودی ندارد → ۱ شیفت غایب (روز گذشته است)
    ];
    const leaves = new Map<string, LeaveScope>([[days[2].date, "FULL_DAY"]]); // دوشنبه مرخصی روز کامل
    const r = aggregateWeeklyHours(records, days, leaves, "2026-12-01");
    expect(r.absentSessions).toBe(1);
    expect(r.totalLateMinutes).toBe(15);
    // دوشنبه مرخصی است: نه غایب، نه تاخیر؛ سه‌شنبه (امروز) و بعدش هم غایب نیستند
    expect(r.days[2].leave).toBe(true);
  });

  it("today and future days are never absent", () => {
    const r = aggregateWeeklyHours([], days, new Map(), "2026-11-29"); // امروز یکشنبه است
    // شنبه گذشته و بدون ورود: ۲ شیفت غایب؛ یکشنبه (امروز) و بعدش صفر
    expect(r.absentSessions).toBe(2);
  });

  it("a morning-only leave covers the morning, not the evening", () => {
    const records = [
      rec(0, "MORNING", 9, 0, 13, 0),
      rec(0, "EVENING", 17, 0, 21, 0),
      rec(1, "MORNING", 9, 0, 13, 0),
      rec(1, "EVENING", 17, 0, 21, 0),
    ];
    const leaves = new Map<string, LeaveScope>([[days[2].date, "MORNING"]]); // دوشنبه فقط صبح مرخصی
    const r = aggregateWeeklyHours(records, days, leaves, "2026-12-01");
    // دوشنبه صبح مرخصی (غایب نیست)، دوشنبه عصر غایب است → ۱ شیفت
    expect(r.absentSessions).toBe(1);
    expect(r.days[2].leave).toBe(true);
  });

  it("Thursday evening is optional — no evening record on Thursday is not an absence", () => {
    // امروز جمعه ۴ دسامبر است؛ همهٔ روزهای هفته گذشته‌اند
    const records = [
      rec(5, "MORNING", 9, 0, 13, 0, 30), // پنجشنبه فقط صبح، ۳۰ دقیقه دیر
      // پنجشنبه عصر هیچ ورودی ندارد ولی دل‌بخواه است
    ];
    const r = aggregateWeeklyHours(records, days, new Map(), "2026-12-04");
    // پنجشنبه عصر غایب نیست؛ صبح پنجشنبه تا چهارشنبه هر دو شیفت غایب‌اند: ۵ روز × ۲ = ۱۰
    expect(r.absentSessions).toBe(10);
    expect(r.totalLateMinutes).toBe(30);
  });

  it("a Thursday with no records at all counts only the morning as absent", () => {
    // امروز جمعه است؛ کل هفته گذشته است، پنجشنبه هیچ ورودی ندارد
    const r = aggregateWeeklyHours([], days, new Map(), "2026-12-04");
    // ۵ روز کامل (شنبه تا چهارشنبه) × ۲ شیفت = ۱۰، به‌علاوهٔ صبح پنجشنبه = ۱۱؛ عصر پنجشنبه دل‌بخواه است
    expect(r.absentSessions).toBe(11);
  });
});

describe("sumSessionMinutes — جمع ساعت ماه", () => {
  const at = (y: number, m: number, d: number, h: number, mi: number) =>
    new Date(Date.UTC(y, m - 1, d, h, mi));
  const rec = (d: number, inH: number, inM: number, outH: number | null, outM: number | null) => ({
    checkInAt: at(2026, 11, d, inH, inM),
    checkOutAt: outH === null ? null : at(2026, 11, d, outH, outM ?? 0),
  });

  it("sums check-out minus check-in across shifts", () => {
    expect(
      sumSessionMinutes([
        rec(28, 9, 0, 13, 0), // ۲۴۰
        rec(28, 17, 0, 21, 0), // ۲۴۰
        rec(29, 9, 10, 12, 50), // ۲۲۰
      ])
    ).toBe(700);
  });

  it("a shift with a check-in but no check-out counts zero", () => {
    expect(sumSessionMinutes([rec(28, 9, 0, 13, 0), rec(29, 17, 5, null, null)])).toBe(240);
  });

  it("a day with no records at all — e.g. a leave day — counts zero", () => {
    expect(sumSessionMinutes([])).toBe(0);
  });

  it("check-out before check-in clamps to zero, not negative", () => {
    expect(sumSessionMinutes([rec(28, 13, 0, 9, 0)])).toBe(0);
  });
});

describe("countMissingCheckouts — شمار «خروج ثبت نشده» در گزارش ماهانه (M8)", () => {
  const at = (y: number, m: number, d: number, h: number, mi: number) =>
    new Date(Date.UTC(y, m - 1, d, h, mi));
  const rec = (d: number, inH: number, inM: number, outH: number | null, outM: number | null) => ({
    checkInAt: at(2026, 11, d, inH, inM),
    checkOutAt: outH === null ? null : at(2026, 11, d, outH, outM ?? 0),
  });

  it("counts only shifts with a check-in and no check-out", () => {
    expect(
      countMissingCheckouts([
        rec(28, 9, 0, 13, 0), // کامل
        rec(28, 17, 5, null, null), // خروج ثبت نشده
        rec(29, 9, 10, null, null), // خروج ثبت نشده
      ]),
    ).toBe(2);
  });

  it("a shift with neither check-in nor check-out is not missing", () => {
    expect(countMissingCheckouts([{ checkInAt: null, checkOutAt: null }])).toBe(0);
    expect(countMissingCheckouts([])).toBe(0);
  });

  it("a completed shift counts zero minutes and is not missing", () => {
    expect(countMissingCheckouts([rec(28, 9, 0, 13, 0)])).toBe(0);
    expect(sumSessionMinutes([rec(28, 9, 0, 13, 0), rec(29, 17, 5, null, null)])).toBe(240);
  });
});

describe("sortReportUsers — ترتیب گزارش حضور (۸ آذر ۱۴۰۵)", () => {
  it("sorts by total hours descending — most hours first", () => {
    const users = [
      { id: "a", totalMinutes: 0, absentSessions: 0, totalLateMinutes: 0 },
      { id: "b", totalMinutes: 500, absentSessions: 2, totalLateMinutes: 60 },
      { id: "c", totalMinutes: 248, absentSessions: 0, totalLateMinutes: 0 },
      { id: "d", totalMinutes: 500, absentSessions: 1, totalLateMinutes: 0 },
    ];
    expect(sortReportUsers(users).map((u) => u.id)).toEqual(["d", "b", "c", "a"]);
  });

  it("on equal hours, fewer absent shifts come first, then fewer late minutes", () => {
    const users = [
      { id: "a", totalMinutes: 300, absentSessions: 2, totalLateMinutes: 0 },
      { id: "b", totalMinutes: 300, absentSessions: 0, totalLateMinutes: 30 },
      { id: "c", totalMinutes: 300, absentSessions: 0, totalLateMinutes: 5 },
      { id: "d", totalMinutes: 300, absentSessions: 1, totalLateMinutes: 0 },
      { id: "e", totalMinutes: 300, absentSessions: 0, totalLateMinutes: 0 },
    ];
    expect(sortReportUsers(users).map((u) => u.id)).toEqual(["e", "c", "b", "d", "a"]);
  });

  it("does not mutate the input array", () => {
    const users = [
      { id: "a", totalMinutes: 0, absentSessions: 0, totalLateMinutes: 0 },
      { id: "b", totalMinutes: 500, absentSessions: 0, totalLateMinutes: 0 },
    ];
    const sorted = sortReportUsers(users);
    expect(users[0].id).toBe("a");
    expect(sorted[0].id).toBe("b");
  });
});

// رگرسیون باگ ۸ آذر ۱۴۰۵ — کارت «حضور امروز» ساعتِ ردیف اولِ فهرست
// (آرتین حمیدی، ۲۴۸ دقیقه) را به‌جای ساعتِ مدیر ساج (صفر، ۲ شیفت غایب)
// نشان می‌داد، چون برای مدیر /today و /weekly همهٔ مشاوران را مرتب به نام
// برمی‌گردانند و ردیف اول مالِ واردشده نیست. ردیفِ خودم فقط با شناسهٔ
// جلسه پیدا می‌شود؛ هرگز ردیفِ مشاورِ دیگری.
describe("findOwnRow", () => {
  // فهرست هفتگی مرتب‌شده مثل پاسخ واقعی /weekly: ردیف اول آرتین است
  const weeklyRows = [
    { id: "artin", name: "آرتین حمیدی", totalMinutes: 248, absentSessions: 0, totalLateMinutes: 0 },
    { id: "manager", name: "مدیر ساج", totalMinutes: 0, absentSessions: 2, totalLateMinutes: 0 },
    { id: "behzad", name: "بهزاد افشار", totalMinutes: 120, absentSessions: 1, totalLateMinutes: 45 },
  ];

  it("the manager sees their own row (00:00), not the first row (04:08)", () => {
    const row = findOwnRow(weeklyRows, "manager");
    expect(row?.id).toBe("manager");
    expect(row?.totalMinutes).toBe(0);
    expect(row?.absentSessions).toBe(2);
  });

  it("an advisor sees their own row even when they are not first", () => {
    expect(findOwnRow(weeklyRows, "behzad")?.totalMinutes).toBe(120);
    expect(findOwnRow(weeklyRows, "artin")?.totalMinutes).toBe(248);
  });

  it("an unknown id returns null — never another advisor's row", () => {
    expect(findOwnRow(weeklyRows, "no-such-user")).toBeNull();
  });

  it("a missing session id returns null — never the first row", () => {
    expect(findOwnRow(weeklyRows, undefined)).toBeNull();
    expect(findOwnRow(weeklyRows, null)).toBeNull();
    expect(findOwnRow(weeklyRows, "")).toBeNull();
  });

  it("an empty list returns null", () => {
    expect(findOwnRow([], "manager")).toBeNull();
  });
});

// قانون بهزاد ۲۵ آذر ۱۴۰۵: خروج در ۱۵ دقیقه اول بعد از ورود تأیید
// می‌خواهد تا دست اشتباهی خروج نزند؛ بعد از آن مستقیم ثبت می‌شود.
describe("needsCheckoutConfirm", () => {
  const checkIn = new Date("2026-12-16T06:00:00.000Z");
  const at = (min: number, sec = 0) => new Date(checkIn.getTime() + min * 60_000 + sec * 1000);

  it("window is 15 minutes", () => {
    expect(CHECKOUT_CONFIRM_WINDOW_MINUTES).toBe(15);
  });

  it("inside the window needs confirmation", () => {
    expect(needsCheckoutConfirm(checkIn, at(0))).toBe(true);
    expect(needsCheckoutConfirm(checkIn, at(1))).toBe(true);
    expect(needsCheckoutConfirm(checkIn, at(14, 59))).toBe(true);
  });

  it("at exactly 15 minutes and after, no confirmation", () => {
    expect(needsCheckoutConfirm(checkIn, at(15))).toBe(false);
    expect(needsCheckoutConfirm(checkIn, at(16))).toBe(false);
    expect(needsCheckoutConfirm(checkIn, at(240))).toBe(false);
  });

  it("accepts ISO strings (checkInAt from the API)", () => {
    expect(needsCheckoutConfirm(checkIn.toISOString(), at(5))).toBe(true);
    expect(needsCheckoutConfirm(checkIn.toISOString(), at(20))).toBe(false);
  });

  it("missing or invalid check-in never blocks checkout", () => {
    expect(needsCheckoutConfirm(null, at(1))).toBe(false);
    expect(needsCheckoutConfirm(undefined, at(1))).toBe(false);
    expect(needsCheckoutConfirm("not-a-date", at(1))).toBe(false);
  });
});
