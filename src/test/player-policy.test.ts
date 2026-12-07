import { describe, expect, it } from "vitest";
import { PLAYER_SANDBOX } from "@/lib/player-policy";

describe("External video player permissions", () => {
  const permissions = new Set(PLAYER_SANDBOX.split(/\s+/));

  it("blocks popup and pop-under windows, including escaping the sandbox", () => {
    expect(permissions.has("allow-popups")).toBe(false);
    expect(permissions.has("allow-popups-to-escape-sandbox")).toBe(false);
  });

  it("blocks ads from redirecting the parent page", () => {
    expect(permissions.has("allow-top-navigation")).toBe(false);
    expect(permissions.has("allow-top-navigation-by-user-activation")).toBe(false);
    expect(permissions.has("allow-top-navigation-to-custom-protocols")).toBe(false);
  });

  it("retains script execution, provider storage, and video presentation", () => {
    expect(permissions.has("allow-scripts")).toBe(true);
    expect(permissions.has("allow-same-origin")).toBe(true);
    expect(permissions.has("allow-presentation")).toBe(true);
  });
});