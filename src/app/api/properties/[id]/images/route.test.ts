// آپلود عکس فایل ملک: احراز هویت، دسترسی، سقف‌ها و ذخیره فشرده‌شده.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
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

// پردازش واقعی sharp اینجا تست نمی‌شود؛ ورودی همان خروجی برمی‌گردد.
vi.mock("@/lib/propertyImagesServer", () => ({
  processImageBuffer: vi.fn(async (input: Buffer) => input),
}));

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

function propertyRow(images: string[] = []) {
  return {
    id: "p1",
    listedById: AGENT_A.id,
    images,
    deletedAt: null,
  };
}

function jpegFile(name: string, size = 1000): File {
  return new File([new Uint8Array(size)], name, { type: "image/jpeg" });
}

function postReq(files: File[] | null): NextRequest {
  const form = new FormData();
  if (files) for (const f of files) form.append("images", f);
  return new NextRequest("http://localhost/api/properties/p1/images", {
    method: "POST",
    body: form,
  });
}

const params = { params: Promise.resolve({ id: "p1" }) };

describe("POST /api/properties/[id]/images", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.property.findUnique.mockResolvedValue(propertyRow());
    prismaMock.property.update.mockResolvedValue({});
    fsMock.mkdir.mockResolvedValue(undefined);
    fsMock.writeFile.mockResolvedValue(undefined);
    fsMock.unlink.mockResolvedValue(undefined);
  });

  it("بدون نشست 401 می‌دهد", async () => {
    setSession(null);
    const res = await POST(postReq([jpegFile("a.jpg")]), params);
    expect(res.status).toBe(401);
  });

  it("فایل ناموجود 404 می‌دهد", async () => {
    setSession(OWNER);
    prismaMock.property.findUnique.mockResolvedValue(null);
    const res = await POST(postReq([jpegFile("a.jpg")]), params);
    expect(res.status).toBe(404);
  });

  it("مشاوری که ثبت‌کننده نیست 403 می‌گیرد", async () => {
    setSession(AGENT_B);
    const res = await POST(postReq([jpegFile("a.jpg")]), params);
    expect(res.status).toBe(403);
    expect(fsMock.writeFile).not.toHaveBeenCalled();
  });

  it("بدون فایل 400 می‌دهد", async () => {
    setSession(AGENT_A);
    const res = await POST(postReq([]), params);
    expect(res.status).toBe(400);
  });

  it("بیش از ۱۰ عکس در مجموع 400 می‌دهد و چیزی نمی‌نویسد", async () => {
    setSession(OWNER);
    prismaMock.property.findUnique.mockResolvedValue(propertyRow(Array.from({ length: 9 }, (_, i) => `/api/properties/p1/images/${i}.jpg`)));
    const res = await POST(postReq([jpegFile("a.jpg"), jpegFile("b.jpg")]), params);
    expect(res.status).toBe(400);
    expect(fsMock.writeFile).not.toHaveBeenCalled();
  });

  it("فرمت غیرمجاز 400 می‌دهد", async () => {
    setSession(OWNER);
    const bad = new File([new Uint8Array(100)], "doc.pdf", { type: "application/pdf" });
    const res = await POST(postReq([bad]), params);
    expect(res.status).toBe(400);
  });

  it("فایل بزرگ‌تر از ۱۰ مگابایت 400 می‌دهد", async () => {
    setSession(OWNER);
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" });
    const res = await POST(postReq([big]), params);
    expect(res.status).toBe(400);
  });

  it("آپلود موفق: فایل نوشته و لیست تازه برمی‌گردد", async () => {
    setSession(AGENT_A);
    const res = await POST(postReq([jpegFile("a.jpg"), jpegFile("b.jpg")]), params);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { images: string[] };
    expect(data.images).toHaveLength(2);
    expect(data.images[0]).toMatch(/^\/api\/properties\/p1\/images\/[0-9a-f-]+\.jpg$/);
    expect(fsMock.mkdir).toHaveBeenCalled();
    expect(fsMock.writeFile).toHaveBeenCalledTimes(2);
    expect(prismaMock.property.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { images: data.images },
    });
  });
});
