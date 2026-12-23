// @vitest-environment node
import { randomBytes, randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { it, vi, expect } from "vitest";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";
import {
  POST as create,
  GET as getChannels,
} from "@/app/api/notifications/channels/route";
import { PUT as edit } from "@/app/api/notifications/channels/[id]/route";
import { GET as preview } from "@/app/api/notifications/preview/route";
import { PUT as configure } from "@/app/api/notifications/settings/route";
import { GET as overview } from "@/app/api/notifications/overview/route";
import { runNotificationDispatch } from "../dispatcher";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("../api-auth", () => ({ requireNotificationAdmin: async () => true }));

// Only use a dedicated local test server. Never read MONGODB_URI.
const port = process.env.LIFEOS_TEST_MONGO_PORT;
// Fixed dispatch dates must stay in the future so Mongo's real TTL monitor
// cannot remove ledger entries mid-test. July 30, 2054 is a Thursday.
const request = (body: unknown) =>
  new Request("http://localhost/api/notifications", {
    method: "POST",
    body: JSON.stringify(body),
  });
it.skipIf(!port)(
  "routes through encrypted channels and the Mongo delivery ledger",
  async () => {
    if (!port || !/^\d{1,5}$/.test(port))
      throw new Error("Expected a local test port");
    const client = new MongoClient(`mongodb://127.0.0.1:${port}`, {
      serverSelectionTimeoutMS: 3000,
    });
    const db = client.db("notification_test_" + randomUUID());
    const provider = vi.fn().mockImplementation(async () => new Response("ok"));
    vi.stubGlobal("fetch", provider);
    vi.stubEnv(
      "NOTIFICATION_ENCRYPTION_KEY",
      randomBytes(32).toString("base64"),
    );
    vi.mocked(getDb).mockResolvedValue(db);
    try {
      const now = new Date();
      await db.collection<SystemConfig>("system").insertOne({
        _id: "global",
        site_title: "Test",
        active_theme: "one-dark",
        bio: "",
        moduleRegistry: {},
      });
      const tasks = db.collection("content");
      const task = await tasks.insertOne({
        module_type: "maintenance_task",
        payload: { name: "Filter", next_due: now.toISOString().slice(0, 10) },
      });
      const url = "https://hooks.slack.com/services/T/B/secret";
      const channel = await (
        await create(
          request({ adapter_type: "slack", webhook_url: url, name: "Private" }),
        )
      ).json();
      expect(channel.data.enabled).toBe(false);
      expect(JSON.stringify(channel)).not.toContain(url);
      expect(
        JSON.stringify(
          await db.collection("notification_channels").findOne({}),
        ),
      ).not.toContain(url);
      const id = channel.data.id;
      expect(
        (
          await edit(request({ enabled: true }), {
            params: Promise.resolve({ id }),
          })
        ).status,
      ).toBe(200);
      const route = async (enabled: boolean) =>
        configure(
          request({
            routes: { maintenance_task: { enabled, channel_ids: [id] } },
          }),
        );
      await route(true);
      await configure(request({ deliveryHour: 0, timezone: "UTC" }));
      const destinations = await getChannels(
        new Request(
          "http://localhost/api/notifications/channels?source=maintenance_task",
        ),
      );
      expect((await destinations.json()).data).toEqual({
        global_enabled: false,
        module_enabled: true,
        channels: [
          { name: "Private", id, adapter_type: "slack", enabled: true },
        ],
      });
      const ledger = db.collection("notification_deliveries");
      expect((await (await preview()).json()).data.items[0].status).toBe(
        "ready",
      );
      await runNotificationDispatch({ now });
      expect(await ledger.countDocuments()).toBe(0);
      expect(provider).toHaveBeenCalledTimes(1);
      await configure(request({ enabled: true }));
      provider.mockResolvedValueOnce(
        new Response("busy", { status: 429, headers: { "retry-after": "60" } }),
      );
      expect((await runNotificationDispatch({ now })).deliveries_failed).toBe(
        1,
      );
      await route(false);
      const retry = new Date(now.getTime() + 360000);
      await runNotificationDispatch({ now: retry });
      expect(provider).toHaveBeenCalledTimes(2);
      await route(true);
      await tasks.updateOne(
        { _id: task.insertedId },
        { $set: { "payload.name": "Revised" } },
      );
      await Promise.all([
        runNotificationDispatch({ now: retry }),
        runNotificationDispatch({ now: retry }),
      ]);
      expect(provider).toHaveBeenCalledTimes(3);
      expect(provider.mock.calls[2][1].body).toContain("Revised");
      expect(await ledger.countDocuments()).toBe(1);
      expect((await (await preview()).json()).data.items[0].status).toBe(
        "sent",
      );
      const result = await (await overview()).json();
      expect(result.data.delivery_counts.sent).toBe(1);
      expect(result.data.recent_deliveries[0].message.title).toBe("Revised");
      expect(JSON.stringify(result)).not.toContain(url);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      try {
        await db.dropDatabase();
      } finally {
        await client.close();
      }
    }
  },
  20000,
);

it.skipIf(!port)(
  "isolates timed alerts from the daily queue, drains bursts and keeps inbox actions atomic",
  async () => {
    if (!port || !/^\d{1,5}$/.test(port))
      throw Error("Local test server required");
    const client = new MongoClient("mongodb://127.0.0.1:" + port, {
      serverSelectionTimeoutMS: 3000,
    });
    const db = client.db("notification_test_" + randomUUID());
    vi.mocked(getDb).mockResolvedValue(db);
    vi.stubEnv(
      "NOTIFICATION_ENCRYPTION_KEY",
      randomBytes(32).toString("base64"),
    );
    const provider = vi.fn().mockImplementation(async () => new Response("ok"));
    vi.stubGlobal("fetch", provider);
    try {
      const { actOnNotice, inboxPage } = await import("../inbox");
      const { tick } = await import("../worker");
      const initial = new Date("2054-12-22T08:50:00Z");
      await db.collection<SystemConfig>("system").insertOne({
        _id: "global",
        site_title: "T",
        active_theme: "one-dark",
        bio: "",
        moduleRegistry: {},
        notificationSettings: {
          timezone: "UTC",
          deliveryHour: 9,
          deliveryMinute: 0,
          enabled: true,
          inbox: true,
          appOrigin: "https://life.example",
          catchUpHours: 36,
          routes: { maintenance_task: { enabled: true, digest: true } },
        },
      });
      await create(
        request({
          adapter_type: "slack",
          name: "Test",
          enabled: true,
          webhook_url: "https://hooks.slack.com/services/T/B/secret",
        }),
      );
      provider.mockClear();
      const content = db.collection("content");
      const reminder = await content.insertOne({
        module_type: "reminder",
        updated_at: "2054-12-22T07:00:00Z",
        payload: {
          notify: true,
          title: "Morning",
          notes: "not shared",
          due_at: "2054-12-22T09:00:00.000Z",
          alert_offsets_minutes: [10, 0],
          repeat_alert_minutes: 5,
        },
      });
      await content.insertMany(
        Array.from({ length: 24 }, (_, i) => ({
          module_type: "maintenance_task",
          payload: { name: "Filter " + i, next_due: "2054-12-22" },
        })),
      );
      const dispatch = (minutes: number) =>
        runNotificationDispatch({
          now: new Date(+initial + minutes * 60000),
          batchSize: 100,
        });
      expect((await dispatch(-1)).deliveries_sent).toBe(0);
      const first = await dispatch(0);
      expect(first).toMatchObject({ deliveries_sent: 1, inbox_created: 1 });
      expect(provider.mock.calls[0][1].body).toContain(
        "https://life.example/admin/reminders?reminder=" + reminder.insertedId,
      );
      expect(provider.mock.calls[0][1].body).not.toContain("not shared");
      expect((await dispatch(0)).deliveries_sent).toBe(0);
      const burst = await dispatch(10);
      expect(burst).toMatchObject({ deliveries_sent: 25, inbox_created: 25 });
      expect(provider).toHaveBeenCalledTimes(5);
      expect(provider.mock.calls[2][1].body).toContain("10 reminders");
      expect((await dispatch(37)).deliveries_sent).toBe(1);
      const now = new Date(+initial + 37 * 60000);
      const firstPage = await inboxPage(db, now, "unread");
      expect(firstPage.unread).toBe(27);
      expect(firstPage.items.length).toBe(20);
      expect(
        (await inboxPage(db, now, "unread", firstPage.next)).items,
      ).toHaveLength(7);
      const id = firstPage.items[0].id;
      expect(firstPage.items[0].resolved).toBe(false);
      await content.updateOne(
        { _id: reminder.insertedId },
        { $set: { "payload.completed_at": now.toISOString() } },
      );
      expect((await inboxPage(db, now, "unread")).items[0].resolved).toBe(true);
      expect(await actOnNotice(db, now, "snooze", id, "UTC")).toBe(false);
      await content.updateOne(
        { _id: reminder.insertedId },
        { $unset: { "payload.completed_at": "" } },
      );
      expect(await actOnNotice(db, now, "snooze", id, "UTC")).toBe(true);
      expect(await actOnNotice(db, now, "complete", id, "UTC")).toBe(false);
      expect((await dispatch(45)).deliveries_sent).toBe(0);
      expect((await dispatch(47)).deliveries_sent).toBe(1);
      const next = new Date(+initial + 47 * 60000);
      const page = await inboxPage(db, next, "unread");
      expect(
        await actOnNotice(db, next, "complete", page.items[0].id, "UTC"),
      ).toBe(true);
      expect((await dispatch(52)).deliveries_sent).toBe(0);
      await actOnNotice(db, next, "read_all", "", "UTC");
      expect((await inboxPage(db, next, "count")).unread).toBe(0);
      await configure(
        request({ routes: { maintenance_task: { enabled: false } } }),
      );
      const winners = await Promise.all([tick("reminders"), tick("reminders")]);
      expect(winners.filter(Boolean)).toHaveLength(1);
      expect(await tick("modules")).toBeDefined();
      expect(
        (await (await overview()).json()).data.last_worker_at,
      ).toBeTruthy();
      await configure(request({ enabled: false }));
      expect(
        await tick("reminders", new Date(Date.now() + 60000)),
      ).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      try {
        await db.dropDatabase();
      } finally {
        await client.close();
      }
    }
  },
  20000,
);

it.skipIf(!port)(
  "delivers each registered module to all three adapters exactly once per destination",
  async () => {
    if (!port || !/^\d{1,5}$/.test(port))
      throw Error("Local test server required");
    const client = new MongoClient("mongodb://127.0.0.1:" + port, {
      serverSelectionTimeoutMS: 3000,
    });
    const db = client.db("notification_test_" + randomUUID());
    vi.mocked(getDb).mockResolvedValue(db);
    vi.stubEnv(
      "NOTIFICATION_ENCRYPTION_KEY",
      randomBytes(32).toString("base64"),
    );
    const provider = vi
      .fn()
      .mockImplementation(async () =>
        Response.json({ ok: true, result: { message_id: 42 } }),
      );
    vi.stubGlobal("fetch", provider);
    try {
      const { sourceIds } = await import("../catalog");
      const { encryptCredential } = await import("../crypto");
      const day = "2054-07-30";
      const iso = day + "T00:00:00.000Z";
      const now = new Date(day + "T10:00:00.000Z");
      const routes = Object.fromEntries(
        sourceIds.map((id) => [
          id,
          {
            enabled: true,
            weekdays: [4],
            offsets_days: id === "emi_loan" ? [2] : [0],
          },
        ]),
      );
      await db.collection<SystemConfig>("system").insertOne({
        _id: "global",
        moduleRegistry: {},
        site_title: "Test",
        active_theme: "one-dark",
        bio: "",
        expenseSettings: {
          monthlyBudget: 100,
          defaultCurrency: "INR",
          timezone: "UTC",
        },
        bookshelfSettings: { yearlyGoal: 8 },
        notificationSettings: {
          enabled: true,
          deliveryHour: 9,
          timezone: "UTC",
          catchUpHours: 36,
          routes,
        },
      });
      const payloads = {
        person: {
          name: "Test",
          birthday: "1990-07-30",
          relationship: "friend",
          notifications: {
            enabled: true,
            rules: [{ event: "birthday", offsets_days: [1, 0] }],
          },
        },
        recurring_expense: {
          name: "Movie",
          cost: 10,
          currency: "INR",
          billing_cycle: "monthly",
          next_renewal_date: "2054-07-31T00:00:00.000Z",
          category: "Streaming",
          is_active: true,
          enable_reminders: true,
        },
        health_profile: {
          name: "Test",
          type: "pet",
          vaccinations: [
            {
              id: "a",
              name: "Shot",
              date_administered: "2053-12-23T00:00:00.000Z",
              next_due: "2054-07-31T00:00:00.000Z",
              reminder_enabled: true,
            },
          ],
        },
        insurance_policy: { notify: true, firstDue: day, premium: 100 },
        warranty_item: {
          warranty_key: randomUUID(),
          name: "Mixer",
          ownership_status: "owned",
          coverages: [
            {
              id: "a",
              label: "Cover",
              start_date: "2053-12-29",
              end_date: "2054-08-06",
              reminder_enabled: true,
            },
          ],
        },
        reminder: {
          title: "Call",
          due_at: now.toISOString(),
          notify: true,
          completed_at: null,
        },
        wishlist_item: { title: "Book", status: "wanted", reminder_date: day },
        maintenance_task: {
          name: "Filter",
          next_due: day,
          reminder_enabled: true,
        },
        vehicle: { name: "Car", insurance_expiry: iso },
        emi_loan: {
          title: "Laptop",
          annual_interest_rate: 0,
          principal: 2000,
          monthly_emi: 1000,
          tenure_months: 2,
          start_date: "2054-07-29T00:00:00.000Z",
          due_day_of_month: 1,
        },
        lending_loan: {
          borrower_name: "Lee",
          borrower_id: "a".repeat(24),
          lent_on: "2054-05-01",
          principal: 10000,
          repayments: [],
          due_on: day,
        },
        todo: { title: "Pay bill", due_date: iso },
        compass_task: { title: "Check release", status: "review" },
        expense: { currency: "INR", amount: 85, date: iso },
        habit: { name: "Walk" },
        shopping_list: { title: "Food", items: [{ id: "1", name: "Bread" }] },
        reading_item: { title: "Paper", url: "https://example.test" },
      };
      await db.collection("content").insertMany(
        Object.entries(payloads).map(([module_type, payload]) => ({
          module_type,
          payload,
          updated_at: iso,
        })),
      );
      await db
        .collection("ai_providers")
        .insertOne({ name: "Test", is_active: true, last_sync_failed_at: iso });
      await db.collection("notification_channels").insertMany(
        Object.entries({
          slack: "https://hooks.slack.com/services/A/B/test",
          discord: "https://discord.com/api/webhooks/123/test",
          telegram: "dummy",
        }).map(([adapter_type, token]) => ({
          name: adapter_type,
          adapter_type,
          enabled: true,
          credentials: encryptCredential(token),
          config: adapter_type === "telegram" ? { chat_id: "123" } : {},
        })),
      );
      const run = () => runNotificationDispatch({ now, batchSize: 100 });
      const result = await run();
      expect(result.sources_failed).toEqual([]);
      const ledger = await db
        .collection("notification_deliveries")
        .find({ status: "sent" })
        .toArray();
      for (const type of ["telegram", "slack", "discord"]) {
        const delivered = ledger.filter(
          (d) => d.channel_snapshot.adapter_type === type,
        );
        expect(delivered.map((d) => d.source.module_type).sort()).toEqual(
          [...sourceIds].sort(),
        );
      }
      expect(result.deliveries_sent).toBe(sourceIds.length * 3);
      expect((await run()).deliveries_sent).toBe(0);
      expect(provider).toHaveBeenCalledTimes(sourceIds.length * 3);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      try {
        await db.dropDatabase();
      } finally {
        await client.close();
      }
    }
  },
  20000,
);

it.skipIf(!port).each([
  ["daily", 1440],
  ["weekly", 7 * 1440],
] as const)(
  "runs a %s reminder through advance, due, follow-up, snooze, atomic completion and the next occurrence",
  async (repeat, period) => {
    if (!port || !/^\d{1,5}$/.test(port))
      throw Error("Local test server required");
    const client = new MongoClient("mongodb://127.0.0.1:" + port, {
      serverSelectionTimeoutMS: 3000,
    });
    const db = client.db("notification_test_" + randomUUID());
    vi.mocked(getDb).mockResolvedValue(db);
    vi.stubEnv(
      "NOTIFICATION_ENCRYPTION_KEY",
      randomBytes(32).toString("base64"),
    );
    const provider = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", provider);
    try {
      const { encryptCredential } = await import("../crypto");
      const { tick } = await import("../worker");
      const { actOnNotice, inboxPage } = await import("../inbox");
      const system = db.collection<SystemConfig>("system");
      await system.insertOne({
        _id: "global",
        site_title: "Test",
        bio: "",
        active_theme: "one-dark",
        moduleRegistry: {},
        notificationSettings: {
          enabled: true,
          inbox: true,
          timezone: "Asia/Kolkata",
          deliveryHour: 12,
          catchUpHours: 1,
        },
      });
      const { insertedIds } = await db
        .collection("notification_channels")
        .insertMany(
          ["personal", "work"].map((name) => ({
            name,
            enabled: true,
            adapter_type: "slack",
            config: {},
            credentials: encryptCredential(
              "https://hooks.slack.com/services/T/B/" + name,
            ),
          })),
        );
      // 00:05 in Kolkata. The first two notices fall on the previous local date.
      const due = Date.parse("2040-01-01T18:35:00.000Z");
      const at = (minutes: number) => new Date(due + minutes * 60000);
      const payload = {
        title: "Take a break",
        notes: "private",
        due_at: at(0).toISOString(),
        repeat,
        notify: true,
        alert_offsets_minutes: [30, 10, 0],
        repeat_alert_minutes: 7,
        channel_ids: [String(insertedIds[0])],
      };
      const content = db.collection("content");
      const { insertedId: _id } = await content.insertOne({
        module_type: "reminder",
        payload,
        updated_at: at(-31).toISOString(),
      });
      const run = async (minutes: number, count: number) => {
        const summary = await tick("reminders", at(minutes));
        expect(summary, "minute " + minutes).toMatchObject({
          sources_failed: [],
          deliveries_sent: count,
          inbox_created: count,
        });
      };
      await run(-30.25, 0);
      expect((await tick("modules", at(-30)))?.deliveries_sent).toBe(0);
      await run(-30, 1);
      expect(await tick("reminders", at(-30))).toBeUndefined();
      await run(-29.75, 0);
      await run(-10, 1);
      await run(0, 1);
      await run(6.75, 0);
      await run(7, 1);
      const notice = (await inboxPage(db, at(7), "unread")).items[0];
      expect(
        await actOnNotice(db, at(7), "snooze", notice.id, "Asia/Kolkata"),
      ).toBe(true);
      await run(14, 0);
      await run(17, 1);
      await run(24, 1);
      // Recover after an outage longer than catch-up. Send only the latest slot.
      await run(120, 1);
      await run(121, 0);
      const page = await inboxPage(db, at(121), "unread");
      expect(page.unread).toBe(3);
      const finish = () =>
        actOnNotice(db, at(121), "complete", page.items[0].id, "Asia/Kolkata");
      expect((await Promise.all([finish(), finish()])).sort()).toEqual([
        false,
        true,
      ]);
      expect(
        await actOnNotice(
          db,
          at(121),
          "snooze",
          page.items[1].id,
          "Asia/Kolkata",
        ),
      ).toBe(false);
      expect((await inboxPage(db, at(121), "count")).unread).toBe(0);
      expect((await content.findOne({ _id }))?.payload).toMatchObject({
        ...payload,
        due_at: at(period).toISOString(),
        completed_at: null,
        original_due_at: null,
      });
      await run(122, 0);
      await run(period - 30, 1);
      await run(period - 10, 1);
      await run(period, 1);
      await run(period + 7, 1);
      await content.updateOne({ _id }, { $set: { "payload.notify": false } });
      await run(period + 14, 0);
      await content.updateOne({ _id }, { $set: { "payload.notify": true } });
      provider.mockResolvedValueOnce(
        new Response("busy", { status: 429, headers: { "retry-after": "60" } }),
      );
      expect(await tick("reminders", at(period + 15))).toMatchObject({
        deliveries_failed: 1,
        inbox_created: 1,
      });
      await content.deleteOne({ _id });
      await run(period + 21, 0);
      const sent = await db
        .collection("notification_deliveries")
        .find({ status: "sent" })
        .toArray();
      expect(sent).toHaveLength(11);
      expect(sent.every((row) => row.channel_id.equals(insertedIds[0]))).toBe(
        true,
      );
      expect(provider).toHaveBeenCalledTimes(12);
      expect(JSON.stringify(provider.mock.calls)).not.toContain("private");
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      try {
        await db.dropDatabase();
      } finally {
        await client.close();
      }
    }
  },
  20000,
);
