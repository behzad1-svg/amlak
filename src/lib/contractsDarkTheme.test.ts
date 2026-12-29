import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const page = readFileSync(
  join(process.cwd(), "src/app/(dashboard)/contracts/page.tsx"),
  "utf8",
);

describe("contracts page in dark theme", () => {
  it("saved-list message bar uses a theme surface, not fixed neutral-50", () => {
    // bg-neutral-50 has no dark remap: the bar stayed white while
    // text-[var(--ink)] turned light, so the message was invisible.
    expect(page).not.toMatch(/bg-neutral-50 px-4 py-2\.5[^"]*text-\[var\(--ink\)\]/);
    expect(page).toMatch(/bg-\[var\(--paper-2\)\] px-4 py-2\.5[^"]*text-\[var\(--ink\)\]/);
  });

  it("party add/remove buttons stay readable on the white contract paper", () => {
    // The paper is always white, but --steel-soft/--steel flip in dark theme
    // and .contract-page forced button text to #171717: black pills.
    expect(css).toMatch(/\.contract-page\s*\{[^}]*--steel-soft:\s*#E8EFF6/);
    expect(css).toMatch(/\.contract-page\s*\{[^}]*--steel:\s*#2F5D8A/);
    expect(css).not.toMatch(/\.contract-page input, \.contract-page textarea, \.contract-page button/);
  });
});
