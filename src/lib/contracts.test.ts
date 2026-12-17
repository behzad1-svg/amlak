// ارجاع‌های قرارداد (مشتری/ملک) نباید راه دور زدن ماسک و مالکیت باشند:
// مدیر قراردادیِ مشاور فقط به مشتری خودش و ملکی که اطلاعات کاملش را
// می‌بیند می‌تواند ارجاع بدهد؛ مدیر (OWNER) به همه.
import { describe, it, expect, vi } from "vitest";
import { validateContractReferences } from "./contracts";

const AGENT = { id: "u-agent", role: "AGENT" };
const OWNER = { id: "u-owner", role: "OWNER" };

function db(over: Record<string, unknown> = {}) {
  return {
    customer: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === "c-mine"
          ? { assignedAgentId: AGENT.id, deletedAt: null }
          : where.id === "c-deleted"
            ? { assignedAgentId: AGENT.id, deletedAt: new Date() }
          : where.id === "c-theirs"
            ? { assignedAgentId: "u-other" }
            : null
      ),
    },
    property: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === "p-mine"
          ? { id: "p-mine", listedById: AGENT.id, visibility: "RESTRICTED", isOfficeFile: false, deletedAt: null }
          : where.id === "p-team"
            ? { id: "p-team", listedById: "u-other", visibility: "TEAM_VISIBLE", isOfficeFile: false, deletedAt: null }
            : where.id === "p-office"
              ? { id: "p-office", listedById: "u-other", visibility: "TEAM_VISIBLE", isOfficeFile: true, deletedAt: null }
              : where.id === "p-granted"
                ? { id: "p-granted", listedById: "u-other", visibility: "RESTRICTED", isOfficeFile: false, deletedAt: null }
                : null
      ),
    },
    propertyAccess: {
      findFirst: vi.fn(async ({ where }: { where: { propertyId: string } }) =>
        where.propertyId === "p-granted" ? { id: "pa1" } : null
      ),
    },
    ...over,
  };
}

const refs = (r: Partial<{ customerAId: string | null; customerBId: string | null; propertyId: string | null }>) => ({
  customerAId: null,
  customerBId: null,
  propertyId: null,
  ...r,
});

describe("validateContractReferences — چک دسترسی ارجاع‌های قرارداد", () => {
  it("مشتری دیگران برای مشاور رد می‌شود", async () => {
    const err = await validateContractReferences(db() as never, AGENT, refs({ customerAId: "c-theirs" }));
    expect(err).toBeTruthy();
  });

  it("مشتری خود مشاور پذیرفته می‌شود", async () => {
    const err = await validateContractReferences(db() as never, AGENT, refs({ customerBId: "c-mine" }));
    expect(err).toBeNull();
  });

  it("ملک TEAM_VISIBLE دیگران (ماسک‌شده) برای مشاور رد می‌شود", async () => {
    const err = await validateContractReferences(db() as never, AGENT, refs({ propertyId: "p-team" }));
    expect(err).toBeTruthy();
  });

  it("ملک خود مشاور، فایل دفتر و ملک دارای دسترسی صریح پذیرفته می‌شوند", async () => {
    for (const propertyId of ["p-mine", "p-office", "p-granted"]) {
      const err = await validateContractReferences(db() as never, AGENT, refs({ propertyId }));
      expect(err).toBeNull();
    }
  });

  it("مدیر به مشتری و ملک دیگران هم می‌تواند ارجاع بدهد", async () => {
    const err = await validateContractReferences(
      db() as never,
      OWNER,
      refs({ customerAId: "c-theirs", propertyId: "p-team" })
    );
    expect(err).toBeNull();
  });

  it("ارجاع ناموجود رد می‌شود و وجود رکورد لو نمی‌رود", async () => {
    const errMissing = await validateContractReferences(db() as never, AGENT, refs({ customerAId: "c-nope" }));
    const errTheirs = await validateContractReferences(db() as never, AGENT, refs({ customerAId: "c-theirs" }));
    expect(errMissing).toBeTruthy();
    expect(errMissing).toBe(errTheirs);
  });

  it("بدون ارجاع، خطایی نیست", async () => {
    const err = await validateContractReferences(db() as never, AGENT, refs({}));
    expect(err).toBeNull();
});

  it("مشتری حذف‌شده برای هیچ‌کس ارجاع‌پذیر نیست", async () => {
    const err = await validateContractReferences(db() as never, OWNER, refs({ customerAId: "c-deleted" }));
    expect(err).toBeTruthy();
  });
});
