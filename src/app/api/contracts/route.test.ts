// Audit قرارداد: ساخت/ویرایش/حذف باید داخل تراکنش و با رکورد Audit باشند؛
// شکست Audit یعنی کل عملیات برمی‌گردد و قرارداد بی‌رد ساخته/حذف نمی‌شود.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const prismaMock = vi.hoisted(() => ({
  contract: { create: vi.fn(), update: vi.fn(), delete: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const auditMock = vi.hoisted(() => ({ createAuditLog: vi.fn<(arg: unknown) => Promise<void>>(async () => undefined) }));
vi.mock("@/lib/audit", () => auditMock);

vi.mock("@/lib/contracts", () => ({
  CONTRACT_INCLUDE: {},
  requireContractAccess: async () => ({
    error: null,
    status: 200,
    session: { user: { id: "u-owner", role: "OWNER" } },
  }),
  parseContractPayload: (body: Record<string, unknown>) => ({
    payload: {
      kind: body.kind ?? "RENT",
      data: body.data ?? { values: [{ v: "IR123456" }], countA: 1, countB: 1 },
      partyAName: (body.partyAName as string) ?? "موجر",
      partyBName: (body.partyBName as string) ?? "مستاجر",
      customerAId: null,
      customerBId: null,
      propertyId: null,
      rentEndAt: null,
    },
  }),
  validateContractReferences: async () => null,
}));

import { POST } from "./route";
import { PUT, DELETE } from "./[id]/route";

const existing = {
  id: "ct1",
  kind: "RENT",
  data: { values: [{ v: "IR123456" }], countA: 1, countB: 1 },
  partyAName: "موجر",
  partyBName: "مستاجر",
  customerAId: null,
  customerBId: null,
  propertyId: null,
  rentEndAt: null,
};

function req(method: string, body: Record<string, unknown> = {}) {
  return new NextRequest("http://localhost/api/contracts", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const ctx = { params: Promise.resolve({ id: "ct1" }) };

describe("Audit قراردادها", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(prismaMock));
    auditMock.createAuditLog.mockResolvedValue(undefined);
  });

  it("ساخت: قرارداد و Audit CONTRACT_CREATED در یک تراکنش، بدون مقدار فرم", async () => {
    prismaMock.contract.create.mockResolvedValue(existing);
    const res = await POST(req("POST"));
    expect(res.status).toBe(201);
    expect(prismaMock.$transaction).toHaveBeenCalled();
    expect(auditMock.createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "u-owner",
        action: "CONTRACT_CREATED",
        entityType: "Contract",
        entityId: "ct1",
        client: prismaMock,
      })
    );
    const arg = auditMock.createAuditLog.mock.calls[0][0] as { newValue: unknown };
    expect(JSON.stringify(arg.newValue)).not.toContain("IR123456");
  });

  it("ویرایش: Audit CONTRACT_UPDATED با مقدار قبلی/جدید فیلد عوض‌شده", async () => {
    prismaMock.contract.findFirst.mockResolvedValue(existing);
    prismaMock.contract.update.mockResolvedValue({ ...existing, partyBName: "مستاجر تازه" });
    const res = await PUT(req("PUT", { partyBName: "مستاجر تازه" }), ctx);
    expect(res.status).toBe(200);
    const arg = auditMock.createAuditLog.mock.calls[0][0] as {
      action: string; oldValue: Record<string, unknown>; newValue: Record<string, unknown>;
    };
    expect(arg.action).toBe("CONTRACT_UPDATED");
    expect(arg.oldValue.partyBName).toBe("مستاجر");
    expect(arg.newValue.partyBName).toBe("مستاجر تازه");
  });

  it("حذف: Audit CONTRACT_DELETED با snapshot قبلی، داخل تراکنش", async () => {
    prismaMock.contract.findFirst.mockResolvedValue(existing);
    prismaMock.contract.delete.mockResolvedValue(existing);
    const res = await DELETE(req("DELETE"), ctx);
    expect(res.status).toBe(200);
    expect(auditMock.createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CONTRACT_DELETED", entityId: "ct1", client: prismaMock })
    );
  });

  it("شکست Audit در حذف، خطا را برمی‌گرداند (تراکنش برمی‌گردد)", async () => {
    prismaMock.contract.findFirst.mockResolvedValue(existing);
    prismaMock.contract.delete.mockResolvedValue(existing);
    auditMock.createAuditLog.mockRejectedValue(new Error("audit down"));
    await expect(DELETE(req("DELETE"), ctx)).rejects.toThrow("audit down");
  });

  it("قرارداد دیگران پیدا نمی‌شود و Audit هم ثبت نمی‌شود", async () => {
    prismaMock.contract.findFirst.mockResolvedValue(null);
    const res = await DELETE(req("DELETE"), ctx);
    expect(res.status).toBe(404);
    expect(auditMock.createAuditLog).not.toHaveBeenCalled();
  });
});
