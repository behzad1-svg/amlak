import { describe, it, expect } from "vitest";
import { OFFICE_RULES, OFFICE_RULES_INTRO, isScrolledToBottom, scrollProgress } from "./officeRules";

describe("قوانین دفتر", () => {
  it("هر هشت بخش برگه قوانین را دارد و هیچ بندی خالی نیست", () => {
    expect(OFFICE_RULES).toHaveLength(8);
    expect(OFFICE_RULES.map((s) => s.title)).toEqual([
      "حضور به‌موقع و نظم کاری",
      "آراستگی و تمیزکاری",
      "احترام به حقوق مشتری",
      "استفاده از منابع دفتر",
      "قوانین آگهی (دیوار، شیپور و سایر پلتفرم‌ها)",
      "روابط کاری و اخلاق حرفه‌ای",
      "مسئولیت‌پذیری و گزارش‌دهی",
      "تخلفات و برخورد انضباطی",
    ]);
    for (const section of OFFICE_RULES) {
      expect(section.items.length).toBeGreaterThan(0);
      for (const item of section.items) expect(item.trim().length).toBeGreaterThan(5);
    }
    expect(OFFICE_RULES_INTRO).toContain("الزامی است");
  });

  it("دکمه تأیید فقط بعد از اسکرول تا ته متن فعال می‌شود", () => {
    // متن بلند روی گوشی: اول راه هنوز به ته نرسیده
    expect(isScrolledToBottom(0, 700, 4000)).toBe(false);
    expect(isScrolledToBottom(2000, 700, 4000)).toBe(false);
    expect(scrollProgress(0, 700, 4000)).toBe(0);
    expect(scrollProgress(1650, 700, 4000)).toBeCloseTo(0.5);
    // ته متن (با تلرانس اسکرول لمسی)
    expect(isScrolledToBottom(3300, 700, 4000)).toBe(true);
    expect(isScrolledToBottom(3280, 700, 4000)).toBe(true);
    expect(scrollProgress(3300, 700, 4000)).toBe(1);
    // صفحه بزرگ که متن بدون اسکرول جا می‌شود
    expect(isScrolledToBottom(0, 1200, 1100)).toBe(true);
    expect(scrollProgress(0, 1200, 1100)).toBe(1);
  });
});
