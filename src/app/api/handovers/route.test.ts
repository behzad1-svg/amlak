import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "./route";
import { GET as GET_ONE, DELETE } from "./[id]/route";
import { GET as GET_MY_SIG, PUT as PUT_MY_SIG, DELETE as DELETE_MY_SIG } from "./my-signature/route";
import { emptyHandoverItems } from "@/lib/handover";
import type { MockSession } from "@/lib/test-session";

const authSession = vi.hoisted(() => ({ current: null as MockSession | null }));
vi.mock("@/lib/auth", () => ({ getSessionFromCookies: async () => authSession.current }));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));
const prismaMock = vi.hoisted(() => ({
  handover: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

function session(id: string, role: string): MockSession {
  return { user: { id, name: "تست", role, active: true, tokenVersion: 1, permissions: {} }, payload: { userId: id, role, tokenVersion: 1 } } as MockSession;
}
const body = {
  kind: "TENANT", delivererName: "مالک تست", receiverName: "مستاجر تست",
  items: emptyHandoverItems().map((i) => ({ ...i, status: "OK" as const })),
};

describe("handovers API", () => {
  beforeEach(() => vi.clearAllMocks());

  it("agent list is scoped to own handovers, owner sees all", async () => {
    prismaMock.handover.findMany.mockResolvedValue([]);
    authSession.current = session("agent1", "AGENT");
    await GET();
    expect(prismaMock.handover.findMany.mock.calls[0][0].where).toEqual({ AND: [{ advisorId: "agent1" }] });
    authSession.current = session("owner1", "OWNER");
    await GET();
    expect(prismaMock.handover.findMany.mock.calls[1][0].where).toEqual({});
  });

it("search by owner, tenant and date stays inside the agent scope", async () => {
    prismaMock.handover.findMany.mockResolvedValue([]);
    authSession.current = session("agent1", "AGENT");
    const url = "http://x/api/handovers?owner=" + encodeURIComponent("رضایی") +
      "&tenant=" + encodeURIComponent("۰۹۱۷") + "&from=2026-12-20T08:30:00.000Z&to=2026-12-21T08:30:00.000Z";
    const res = await GET(new NextRequest(url));
    expect(res.status).toBe(200);
    const where = prismaMock.handover.findMany.mock.calls[0][0].where;
    // محدوده مشاور همیشه اولین شرط است؛ جستجو آن را دور نمی‌زند
    expect(where.AND[0]).toEqual({ advisorId: "agent1" });
    const flat = JSON.stringify(where);
    expect(flat).toContain("delivererName");
    expect(flat).toContain("رضایی");
    expect(flat).toContain("receiverName");
    // شماره با ارقام فارسی هم گونه لاتین می‌سازد تا موبایل ذخیره‌شده پیدا شود
    expect(flat).toContain("0917");
    const dateCond = where.AND.find((c: Record<string, unknown>) => "handedAt" in c);
    expect(dateCond.handedAt.gte).toBeInstanceOf(Date);
    expect(dateCond.handedAt.lt).toBeInstanceOf(Date);
    expect(dateCond.handedAt.lt.getTime()).toBeGreaterThan(dateCond.handedAt.gte.getTime());
  });

  it("owner search has no advisor scope but still filters", async () => {
    prismaMock.handover.findMany.mockResolvedValue([]);
    authSession.current = session("owner1", "OWNER");
    await GET(new NextRequest("http://x/api/handovers?tenant=" + encodeURIComponent("کریمی")));
    const where = prismaMock.handover.findMany.mock.calls[0][0].where;
    expect(JSON.stringify(where)).not.toContain("advisorId");
    expect(JSON.stringify(where)).toContain("کریمی");
  });

  it("rejects an inverted date range", async () => {
    authSession.current = session("agent1", "AGENT");
    const res = await GET(new NextRequest("http://x/api/handovers?from=2026-12-21T08:30:00.000Z&to=2026-12-20T08:30:00.000Z"));
    expect(res.status).toBe(400);
    expect(prismaMock.handover.findMany).not.toHaveBeenCalled();
  });

  it("creates handover for the signed-in advisor", async () => {
    authSession.current = session("agent1", "AGENT");
    prismaMock.handover.create.mockResolvedValue({ id: "h1", ...body });
    const res = await POST(new NextRequest("http://x/api/handovers", { method: "POST", body: JSON.stringify(body) }));
    expect(res.status).toBe(201);
    expect(prismaMock.handover.create.mock.calls[0][0].data.advisorId).toBe("agent1");
  });

  it("rejects more than two photos per item", async () => {
    authSession.current = session("agent1", "AGENT");
    const photo = "data:image/jpeg;base64," + "A".repeat(100);
    const bad = { ...body, items: body.items.map((i, idx) => idx === 0 ? { ...i, photos: [photo, photo, photo] } : i) };
    const res = await POST(new NextRequest("http://x/api/handovers", { method: "POST", body: JSON.stringify(bad) }));
    expect(res.status).toBe(400);
  });

  it("agent cannot read another advisor's handover", async () => {
    authSession.current = session("agent2", "AGENT");
    prismaMock.handover.findUnique.mockResolvedValue({ id: "h1", advisorId: "agent1" });
    const res = await GET_ONE(new NextRequest("http://x/api/handovers/h1"), { params: Promise.resolve({ id: "h1" }) });
    expect(res.status).toBe(403);
  });

  it("only owner can delete", async () => {
    authSession.current = session("agent1", "AGENT");
    const res = await DELETE(new NextRequest("http://x/api/handovers/h1", { method: "DELETE" }), { params: Promise.resolve({ id: "h1" }) });
    expect(res.status).toBe(403);
  });

  it("advisor signature auto-fills from saved signature on create", async () => {
    authSession.current = session("agent1", "AGENT");
    const sig = "data:image/png;base64," + "A".repeat(100);
    prismaMock.user.findUnique.mockResolvedValue({ signature: sig });
    prismaMock.handover.create.mockResolvedValue({ id: "h2", ...body });
    const res = await POST(new NextRequest("http://x/api/handovers", { method: "POST", body: JSON.stringify(body) }));
    expect(res.status).toBe(201);
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "agent1" } }));
    expect(prismaMock.handover.create.mock.calls[0][0].data.advisorSignature).toBe(sig);
  });

  it("manual advisor signature wins over saved one", async () => {
    authSession.current = session("agent1", "AGENT");
    const sig = "data:image/png;base64," + "B".repeat(100);
    prismaMock.handover.create.mockResolvedValue({ id: "h3", ...body });
    const res = await POST(new NextRequest("http://x/api/handovers", { method: "POST", body: JSON.stringify({ ...body, advisorSignature: sig }) }));
    expect(res.status).toBe(201);
    expect(prismaMock.handover.create.mock.calls[0][0].data.advisorSignature).toBe(sig);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("my-signature only touches the signed-in user", async () => {
    authSession.current = session("agent1", "AGENT");
    const sig = "data:image/png;base64," + "C".repeat(100);
    prismaMock.user.findUnique.mockResolvedValue({ name: "مشاور تست", signature: sig });
    const getRes = await GET_MY_SIG();
    expect((await getRes.json()).signature).toBe(sig);
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "agent1" } }));
    prismaMock.user.update.mockResolvedValue({ name: "مشاور تست", signature: sig });
    const putRes = await PUT_MY_SIG(new NextRequest("http://x/api/handovers/my-signature", { method: "PUT", body: JSON.stringify({ signature: sig }) }));
    expect(putRes.status).toBe(200);
    expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "agent1" }, data: { signature: sig } }));
    const badRes = await PUT_MY_SIG(new NextRequest("http://x/api/handovers/my-signature", { method: "PUT", body: JSON.stringify({ signature: "not-an-image" }) }));
    expect(badRes.status).toBe(400);
    prismaMock.user.update.mockResolvedValue({ id: "agent1" });
    const delRes = await DELETE_MY_SIG();
    expect(delRes.status).toBe(200);
    expect(prismaMock.user.update).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: "agent1" }, data: { signature: null } }));
  });
});
