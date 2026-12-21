import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const page = readFileSync(
  join(process.cwd(), "src/app/(dashboard)/handovers/page.tsx"),
  "utf8",
);

describe("handover sheet in dark theme", () => {
  it("keeps the minutes sheet and photo appendix white paper in dark theme", () => {
    // .bg-white is remapped to a dark surface under [data-theme="dark"], so the
    // sheet needs its own always-white class or the PDF comes out dark.
    expect(css).toMatch(/\.handover-sheet\s*\{[^}]*background:\s*#fff\s*!important/);
    expect(css).toMatch(/\.handover-sheet\s*\{[^}]*color:\s*#171717\s*!important/);
    expect(page.match(/handover-sheet/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps status colours readable on the white sheet in dark theme", () => {
    expect(css).toMatch(/\.handover-sheet \.text-red-700\s*\{[^}]*!important/);
    expect(css).toMatch(/\.handover-sheet \.text-emerald-700\s*\{[^}]*!important/);
  });

  it("keeps the saved advisor signature on white in dark theme", () => {
    expect(css).toMatch(/\.handover-signature\s*\{[^}]*background:\s*#fff\s*!important/);
    expect(page).toContain("handover-signature");
  });

  it("makes the clear-signature button obvious and touchable", () => {
    // A bare 12px text link was easy to miss on the phone; it must be a real
    // button-sized target with a visible background in both themes.
    expect(page).toMatch(/min-h-11[^"]*bg-red-50[^"]*text-red-700[\s\S]*?✕ پاک کردن امضا/);
  });

  it("gives the signature pad more room for a finger", () => {
    expect(page).toMatch(/handover-signature h-40/);
  });
});
