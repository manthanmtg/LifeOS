import { describe, expect, it } from "vitest";

import { buildDeliveryDedupeKey } from "../delivery-key";

describe("buildDeliveryDedupeKey", () => {
  it("builds deterministic SHA-256 keys from canonical delivery identity", () => {
    const parts = {
      module_type: "recurring_expense",
      document_id: "64f0f0f0f0f0f0f0f0f0f0f0",
      event: "renewal",
      event_date: "2026-07-31",
      offset_days: 1,
      channel_id: "64f0f0f0f0f0f0f0f0f0f0f1",
    };

    expect(buildDeliveryDedupeKey(parts)).toBe(buildDeliveryDedupeKey(parts));
    expect(buildDeliveryDedupeKey(parts)).toHaveLength(64);
  });

  it("creates a different key per channel", () => {
    const base = {
      module_type: "recurring_expense",
      document_id: "64f0f0f0f0f0f0f0f0f0f0f0",
      event: "renewal",
      event_date: "2026-07-31",
      offset_days: 1,
    };

    expect(
      buildDeliveryDedupeKey({
        ...base,
        channel_id: "64f0f0f0f0f0f0f0f0f0f0f1",
      }),
    ).not.toBe(
      buildDeliveryDedupeKey({
        ...base,
        channel_id: "64f0f0f0f0f0f0f0f0f0f0f2",
      }),
    );
  });
});

describe("delivery occurrence identity", () => {
  const base = {
    module_type: "vehicle",
    document_id: "document-1",
    event: "service_odometer:10000",
    event_date: "2026-07-31",
    offset_days: 0,
    channel_id: "channel-1",
  };

  it.each([
    ["vehicle", "service_odometer:10000"],
    ["expense", "budget_threshold"],
    ["expense", "overspending"],
    ["ai_usage", "usage_limit"],
    ["ai_usage", "quota_exhausted"],
  ])("ignores dates for stable %s %s conditions", (module_type, event) => {
    const parts = { ...base, module_type, event };
    expect(buildDeliveryDedupeKey(parts)).toBe(
      buildDeliveryDedupeKey({ ...parts, event_date: "2026-08-01" }),
    );
  });

  it.each([
    ["vehicle", "service_date"],
    ["expense", "renewal"],
    ["other", "budget_threshold"],
  ])("keeps occurrence dates for %s %s", (module_type, event) => {
    const parts = { ...base, module_type, event };
    expect(buildDeliveryDedupeKey(parts)).not.toBe(
      buildDeliveryDedupeKey({ ...parts, event_date: "2026-08-01" }),
    );
  });

  it.each([
    { document_id: "document-2" },
    { event: "service_odometer:20000" },
    { offset_days: 1 },
    { channel_id: "channel-2" },
  ])("distinguishes other delivery identity fields", (change) => {
    expect(buildDeliveryDedupeKey(base)).not.toBe(
      buildDeliveryDedupeKey({ ...base, ...change }),
    );
  });
});
