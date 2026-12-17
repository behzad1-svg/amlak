import { describe, expect, it } from "vitest";
import { combineDateTime, QUICK_CALLS, timeFromIso } from "./customerDetailShared";

describe("customerDetailShared helpers (characterization, phase 6 split)", () => {
  it("combineDateTime returns null without a date", () => {
    expect(combineDateTime(null, "12:00")).toBeNull();
  });

  it("combineDateTime sets the given local time", () => {
    const out = combineDateTime("2026-12-20T00:00:00.000Z", "09:30");
    expect(out).not.toBeNull();
    expect(timeFromIso(out)).toBe("09:30");
  });

  it("combineDateTime falls back to noon on a bad time", () => {
    const out = combineDateTime("2026-12-20T00:00:00.000Z", "x:y");
    expect(timeFromIso(out)).toBe("12:00");
  });

  it("timeFromIso defaults to noon", () => {
    expect(timeFromIso(null)).toBe("12:00");
    expect(timeFromIso("not-a-date")).toBe("12:00");
  });

  it("QUICK_CALLS keeps the four quick outcomes", () => {
    expect(QUICK_CALLS.map((q) => q.key)).toEqual(["answered", "noanswer", "viewing", "callback"]);
    expect(QUICK_CALLS[2].stage).toBe("VIEWING");
  });
});
