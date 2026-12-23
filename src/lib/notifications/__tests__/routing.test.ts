// @vitest-environment node
import { ObjectId, type Db } from "mongodb";
import { describe, it, expect, vi } from "vitest";
import type {
  NotificationCandidate,
  NotificationSourceContext,
  NotificationChannelDocument,
} from "../contracts";
import { collectPlan, destinations } from "../routing";
import { NotificationSettingsUpdateSchema } from "../schemas";
import { sourceIds } from "../catalog";
import { notificationSources } from "../sources/registry";
import { maintenanceNotificationSource } from "../sources/maintenance";
import { previewDeliveries } from "../repositories";
import { keyForChannel } from "../delivery-key";

const channels = [true, true, false].map(
  (enabled) =>
    ({
      _id: new ObjectId(),
      enabled,
      name: "Example",
    }) as NotificationChannelDocument,
);
const ids = channels.map((c) => String(c._id));
const item: NotificationCandidate = {
  source: {
    module_type: "maintenance_task",
    event: "task_due",
    document_id: "task",
    event_date: "2026-12-21",
  },
  scheduled_date: "2026-12-21",
  offset_days: 0,
  message: { title: "Service", body: "Due today", url: "/admin/maintenance" },
};
function context(): NotificationSourceContext {
  return {
    db: {} as Db,
    now: new Date("2026-12-21T09:00:00Z"),
    systemConfig: {
      _id: "global",
      site_title: "Test",
      active_theme: "test",
      bio: "",
      moduleRegistry: {},
    },
    settings: {
      enabled: false,
      timezone: "UTC",
      deliveryHour: 9,
      catchUpHours: 36,
    },
  };
}
describe("notification routing", () => {
  it("keeps the settings catalog aligned with server sources", () => {
    expect(notificationSources.map((s) => s.moduleType)).toEqual(sourceIds);
  });
  it("intersects item and module destinations and never falls back to broadcast", () => {
    expect(destinations(item, { enabled: true }, channels)).toEqual(
      channels.slice(0, 2),
    );
    expect(
      destinations(item, { enabled: true, channel_ids: [] }, channels),
    ).toEqual([]);
    expect(
      destinations(
        { ...item, channel_ids: [ids[1]] },
        { enabled: true, channel_ids: [ids[0]] },
        channels,
      ),
    ).toEqual([]);
    expect(
      destinations(
        { ...item, channel_ids: [ids[1], ids[2]] },
        { enabled: true, channel_ids: ids },
        channels,
      ),
    ).toEqual([channels[1]]);
  });
  it("rejects unknown modules and duplicate IDs", () => {
    for (const routes of [
      { "person.enabled": { enabled: true } },
      { person: { enabled: true, channel_ids: [ids[0], ids[0]] } },
      { person: { enabled: true, channel_ids: ["bad"] } },
    ])
      expect(
        NotificationSettingsUpdateSchema.safeParse({ routes }).success,
      ).toBe(false);
  });
  it("honors opt-in, module disablement and valid dates on open tasks only", async () => {
    const ctx = context();
    const records = [
      {},
      { reminder_enabled: false },
      { status: "completed" },
      { status: "skipped" },
      { next_due: "2026-12-17" },
    ].map((values) => ({
      _id: "task",
      payload: { name: "Service", next_due: "2026-12-21", ...values },
    }));
    const find = vi.fn(() => ({ toArray: async () => records }));
    ctx.db = { collection: () => ({ find }) } as unknown as Db;
    const scan = () =>
      collectPlan(ctx, [maintenanceNotificationSource], channels);
    expect((await scan()).entries).toHaveLength(0);
    ctx.settings.routes = { maintenance_task: { enabled: true } };
    ctx.systemConfig.moduleRegistry.maintenance = {
      enabled: false,
      isPublic: false,
    };
    expect((await scan()).entries).toHaveLength(0);
    expect(find).not.toHaveBeenCalled();
    ctx.systemConfig.moduleRegistry.maintenance.enabled = true;
    const plan = await scan();
    expect(plan.failed).toEqual([]);
    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0].candidate.message.url).toBe("/admin/maintenance");
  });
  it("isolates invalid module events, schedules, and links within a source", async () => {
    const ctx = context();
    ctx.settings.routes = { maintenance_task: { enabled: true } };
    const items = [
      { ...item, source: { ...item.source, event: "renewal" } },
      { ...item, scheduled_date: "2026-12-20" },
      { ...item, message: { ...item.message, url: "//other.com" } },
      item,
    ];
    const plan = await collectPlan(
      ctx,
      [
        {
          ...maintenanceNotificationSource,
          collectCandidates: async () => ({
            candidates: items,
            items_skipped: 0,
          }),
        },
      ],
      channels,
    );
    expect(plan.skipped).toBe(3);
    expect(plan.entries).toHaveLength(1);
    expect(plan.failed).toEqual([]);
  });
  it("uses existing ledger entries in the read-only preview", async () => {
    const ctx = context();
    const docs = [{ dedupe_key: keyForChannel(item, ids[0]), status: "sent" }];
    const db = {
      collection: () => ({ find: () => ({ toArray: async () => docs }) }),
    } as unknown as Db;
    const preview = await previewDeliveries(
      db,
      {
        entries: [
          { candidate: item, channels: channels.slice(0, 2) },
          { candidate: item, channels: [] },
        ],
        scanned: 1,
        failed: [],
        skipped: 0,
      },
      ctx.now,
    );
    expect(preview.items.map((r) => r.status)).toEqual([
      "sent",
      "ready",
      "unrouted",
    ]);
    expect(preview.items[0]).not.toHaveProperty("body");
  });
});

describe("timing and event contracts", () => {
  it("validates minute precision, event families, trusted base addresses and quiet ranges", () => {
    for (const body of [
      { quietHours: { start: "08:00", end: "08:00" } },
      { deliveryMinute: 60 },
      { appOrigin: "https://name:secret@example.test" },
      {
        routes: {
          person: { enabled: true, events: { refill: { enabled: true } } },
        },
      },
      { routes: { reminder: { enabled: true, digest: true } } },
      { routes: { todo: { enabled: true, deliveryTime: "09:77" } } },
    ])
      expect(NotificationSettingsUpdateSchema.safeParse(body).success).toBe(
        false,
      );
  });
  it("reserves the current offset before today's delivery time, respects urgent delivery and an event allowlist", async () => {
    const ctx = context();
    const prior = { ...item, offset_days: 1, scheduled_date: "2026-12-20" };
    const source = {
      ...maintenanceNotificationSource,
      collectCandidates: async () => ({
        candidates: [item, prior],
        items_skipped: 0,
      }),
    };
    const rule = { enabled: true, channel_ids: [ids[1]], urgent: false };
    ctx.settings.routes = {
      maintenance_task: {
        enabled: true,
        deliveryTime: "09:10",
        events: { task_due: rule },
      },
    };
    ctx.settings.inbox = true;
    const scan = async () =>
      (await collectPlan(ctx, [source], channels)).entries;
    expect(await scan()).toEqual([]);
    ctx.now = new Date("2026-12-21T09:10:00Z");
    expect(await scan()).toMatchObject([
      { candidate: item, channels: [channels[1]], inbox: true },
    ]);
    ctx.settings.quietHours = { start: "22:00", end: "10:00" };
    expect(await scan()).toHaveLength(0);
    rule.urgent = true;
    expect(await scan()).toHaveLength(1);
    rule.enabled = false;
    expect(await scan()).toHaveLength(0);
  });
  it("permits exact change alerts before the daily hour without grouping them", async () => {
    const ctx = context();
    ctx.settings.routes = { compass_task: { enabled: true, digest: true } };
    const candidate = {
      ...item,
      scheduled_at: "2026-12-21T01:23:00Z",
      source: { ...item.source, module_type: "compass_task", event: "review" },
    };
    const source = {
      ...maintenanceNotificationSource,
      moduleType: "compass_task" as const,
      collectCandidates: async () => ({
        candidates: [candidate],
        items_skipped: 0,
      }),
    };
    ctx.now = new Date("2026-12-21T01:22:59Z");
    expect((await collectPlan(ctx, [source], channels)).entries).toHaveLength(
      0,
    );
    ctx.now = new Date(candidate.scheduled_at);
    expect((await collectPlan(ctx, [source], channels)).entries).toMatchObject([
      { digest: false },
    ]);
  });
});
