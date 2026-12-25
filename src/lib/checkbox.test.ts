import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

// قانون بهزاد ۲۰۲۶-۱۲-۲۵: تاگل فقط برای روشن/خاموش فوری؛
// انتخاب داخل فرم که با ذخیره اعمال می‌شود چک‌باکس است.
describe("in-form selections are checkboxes, instant switches stay toggles", () => {
  it("Checkbox is a real checkbox input and stops click bubbling (no double toggle from clickable rows)", () => {
    const c = read("src/components/ui/Checkbox.tsx");
    expect(c).toContain('type="checkbox"');
    expect(c).toContain("e.stopPropagation()");
    expect(c).toContain("onChange(e.target.checked)");
  });

  it("checkbox colours come from theme tokens (readable in light and dark)", () => {
    const c = read("src/components/ui/Checkbox.tsx");
    expect(c).toContain("border-[var(--ink-3)]");
    expect(c).toContain("bg-[var(--paper)]");
    expect(c).toContain("checked:bg-[var(--sea)]");
    expect(c).toContain("peer-checked:opacity-100");
  });

  const formFiles = [
    "src/app/(dashboard)/properties/new/page.tsx",
    "src/app/(dashboard)/properties/[id]/page.tsx",
    "src/app/(dashboard)/customers/[id]/page.tsx",
    "src/app/(dashboard)/phonebook/page.tsx",
    "src/app/(dashboard)/attendance/page.tsx",
  ];
  it.each(formFiles)("%s uses Checkbox and no Toggle", (f) => {
    const s = read(f);
    expect(s).toContain('from "@/components/ui/Checkbox"');
    expect(s).not.toContain("<Toggle");
    expect(s).not.toContain('from "@/components/ui/Toggle"');
  });

  const instantFiles = [
    "src/app/(dashboard)/users/page.tsx",
    "src/app/(dashboard)/customers/page.tsx",
    "src/components/properties/AppraisalCheck.tsx",
  ];
  it.each(instantFiles)("%s keeps instant Toggle", (f) => {
    const s = read(f);
    expect(s).toContain("<Toggle");
    expect(s).not.toContain("<Checkbox");
  });
});
