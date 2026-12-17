import { describe, it, expect, vi, beforeEach } from "vitest";

const prismaMock = vi.hoisted(() => ({
  auditLog: { create: vi.fn() },
}));
vi.mock("./prisma", () => ({ prisma: prismaMock }));

import { createAuditLog, diffSensitiveFields, maskPhoneForAudit } from "./audit";

describe("createAuditLog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("فیلدهای حساس (شبا/کارت/تلفن/رمز) در هر عمقی حذف می‌شوند", async () => {
    prismaMock.auditLog.create.mockResolvedValue({});
    await createAuditLog({
      actorId: "u1",
      action: "X",
      entityType: "Contract",
      entityId: "c1",
      oldValue: { shaba: "IR123", nested: { cardNumber: "6037", phone: "0917", keep: 1 } },
      newValue: { iban: "IR999", password: "secret", amount: BigInt(500) },
    } as never);
    const data = prismaMock.auditLog.create.mock.calls[0][0].data;
    expect(data.oldValue).not.toContain("IR123");
    expect(data.oldValue).not.toContain("6037");
    expect(data.oldValue).not.toContain("0917");
    expect(data.oldValue).toContain('"keep":1');
    expect(data.newValue).not.toContain("IR999");
    expect(data.newValue).not.toContain("secret");
    expect(data.newValue).toContain('"amount":"500"');
  });

  it("شکست Audit داخل تراکنش خطا را برمی‌گرداند تا عملیات برگردد", async () => {
    const tx = { auditLog: { create: vi.fn().mockRejectedValue(new Error("db down")) } };
    await expect(
      createAuditLog({
        actorId: "u1", action: "CONTRACT_DELETED", entityType: "Contract", entityId: "c1",
        client: tx as never,
      })
    ).rejects.toThrow("db down");
  });

  it("شکست Audit بیرون تراکنش عملیات را نمی‌شکند ولی لاگ می‌شود", async () => {
    prismaMock.auditLog.create.mockRejectedValue(new Error("db down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      createAuditLog({ actorId: "u1", action: "X", entityType: "Customer", entityId: "c1" })
    ).resolves.toBeUndefined();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});

describe("diffSensitiveFields", () => {
  it("مقدار قبلی/جدید مبلغ و وضعیت، تلفن ماسک‌شده", () => {
    const diff = diffSensitiveFields(
      { status: "PENDING", commissionToman: BigInt(100), phone: "09173700135", name: "الف" },
      { status: "COMPLETED", commissionToman: BigInt(200), phone: "09120001111", name: "الف" },
      ["status", "commissionToman", "phone", "name"]
    );
    expect(diff.changedFields).toEqual(["status", "commissionToman", "phone"]);
    expect(diff.oldValue).toMatchObject({ status: "PENDING", commissionToman: "100", phoneMasked: "***0135" });
    expect(diff.newValue).toMatchObject({ status: "COMPLETED", commissionToman: "200", phoneMasked: "***1111" });
    expect(JSON.stringify(diff)).not.toContain("09173700135");
  });

  it("تغییر تلفن با چهار رقم آخر یکسان هم تغییر حساب می‌شود", () => {
    const diff = diffSensitiveFields({ phone: "09173700135" }, { phone: "09350000135" }, ["phone"]);
    expect(diff.changedFields).toEqual(["phone"]);
  });
});

describe("maskPhoneForAudit", () => {
  it("فقط چهار رقم آخر", () => {
    expect(maskPhoneForAudit("09173700135")).toBe("***0135");
    expect(maskPhoneForAudit(null)).toBeNull();
    expect(maskPhoneForAudit("")).toBeNull();
  });
});
