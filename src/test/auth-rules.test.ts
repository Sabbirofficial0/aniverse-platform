import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import { registerSchema } from "@/lib/auth/validation";

describe("auth rules", () => {
  it("rejects passwords shorter than 8 characters", () => {
    expect(registerSchema.safeParse({ email: "a@b.co", username: "abc", password: "1234567" }).success).toBe(false);
  });
  it("rejects usernames outside 3-20 letters/numbers/_", () => {
    expect(registerSchema.safeParse({ email: "a@b.co", username: "ab", password: "12345678" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "a@b.co", username: "bad name", password: "12345678" }).success).toBe(false);
  });
  it("stores a salted hash that verifies only the right password", async () => {
    const h = await hashPassword("correct horse");
    expect(h).not.toContain("correct horse");
    expect(await verifyPassword("correct horse", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
  });
});
