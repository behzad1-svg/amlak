// SEC-04: حداقل طول JWT_SECRET — رمز کوتاه با حملهٔ آفلاین روی HS256 قابل جعل است.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getJwtSecret, JWT_SECRET_MIN_LENGTH } from "./jwt";

describe("getJwtSecret — minimum length (SEC-04)", () => {
  const ORIGINAL = process.env.JWT_SECRET;

  beforeEach(() => {
    delete process.env.JWT_SECRET;
  });

  afterEach(() => {
    if (ORIGINAL === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = ORIGINAL;
  });

  it("minimum length is 32 characters", () => {
    expect(JWT_SECRET_MIN_LENGTH).toBe(32);
  });

  it("throws when JWT_SECRET is not set", () => {
    expect(() => getJwtSecret()).toThrow("JWT_SECRET is not set");
  });

  it("throws when the secret is shorter than 32 characters", () => {
    process.env.JWT_SECRET = "saj123";
    expect(() => getJwtSecret()).toThrow("at least 32");
    process.env.JWT_SECRET = "x".repeat(31);
    expect(() => getJwtSecret()).toThrow("at least 32");
  });

  it("accepts a secret of exactly 32 characters", () => {
    process.env.JWT_SECRET = "x".repeat(32);
    const secret = getJwtSecret();
    expect(secret).toBeInstanceOf(Uint8Array);
    expect(secret.length).toBe(32);
  });

  it("accepts a longer secret", () => {
    process.env.JWT_SECRET = "y".repeat(64);
    expect(getJwtSecret().length).toBe(64);
  });
});
