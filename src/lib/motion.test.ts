import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const css = read("src/app/globals.css");

describe("spring + morph microinteractions", () => {
  it("defines spring-press, morph-state and success-pop with reduced-motion cover", () => {
    expect(css).toContain("@utility spring-press");
    expect(css).toContain("@utility morph-state");
    expect(css).toContain("@keyframes success-pop");
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
  });

  it("applies spring only to primary/sea buttons", () => {
    const btn = read("src/components/ui/Button.tsx");
    expect(btn).toContain('variant === "primary" || variant === "sea" ? "spring-press"');
  });

  it("morphs save button through saving to success check", () => {
    const save = read("src/components/ui/SaveButton.tsx");
    expect(save).toContain("در حال ذخیره…");
    expect(save).toContain("success-pop");
    expect(save).toContain("✓ ذخیره شد");
    expect(read("src/app/(dashboard)/attendance/page.tsx")).toContain("<SaveButton");
  });

  it("morphs handover status segmented control and badges", () => {
    expect(read("src/app/(dashboard)/handovers/page.tsx")).toContain("morph-state spring-press");
    expect(read("src/components/ui/Badge.tsx")).toContain("morph-state");
  });
});
