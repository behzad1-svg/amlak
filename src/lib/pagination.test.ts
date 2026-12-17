import { describe, it, expect } from "vitest";
import { isTruncated, listHeaders, parsePageParams } from "./pagination";

describe("pagination helpers", () => {
  it("defaults and clamps page/limit", () => {
    expect(parsePageParams(new URLSearchParams(""), 200, 200)).toEqual({ page: 1, limit: 200, skip: 0 });
    expect(parsePageParams(new URLSearchParams("page=3&limit=50"), 200, 200)).toEqual({ page: 3, limit: 50, skip: 100 });
    expect(parsePageParams(new URLSearchParams("page=0&limit=9999"), 200, 200)).toEqual({ page: 1, limit: 200, skip: 0 });
    expect(parsePageParams(new URLSearchParams("page=abc&limit=xyz"), 100, 200)).toEqual({ page: 1, limit: 100, skip: 0 });
  });

  it("signals truncation only when rows remain", () => {
    expect(listHeaders(250, 200, 0)).toEqual({ "X-Total-Count": "250", "X-Truncated": "true" });
    expect(listHeaders(250, 50, 200)).toEqual({ "X-Total-Count": "250" });
    expect(isTruncated(10, 10, 0)).toBe(false);
    expect(isTruncated(11, 10, 0)).toBe(true);
  });
});
