import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "src/app/(dashboard)/users/page.tsx"), "utf8");

describe("user management active/inactive tabs", () => {
  it("defaults to active users only, with clean tabs", () => {
    expect(page).toContain('useState<"active" | "inactive" | "all">("active")');
    expect(page).toContain("فعال‌ها");
    expect(page).toContain("غیرفعال‌ها");
    expect(page).toContain('statusTab === "all" || (statusTab === "active") === u.active');
  });

  it("searches within the selected tab", () => {
    expect(page).toContain("tabUsers.filter(");
    expect(page).toContain("کاربری با این نام یا شماره در این تب پیدا نشد.");
  });
});
