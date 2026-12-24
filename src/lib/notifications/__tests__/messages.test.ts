import { describe, expect, it, vi } from "vitest";
import type { NotificationDeliveryDocument } from "../contracts";
import { appOrigin, externalMessage, localLink } from "../messages";

function delivery(title: string, url?: string, moduleType = "reminder") {
  return {
    source: { module_type: moduleType },
    message_snapshot: { title, body: "Details", ...(url ? { url } : {}) },
  } as NotificationDeliveryDocument;
}

describe("notification messages", () => {
  it("normalizes a configured HTTP origin", () => {
    expect(appOrigin("https://example.com:443/")).toBe("https://example.com");
  });

  it.each([
    "not a url",
    "ftp://example.com",
    "https://user:pass@example.com",
    "https://example.com/path",
    "https://example.com/?query=1",
    "https://example.com/#fragment",
  ])("rejects invalid configured origin %s", (origin) => {
    expect(appOrigin(origin)).toBeUndefined();
  });

  it("uses an explicit admin link or the source module fallback", () => {
    expect(localLink(delivery("A", "/admin/reminders/123"))).toBe(
      "/admin/reminders/123",
    );
    expect(localLink(delivery("A", "/other"))).toBe("/admin/reminders");
    expect(localLink(delivery("A", undefined, "unknown"))).toBe("/admin");
  });

  it("preserves an external link for a single reminder", () => {
    expect(
      externalMessage([delivery("A", "https://example.org/item")]),
    ).toEqual({
      title: "A",
      body: "Details",
      url: "https://example.org/item",
    });
  });

  it("uses a configured origin for a local link and omits it without one", () => {
    vi.stubEnv("LIFEOS_APP_ORIGIN", "");
    try {
      const row = delivery("A", "/admin/reminders/123");
      expect(externalMessage([row], "https://example.com").url).toBe(
        "https://example.com/admin/reminders/123",
      );
      expect(externalMessage([row])).toEqual({ title: "A", body: "Details" });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("summarizes multiple reminders and truncates long titles", () => {
    const message = externalMessage(
      [delivery("x".repeat(151)), delivery("Second")],
      "https://example.com",
    );
    expect(message).toEqual({
      title: "LifeOS · 2 reminders",
      body: `• ${"x".repeat(150)}\n• Second`,
      url: "https://example.com/admin",
    });
  });
});
