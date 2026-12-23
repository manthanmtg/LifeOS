// @vitest-environment node
import { randomBytes, randomUUID } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { MongoClient } from "mongodb";
import { NextRequest } from "next/server";
import { it, expect, vi } from "vitest";
import { GET, POST, PUT } from "@/app/api/backups/route";
import { POST as restore } from "@/app/api/import/route";
import { getDb } from "@/lib/mongodb";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import { encryptCredential } from "@/lib/notifications/crypto";
import { runBackup } from "../service";
import { defaults } from "../schedule";

const queued = vi.hoisted(() => [] as Array<() => Promise<void>>);
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (fn: () => Promise<void>) => queued.push(fn),
}));
vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/notifications/api-auth", () => ({
  requireNotificationAdmin: vi.fn(),
}));
const request = (method: string, body: unknown) =>
  new Request("http://localhost/api/backups", {
    method,
    body: JSON.stringify(body),
  });
it("requires admin authentication on every endpoint", async () => {
  vi.mocked(requireNotificationAdmin).mockResolvedValue(false);
  for (const result of [
    await GET(),
    await PUT(request("PUT", {})),
    await POST(request("POST", {})),
  ])
    expect(result.status).toBe(401);
  expect(getDb).not.toHaveBeenCalled();
});

const port = process.env.LIFEOS_TEST_MONGO_PORT;
it.skipIf(!port)(
  "claims one overdue backup, sends a sanitized gzip, restores attachments and handles failures",
  async () => {
    if (!port || !/^\d{1,5}$/.test(port))
      throw new Error("Expected local test port");
    const client = new MongoClient("mongodb://127.0.0.1:" + port);
    const db = client.db("backup_test_" + randomUUID());
    vi.mocked(getDb).mockResolvedValue(db);
    vi.mocked(requireNotificationAdmin).mockResolvedValue(true);
    const provider = vi
      .fn()
      .mockImplementation(async () =>
        Response.json({ ok: true, result: { message_id: 10 } }),
      );
    vi.stubGlobal("fetch", provider);
    try {
      const key = randomBytes(32).toString("base64");
      const system = {
        _id: "global",
        notificationSettings: { enabled: true, timezone: "UTC" },
        notificationEncryptionKey: key,
        bingeSettings: { tmdb_api_key: "hidden", other: true },
        cropHistoryShare: { nonce: "hidden" },
      };
      await db.collection<typeof system>("system").insertOne(system);
      const id = randomUUID();
      const note = {
        module_type: "note",
        noteShare: { tokenHash: "hidden" },
        payload: {
          name: "Personal",
          body: "Kept",
          files: [{ name: "item.txt", id, size: 3 }],
        },
        blobs: { [id]: "YWJj" },
      };
      await db.collection("content").insertOne(note);
      const oldIdea = {
        module_type: "idea",
        payload: { title: "An idea", description: "a".repeat(1100) },
      };
      await db.collection("content").insertOne({ ...oldIdea });
      const channel = {
        name: "Telegram",
        enabled: true,
        adapter_type: "telegram",
        config: {
          chat_id: "12345",
          bot_username: "test",
          destination_label: "Chat 45",
        },
        credentials: encryptCredential("123:private", system),
        last_test_status: "success",
      };
      await db
        .collection("notification_channels")
        .insertMany([
          channel,
          { ...channel, adapter_type: "slack" },
          { ...channel, enabled: false },
        ]);
      const initial = (await (await GET()).json()).data;
      expect(initial.channels).toHaveLength(1);
      expect(JSON.stringify(initial)).not.toContain("credentials");
      const schedule = {
        ...defaults,
        enabled: true,
        destination: initial.channels[0].id,
      };
      const save = () => PUT(request("PUT", { schedule, revision: "" }));
      const saved = (await (await save()).json()).data;
      expect(saved.schedule).toEqual(schedule);
      expect((await save()).status).toBe(409);
      const manual = () =>
        POST(request("POST", { action: "manual", revision: saved.revision }));
      const due = () =>
        db
          .collection("backup_schedules")
          .updateOne({}, { $set: { nextAt: new Date(0) } });
      expect(await runBackup(db)).toBeUndefined();
      await due();
      const attempts = await Promise.all([runBackup(db), runBackup(db)]);
      expect(attempts.filter(Boolean)).toHaveLength(1);
      expect(attempts.find(Boolean)).toMatchObject({
        status: "sent",
        trigger: "scheduled",
      });
      expect(provider).toHaveBeenCalledTimes(1);
      const [url, options] = provider.mock.calls[0];
      expect(url).toMatch(/sendDocument$/);
      const form = options.body as FormData;
      expect(form.get("chat_id")).toBe("12345");
      expect(form.get("disable_notification")).toBe("true");
      const file = form.get("document") as File;
      expect(file.name).toMatch(/\.json\.gz$/);
      const archive = await file.arrayBuffer();
      const json = gunzipSync(Buffer.from(archive)).toString();
      expect(json).not.toContain("hidden");
      expect(json).not.toContain(key);
      expect(json).not.toContain("123:private");
      expect(JSON.parse(json).data.content[0]).toMatchObject({
        payload: note.payload,
        blobs: note.blobs,
      });
      const result = await restore(
        new NextRequest("http://localhost/api/import", {
          method: "POST",
          body: archive,
          headers: { "Content-Type": "application/gzip" },
        }),
      );
      expect(result.status).toBe(200);
      expect(
        await db.collection("content").findOne({ module_type: "idea" }),
      ).toMatchObject(oldIdea);
      expect(
        await db.collection("content").findOne({ module_type: "note" }),
      ).toMatchObject({
        payload: note.payload,
        blobs: note.blobs,
      });
      expect(await db.collection("system").findOne({})).toMatchObject({
        notificationEncryptionKey: key,
        bingeSettings: system.bingeSettings,
      });
      const next = (await (await GET()).json()).data.nextAt;
      // The browser must receive the response before any archive or upload work.
      const accepted = await manual();
      expect(accepted.status).toBe(202);
      expect((await accepted.json()).data).toMatchObject({
        busy: true,
        nextAt: next,
      });
      expect(provider).toHaveBeenCalledTimes(1);
      expect((await manual()).status).toBe(409);
      expect(queued).toHaveLength(1);
      await queued.shift()!();
      expect((await (await GET()).json()).data).toMatchObject({
        busy: false,
        nextAt: next,
        history: [
          { status: "sent", trigger: "manual" },
          { status: "sent", trigger: "scheduled" },
        ],
      });
      await due();
      provider.mockResolvedValueOnce(
        Response.json({
          ok: false,
          error_code: 429,
          parameters: { retry_after: 200 },
        }),
      );
      const time = Date.now();
      expect(await runBackup(db)).toMatchObject({ status: "retrying" });
      expect(
        (await db.collection("backup_schedules").findOne({}))?.nextAt.getTime(),
      ).toBeGreaterThanOrEqual(time + 200000);
      await due();
      provider.mockRejectedValueOnce(new Error("hidden"));
      expect(await runBackup(db)).toMatchObject({ status: "uncertain" });
      await db
        .collection("notification_channels")
        .updateMany({}, { $set: { "config.chat_id": "changed" } });
      expect((await manual()).status).toBe(202);
      await queued.shift()!();
      expect((await (await GET()).json()).data.history[0].status).toBe(
        "failed",
      );
      expect(provider).toHaveBeenCalledTimes(4);
      expect(await db.collection("notification_inbox").countDocuments()).toBe(
        2,
      );
      expect(
        JSON.stringify(await db.collection("backup_runs").find().toArray()),
      ).not.toContain("hidden");
      await db.collection("content").insertOne({
        module_type: "vehicle",
        payload: { name: "hidden", year: "hidden" },
      });
      expect((await manual()).status).toBe(202);
      await queued.shift()!();
      const failed = (await (await GET()).json()).data.history[0];
      expect(failed.status).toBe("failed");
      expect(failed.message).toContain("vehicle");
      expect(failed.message).toContain("year");
      expect(failed.message).not.toContain("hidden");
      expect(provider).toHaveBeenCalledTimes(4);
      await db
        .collection("backup_schedules")
        .updateOne({}, { $set: { leaseUntil: new Date(0) } });
      expect((await (await GET()).json()).data).toMatchObject({
        busy: false,
        interrupted: true,
      });
      await db
        .collection("system")
        .updateOne({}, { $set: { "notificationSettings.enabled": false } });
      expect((await manual()).status).toBe(409);
    } finally {
      vi.unstubAllGlobals();
      await db.dropDatabase();
      await client.close();
    }
  },
);
