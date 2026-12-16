import { describe, expect, it } from "vitest";
import { normalizeDigitsForSearch, toFaDigitsInText } from "./utils";

describe("toFaDigitsInText", () => {
  it("converts Latin digits inside free text to Persian digits", () => {
    expect(toFaDigitsInText("خانم مختاری تا 20")).toBe("خانم مختاری تا ۲۰");
    expect(toFaDigitsInText("آپارتمان 2خوابه پلاک 12/3")).toBe("آپارتمان ۲خوابه پلاک ۱۲/۳");
  });

  it("converts Arabic digits too and leaves Persian digits alone", () => {
    expect(toFaDigitsInText("تا ٢٠ و ۳۰")).toBe("تا ۲۰ و ۳۰");
  });

  it("keeps length so the caret does not jump", () => {
    const s = "مختاری 20 تا 5";
    expect(toFaDigitsInText(s)).toHaveLength(s.length);
  });
});

describe("normalizeDigitsForSearch", () => {
  it("matches a Persian-digit stored name from a Latin-digit query and vice versa", () => {
    const stored = normalizeDigitsForSearch("خانم مختاری تا ۲۰");
    expect(stored).toContain(normalizeDigitsForSearch("مختاری تا 20"));
    expect(normalizeDigitsForSearch("خانم مختاری تا 20")).toContain(
      normalizeDigitsForSearch("مختاری تا ۲۰"),
    );
  });
});
