import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("header clock", () => {
  it("shows weekday and Jalali date on mobile too, not only sm+", () => {
    const shell = readFileSync(
      join(process.cwd(), "src/components/layout/DashboardShell.tsx"),
      "utf8",
    );
    expect(shell).toContain(
      "{getTehranWeekdayLong(now)} {formatJalaliDayMonth(now)} · {formatTehranTime(now)}",
    );
    expect(shell).not.toContain(
      'hidden sm:inline">{getTehranWeekdayLong(now)}',
    );
  });

  it("attendance settings entry button is coloured, not outline", () => {
    const page = readFileSync(
      join(process.cwd(), "src/app/(dashboard)/attendance/page.tsx"),
      "utf8",
    );
    expect(page).toContain(
      '<Button variant="sea" size="sm" onClick={() => setShowSettings((v) => !v)}>',
    );
  });

  it("attendance export mode toggle is coloured, no undefined accent var", () => {
    const page = readFileSync(
      join(process.cwd(), "src/app/(dashboard)/attendance/page.tsx"),
      "utf8",
    );
    expect(page).not.toContain("var(--accent)");
    expect(page).toContain("border-[var(--sea)] bg-[var(--sea)]");
    expect(page).toContain("bg-[var(--sea-soft)]");
  });

  it("leave cancel button is visible danger with advisor name for others", () => {
    const card = readFileSync(
      join(process.cwd(), "src/components/attendance/AttendanceTodayCard.tsx"),
      "utf8",
    );
    expect(card).toContain('variant="danger"');
    expect(card).toContain("لغو مرخصی");
    expect(card).toContain("first.userId !== meId");
    expect(card).toContain("first.userName");
  });
});
