// Audit قرارداد: ساخت/ویرایش/حذف باید داخل تراکنش و با رکورد Audit باشند؛
// شکست Audit یعنی کل عملیات برمی‌گردد و قرارداد بی‌رد ساخته/حذف نمی‌شود.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const prismaMock = vi.hoisted(() => ({
  contract: { create: vi.fn(), update: vi.fn(), delete: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  $transaction: vi.fn(),
}));
const sessionMock = vi.hoisted(() => ({
  user: { id: "u-owner", role: "OWNER", isContractManager: true } as { id: string; role: string; isContractManager?: boolean },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const auditMock = vi.hoisted(() => ({ createAuditLog: vi.fn<(arg: unknown) => Promise<void>>(async () => undefined) }));
vi.mock("@/lib/audit", () => auditMock);

vi.mock("@/lib/contracts", () => ({
  CONTRACT_INCLUDE: {},
  requireContractAccess: async () => ({
    error: null,
    status: 200,
    session: { user: sessionMock.user },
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

import { GET, POST } from "./route";
import { PUT, PATCH, DELETE } from "./[id]/route";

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
  archivedAt: null,
  archivedById: null,
  deletedAt: null,
  deletedById: null,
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
    sessionMock.user = { id: "u-owner", role: "OWNER", isContractManager: true };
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

  it("حذف نرم مدیر قرارداد: update با deletedAt، بدون حذف فیزیکی، Audit داخل تراکنش", async () => {
    prismaMock.contract.findFirst.mockResolvedValue(existing);
    prismaMock.contract.update.mockResolvedValue({ ...existing, deletedAt: new Date(), deletedById: "u-owner" });
    const res = await DELETE(req("DELETE"), ctx);
    expect(res.status).toBe(200);
    expect(prismaMock.contract.delete).not.toHaveBeenCalled();
    const updateArg = prismaMock.contract.update.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(updateArg.data.deletedAt).toBeInstanceOf(Date);
    expect(updateArg.data.deletedById).toBe("u-owner");
    expect(auditMock.createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CONTRACT_DELETED", entityId: "ct1", client: prismaMock })
    );
  });

  it("حذف برای غیر مدیر قرارداد ممنوع است، حتی قرارداد خودش", async () => {
    sessionMock.user = { id: "u-owner", role: "OWNER", isContractManager: false };
    const res = await DELETE(req("DELETE"), ctx);
    expect(res.status).toBe(403);
    expect(prismaMock.contract.update).not.toHaveBeenCalled();
    expect(prismaMock.contract.delete).not.toHaveBeenCalled();
    expect(auditMock.createAuditLog).not.toHaveBeenCalled();
  });

  it("شکست Audit در حذف نرم، خطا را برمی‌گرداند (تراکنش برمی‌گردد)", async () => {
    prismaMock.contract.findFirst.mockResolvedValue(existing);
    prismaMock.contract.update.mockResolvedValue({ ...existing, deletedAt: new Date(), deletedById: "u-owner" });
    auditMock.createAuditLog.mockRejectedValue(new Error("audit down"));
    await expect(DELETE(req("DELETE"), ctx)).rejects.toThrow("audit down");
  });

  it("بایگانی: archivedAt و انجام‌دهنده ثبت و Audit CONTRACT_ARCHIVED نوشته می‌شود", async () => {
    prismaMock.contract.findFirst.mockResolvedValue(existing);
    prismaMock.contract.update.mockResolvedValue({ ...existing, archivedAt: new Date(), archivedById: "u-owner" });
    const res = await PATCH(req("PATCH", { action: "archive" }), ctx);
    expect(res.status).toBe(200);
    const findArg = prismaMock.contract.findFirst.mock.calls[0][0] as { where: Record<string, unknown> };
    expect(findArg.where).toMatchObject({ createdById: "u-owner", deletedAt: null, archivedAt: null });
    const updateArg = prismaMock.contract.update.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(updateArg.data.archivedAt).toBeInstanceOf(Date);
    expect(updateArg.data.archivedById).toBe("u-owner");
    expect(auditMock.createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CONTRACT_ARCHIVED", entityId: "ct1", client: prismaMock })
    );
  });

  it("برگرداندن از بایگانی: archivedAt پاک و Audit CONTRACT_RESTORED نوشته می‌شود", async () => {
    prismaMock.contract.findFirst.mockResolvedValue({ ...existing, archivedAt: new Date(), archivedById: "u-owner" });
    prismaMock.contract.update.mockResolvedValue(existing);
    const res = await PATCH(req("PATCH", { action: "restore" }), ctx);
    expect(res.status).toBe(200);
    const findArg = prismaMock.contract.findFirst.mock.calls[0][0] as { where: Record<string, unknown> };
    expect(findArg.where.archivedAt).toEqual({ not: null });
    const updateArg = prismaMock.contract.update.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(updateArg.data).toEqual({ archivedAt: null, archivedById: null });
    expect(auditMock.createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CONTRACT_RESTORED", entityId: "ct1", client: prismaMock })
    );
  });

  it("فهرست اصلی بایگانی و حذف‌شده را ندارد؛ فهرست بایگانی فقط بایگانی‌هاست", async () => {
    prismaMock.contract.findMany.mockResolvedValue([]);
    prismaMock.contract.count.mockResolvedValue(250);
    const res = await GET(new NextRequest("http://localhost/api/contracts"));
    expect(res.status).toBe(200);
    let arg = prismaMock.contract.findMany.mock.calls[0][0] as { where: Record<string, unknown> };
    expect(arg.where).toMatchObject({ createdById: "u-owner", deletedAt: null, archivedAt: null });
    const body = await res.json();
    expect(body.canDelete).toBe(true);
    // صفحه‌بندی و نشانهٔ برش: ۲۵۰ قرارداد، صفحهٔ اول ۲۰۰تایی
    expect(body).toMatchObject({ total: 250, page: 1, limit: 200, truncated: true });
    expect(arg).toMatchObject({ skip: 0, take: 200 });
    await GET(new NextRequest("http://localhost/api/contracts?archived=1"));
    arg = prismaMock.contract.findMany.mock.calls[1][0] as { where: Record<string, unknown> };
    expect(arg.where).toMatchObject({ createdById: "u-owner", deletedAt: null, archivedAt: { not: null } });
  });

  it("قرارداد دیگران پیدا نمی‌شود و Audit هم ثبت نمی‌شود", async () => {
    prismaMock.contract.findFirst.mockResolvedValue(null);
    const res = await DELETE(req("DELETE"), ctx);
    expect(res.status).toBe(404);
    expect(auditMock.createAuditLog).not.toHaveBeenCalled();
  });
});
