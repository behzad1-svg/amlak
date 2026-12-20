import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "./route";
import { GET as GET_ONE, DELETE } from "./[id]/route";
import { emptyHandoverItems } from "@/lib/handover";
import type { MockSession } from "@/lib/test-session";

const authSession = vi.hoisted(() => ({ current: null as MockSession | null }));
vi.mock("@/lib/auth", () => ({ getSessionFromCookies: async () => authSession.current }));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));
const prismaMock = vi.hoisted(() => ({
  handover: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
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
    expect(prismaMock.handover.findMany.mock.calls[0][0].where).toEqual({ advisorId: "agent1" });
    authSession.current = session("owner1", "OWNER");
    await GET();
    expect(prismaMock.handover.findMany.mock.calls[1][0].where).toEqual({});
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
});
