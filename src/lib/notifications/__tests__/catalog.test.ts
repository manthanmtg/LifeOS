import { describe, expect, it } from "vitest";

import {
  eventEnabled,
  eventFamily,
  eventName,
  isSourceId,
  leadDays,
  providers,
  quickEvents,
  routineDays,
  sourceCatalog,
  sourceIds,
  sourceRoute,
} from "../catalog";
import type { NotificationSettings } from "../contracts";

const baseSettings: NotificationSettings = {
  enabled: true,
  timezone: "UTC",
  deliveryHour: 9,
  catchUpHours: 36,
};

describe("notifications catalog", () => {
  it("keeps sourceIds aligned with sourceCatalog keys and unique slugs", () => {
    expect(sourceIds).toEqual(Object.keys(sourceCatalog));
    const slugs = sourceIds.map((id) => sourceCatalog[id].slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("exposes supported notification providers", () => {
    expect(Object.keys(providers)).toEqual(["telegram", "slack", "discord"]);
  });

  describe("isSourceId", () => {
    it("accepts valid catalog source ids", () => {
      for (const id of sourceIds) {
        expect(isSourceId(id)).toBe(true);
      }
    });

    it("rejects unknown and inherited object property names", () => {
      expect(isSourceId("")).toBe(false);
      expect(isSourceId("unknown_source")).toBe(false);
      expect(isSourceId("toString")).toBe(false);
      expect(isSourceId("constructor")).toBe(false);
      expect(isSourceId("__proto__")).toBe(false);
      expect(isSourceId("hasOwnProperty")).toBe(false);
    });
  });

  describe("sourceRoute", () => {
    it("returns the configured route when present", () => {
      const route = { enabled: false, channel_ids: ["chan-1"] };
      const settings: NotificationSettings = {
        ...baseSettings,
        routes: { recurring_expense: route },
      };

      expect(sourceRoute(settings, "recurring_expense")).toBe(route);
    });

    it("falls back to defaultEnabled when routes or source entry is missing", () => {
      expect(sourceRoute(baseSettings, "recurring_expense")).toEqual({
        enabled: true,
      });
      expect(sourceRoute(baseSettings, "maintenance_task")).toEqual({
        enabled: false,
      });
      expect(sourceRoute({ ...baseSettings, routes: {} }, "person")).toEqual({
        enabled: true,
      });
    });
  });

  describe("eventName", () => {
    it("strips trailing colon or underscore wildcard suffixes", () => {
      expect(eventName("vaccination:*")).toBe("vaccination");
      expect(eventName("warranty_expiry:*")).toBe("warranty_expiry");
      expect(eventName("due_*")).toBe("due");
    });

    it("leaves non-wildcard event names unchanged", () => {
      expect(eventName("renewal")).toBe("renewal");
      expect(eventName("claim_follow_up")).toBe("claim_follow_up");
      expect(eventName("service_odometer")).toBe("service_odometer");
      expect(eventName("due_now")).toBe("due_now");
    });
  });

  describe("eventFamily", () => {
    it("matches exact event names for a source", () => {
      expect(eventFamily("recurring_expense", "renewal")).toBe("renewal");
      expect(eventFamily("person", "birthday")).toBe("birthday");
      expect(eventFamily("person", "contact_reminder")).toBe(
        "contact_reminder",
      );
      expect(eventFamily("insurance_policy", "claim_follow_up")).toBe(
        "claim_follow_up",
      );
    });

    it("matches wildcard event patterns when a non-empty suffix is provided", () => {
      expect(eventFamily("health_profile", "vaccination:flu")).toBe(
        "vaccination",
      );
      expect(eventFamily("health_profile", "refill:rx-1")).toBe("refill");
      expect(eventFamily("reminder", "due_15m")).toBe("due");
      expect(eventFamily("vehicle", "document_expiry:license")).toBe(
        "document_expiry",
      );
      expect(eventFamily("emi_loan", "installment_due:12")).toBe(
        "installment_due",
      );
    });

    it("rejects bare wildcard prefixes without a suffix character", () => {
      expect(eventFamily("health_profile", "vaccination:")).toBeUndefined();
      expect(eventFamily("reminder", "due_")).toBeUndefined();
      expect(eventFamily("warranty_item", "warranty_expiry:")).toBeUndefined();
    });

    it("returns undefined for unknown events or events from another source", () => {
      expect(eventFamily("person", "renewal")).toBeUndefined();
      expect(eventFamily("todo", "nonexistent")).toBeUndefined();
      expect(eventFamily("book", "")).toBeUndefined();
    });
  });

  describe("eventEnabled", () => {
    it("prefers explicit per-event route configuration", () => {
      const route = {
        enabled: true,
        events: {
          vaccination: { enabled: false },
          refill: { enabled: true },
          birthday: { enabled: false },
        },
      };

      expect(eventEnabled("health_profile", route, "vaccination")).toBe(false);
      expect(eventEnabled("health_profile", route, "refill")).toBe(true);
      expect(eventEnabled("person", route, "birthday")).toBe(false);
    });

    it("defaults health_profile non-vaccination events to disabled", () => {
      const route = { enabled: true };

      expect(eventEnabled("health_profile", route, "vaccination")).toBe(true);
      expect(eventEnabled("health_profile", route, "refill")).toBe(false);
      expect(eventEnabled("health_profile", route, "appointment")).toBe(false);
    });

    it("defaults events on other sources to enabled", () => {
      const route = { enabled: true };

      expect(eventEnabled("person", route, "birthday")).toBe(true);
      expect(eventEnabled("todo", route, "task_overdue")).toBe(true);
      expect(eventEnabled("expense", route, "overspending")).toBe(true);
    });
  });

  describe("schedule metadata invariants", () => {
    it("references only valid source ids and non-negative integer lead days", () => {
      for (const [id, days] of Object.entries(leadDays)) {
        expect(isSourceId(id)).toBe(true);
        expect(days.length).toBeGreaterThan(0);
        for (const day of days) {
          expect(Number.isInteger(day)).toBe(true);
          expect(day).toBeGreaterThanOrEqual(0);
        }
      }
    });

    it("references only valid source ids and weekday numbers in routineDays", () => {
      for (const [id, days] of Object.entries(routineDays)) {
        expect(isSourceId(id)).toBe(true);
        expect(days.length).toBeGreaterThan(0);
        for (const day of days) {
          expect(Number.isInteger(day)).toBe(true);
          expect(day).toBeGreaterThanOrEqual(0);
          expect(day).toBeLessThanOrEqual(6);
        }
      }
    });

    it("references only declared event families in quickEvents", () => {
      for (const [id, families] of Object.entries(quickEvents)) {
        expect(isSourceId(id)).toBe(true);
        const sourceId = id as keyof typeof sourceCatalog;
        const declared = new Set(sourceCatalog[sourceId].events.map(eventName));
        for (const family of families) {
          expect(declared.has(family)).toBe(true);
        }
      }
    });
  });
});
