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
