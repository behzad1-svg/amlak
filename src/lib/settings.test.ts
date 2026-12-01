import { describe, expect, it, vi } from "vitest";
import { parseSettingValue } from "./settings";

describe("parseSettingValue", () => {
  it("returns the parsed value for valid JSON", () => {
    expect(parseSettingValue('["a","b"]', ["x"], "regions")).toEqual(["a", "b"]);
    expect(parseSettingValue('{"value":"APARTMENT"}', {}, "propertyTypes")).toEqual({ value: "APARTMENT" });
    expect(parseSettingValue("12", 10, "taxRate")).toBe(12);
  });

  it("returns the fallback for a missing row", () => {
    expect(parseSettingValue(null, ["x"], "regions")).toEqual(["x"]);
    expect(parseSettingValue(undefined, 10, "taxRate")).toBe(10);
  });

  it("returns the fallback and logs the corruption for invalid JSON", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(parseSettingValue("{corrupt", ["x"], "regions")).toEqual(["x"]);
      expect(err).toHaveBeenCalledOnce();
      expect(String(err.mock.calls[0][0])).toContain("regions");
    } finally {
      err.mockRestore();
    }
  });

  it("returns the fallback for JSON null", () => {
    expect(parseSettingValue("null", ["x"], "regions")).toEqual(["x"]);
  });
});
