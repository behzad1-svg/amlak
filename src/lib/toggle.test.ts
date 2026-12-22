import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("bright toggle switches", () => {
  it("on is vivid emerald with check, off is visible slate with cross", () => {
    const t = read("src/components/ui/Toggle.tsx");
    expect(t).toContain("bg-emerald-500");
    expect(t).toContain("bg-slate-400");
    expect(t).toContain('checked ? "✓" : "✕"');
  });

  it("disabled-but-on toggle stays full colour (appraisal tick)", () => {
    const t = read("src/components/ui/Toggle.tsx");
    expect(t).toContain("disabled && checked && \"pointer-events-none\"");
    expect(t).not.toContain("disabled && \"opacity-50");
  });

  it("no دارد/ندارد or روشن/خاموش text labels beside toggles (tick/cross only)", () => {
    expect(read("src/app/(dashboard)/properties/new/page.tsx")).not.toContain("stateText");
    expect(read("src/app/(dashboard)/attendance/page.tsx")).not.toContain("stateText");
    expect(read("src/components/ui/Toggle.tsx")).not.toContain("stateText");
  });
});
