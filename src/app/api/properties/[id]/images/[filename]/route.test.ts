// سرو و حذف عکس فایل ملک: فقط کسی که دسترسی کامل دارد عکس را می‌بیند؛
// حذف فقط برای مدیر و ثبت‌کننده.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, DELETE } from "./route";
import type { MockSession } from "@/lib/test-session";

const authSession = vi.hoisted(() => ({
  current: null as MockSession | null,
}));
vi.mock("@/lib/auth", () => ({
  getSessionFromCookies: async () => authSession.current,
  validateSession: async () => authSession.current,
  setAuthCookie: async () => {},
  clearAuthCookie: async () => {},
  hashPassword: async () => {
    throw new Error("hashPassword is not mocked here");
  },
  verifyPassword: async () => false,
  signToken: async () => {
    throw new Error("signToken is not mocked here");
  },
  verifyToken: async () => null,
  invalidateUserTokens: async () => {},
  COOKIE_NAME_EXPORT: "saj_token",
}));

const prismaMock = vi.hoisted(() => ({
  property: { findUnique: vi.fn(), update: vi.fn() },
  propertyAccess: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));

const fsMock = vi.hoisted(() => ({
  mkdir: vi.fn(),
  writeFile: vi.fn(),
  unlink: vi.fn(),
  readFile: vi.fn(),
}));
vi.mock("node:fs/promises", () => fsMock);

const OWNER = { id: "u-owner", name: "مدیر ساج", role: "OWNER" };
const AGENT_A = { id: "u-a", name: "مشاور ثبت‌کننده", role: "AGENT" };
const AGENT_B = { id: "u-b", name: "مشاور دیگر", role: "AGENT" };

function setSession(user: { id: string; name: string; role: string } | null) {
  authSession.current = user
    ? {
        user: { ...user, active: true, tokenVersion: 1, permissions: {} },
        payload: { userId: user.id, role: user.role, tokenVersion: 1 },
      }
    : null;
}

const FILENAME = "abc-123.jpg";
const URL = `/api/properties/p1/images/${FILENAME}`;

function propertyRow() {
  return {
    id: "p1",
    listedById: AGENT_A.id,
    visibility: "TEAM_VISIBLE",
    isOfficeFile: false,
    images: [URL],
    deletedAt: null,
  };
}

function getReq() {
  return new NextRequest(`http://localhost/api/properties/p1/images/${FILENAME}`);
}

function params(filename = FILENAME) {
  return { params: Promise.resolve({ id: "p1", filename }) };
}

describe("GET /api/properties/[id]/images/[filename]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.property.findUnique.mockResolvedValue(propertyRow());
    prismaMock.property.update.mockResolvedValue({});
    prismaMock.propertyAccess.findFirst.mockResolvedValue(null);
    fsMock.readFile.mockResolvedValue(Buffer.from("fake-jpeg-bytes"));
    fsMock.unlink.mockResolvedValue(undefined);
  });

  it("بدون نشست 401 می‌دهد", async () => {
    setSession(null);
    expect((await GET(getReq(), params())).status).toBe(401);
  });

  it("نام فایل ناامن 404 می‌دهد", async () => {
    setSession(OWNER);
    expect((await GET(getReq(), params("../secret.jpg"))).status).toBe(404);
    expect(fsMock.readFile).not.toHaveBeenCalled();
  });

  it("مشاور TEAM_VISIBLE بدون تیک عکس را نمی‌بیند (403)", async () => {
    setSession(AGENT_B);
    expect((await GET(getReq(), params())).status).toBe(403);
    expect(fsMock.readFile).not.toHaveBeenCalled();
  });

  it("مشاور دارای دسترسی صریح عکس را می‌بیند", async () => {
    setSession(AGENT_B);
    prismaMock.propertyAccess.findFirst.mockResolvedValue({ id: "acc-1" });
    const res = await GET(getReq(), params());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(await res.arrayBuffer()).toBeTruthy();
  });

  it("فایلی که در لیست فایل نیست 404 می‌دهد", async () => {
    setSession(OWNER);
    expect((await GET(getReq(), params("other-9.jpg"))).status).toBe(404);
  });

  it("فایل نیست روی دیسک 404 می‌دهد", async () => {
    setSession(OWNER);
    fsMock.readFile.mockRejectedValue(new Error("ENOENT"));
    expect((await GET(getReq(), params())).status).toBe(404);
  });
});

describe("DELETE /api/properties/[id]/images/[filename]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.property.findUnique.mockResolvedValue(propertyRow());
    prismaMock.property.update.mockResolvedValue({});
    prismaMock.propertyAccess.findFirst.mockResolvedValue(null);
    fsMock.unlink.mockResolvedValue(undefined);
  });

  it("مشاوری که ثبت‌کننده نیست 403 می‌گیرد", async () => {
    setSession(AGENT_B);
    expect((await DELETE(getReq(), params())).status).toBe(403);
    expect(fsMock.unlink).not.toHaveBeenCalled();
  });

  it("حذف موفق: فایل از دیسک پاک و لیست تازه برمی‌گردد", async () => {
    setSession(AGENT_A);
    const res = await DELETE(getReq(), params());
    expect(res.status).toBe(200);
    const data = (await res.json()) as { images: string[] };
    expect(data.images).toEqual([]);
    expect(fsMock.unlink).toHaveBeenCalledTimes(1);
    expect(prismaMock.property.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { images: [] },
    });
  });

  it("فایلی که در لیست نیست 404 می‌دهد", async () => {
    setSession(OWNER);
    expect((await DELETE(getReq(), params("other-9.jpg"))).status).toBe(404);
  });
});
