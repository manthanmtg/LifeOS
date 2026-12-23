// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { getHandlerIndex } from "../dispatch";
import { getCliAction } from "../catalog";
import { mockDb, MockCollection } from "./mongo-mock";

// Keep the March DST fixtures in the future regardless of the CI clock.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2032-03-12T09:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

it("exposes private, versioned reminder CRUD with validated input", async () => {
  const context = {
    db: mockDb({ content: new MockCollection() }) as unknown as Db,
    query: new URLSearchParams(),
    body: null,
  };
  const action = (name: string) => getHandlerIndex().get("reminders:" + name)!;
  const input = { title: "Call home", due_at: "2026-12-23T02:00:00.000Z" };
  expect(getCliAction("reminders", "create")?.inputSchema?.required).toEqual([
    "title",
    "due_at",
  ]);
  await expect(
    action("create")({ ...context, body: { input: { ...input, title: " " } } }),
  ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
  const created = await action("create")({ ...context, body: { input } });
  expect(created.data).toMatchObject({
    is_public: false,
    payload: { ...input, notify: false },
  });
  const { id, version } = created.data as { id: string; version: string };
  expect((await action("list")(context)).data).toHaveLength(1);
  expect((await action("get")({ ...context, id })).data).toMatchObject({ id });
  const updated = await action("update")({
    ...context,
    id,
    body: { version, input: { flagged: true } },
  });
  expect(updated.data).toMatchObject({ payload: { ...input, flagged: true } });
  await expect(
    action("delete")({ ...context, id, body: { version } }),
  ).rejects.toMatchObject({ failure: { status: 409 } });
  const current = (updated.data as { version: string }).version;
  expect(
    (await action("delete")({ ...context, id, body: { version: current } }))
      .data,
  ).toMatchObject({ deleted: true });
});

function fixture() {
  const channel = "123456789012345678901234";
  const db = mockDb({
    content: new MockCollection(),
    system: new MockCollection([
      {
        _id: "global",
        notificationSettings: {
          timezone: "America/New_York",
          enabled: true,
          inbox: true,
          routes: {
            reminder: {
              enabled: true,
              events: { due: { enabled: true, channel_ids: [channel] } },
            },
          },
        },
      },
    ]),
    notification_channels: new MockCollection(
      [channel, "aaaaaaaaaaaaaaaaaaaaaaaa"].map((_id) => ({
        _id,
        enabled: true,
        name: "Work",
        adapter_type: "telegram",
        credentials: { secret: "never-include" },
        config: { chat_id: "never-include" },
      })),
    ),
  }) as unknown as Db;
  const action = (name: string) => getHandlerIndex().get("reminders:" + name)!;
  const call = (
    name: string,
    record?: { id: string; version: string },
    input?: Record<string, unknown>,
  ) =>
    action(name)({
      db,
      query: new URLSearchParams(),
      id: record?.id,
      body: { version: record?.version, input },
    }).then(
      (res) =>
        res.data as {
          id: string;
          version: string;
          payload: Record<string, unknown>;
        },
    );
  const list = (query: string) =>
    action("list")({ db, query: new URLSearchParams(query), body: null });
  return { call, list, channel };
}

const timed = {
  title: "Call home",
  due_at: "2032-03-13T09:00-05:00",
  notify: true,
  alert_offsets_minutes: [10, 0],
  repeat_alert_minutes: 5,
};

it("keeps alerts and the unsnoozed wall time across a DST transition", async () => {
  const { call } = fixture();
  const created = await call("create", undefined, {
    ...timed,
    repeat: "daily",
  });
  expect(created.payload.due_at).toBe("2032-03-13T14:00:00.000Z");
  const snoozed = await call("snooze", created, { minutes: 10 });
  expect(snoozed.payload).toMatchObject({
    due_at: "2032-03-13T14:10:00.000Z",
    original_due_at: created.payload.due_at,
  });
  const later = await call("snooze", snoozed, { until: "2032-03-13T16:15Z" });
  await expect(call("complete", created)).rejects.toMatchObject({
    failure: { status: 409 },
  });
  const next = await call("complete", later);
  expect(next.payload).toMatchObject({
    ...timed,
    due_at: "2032-03-14T13:00:00.000Z",
    completed_at: null,
    original_due_at: null,
  });
  await expect(call("reopen", next)).rejects.toMatchObject({
    failure: { status: 409 },
  });
  await expect(
    call("complete", next, { timezone: "Invalid/Zone" }),
  ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
});

it("completes one-off reminders, rejects duplicate transitions and allows a versioned reopen", async () => {
  const { call } = fixture();
  const created = await call("create", undefined, timed);
  const done = await call("complete", created);
  expect(done.payload.completed_at).toBeTruthy();
  for (const action of ["snooze", "complete"])
    await expect(call(action, done, { minutes: 10 })).rejects.toMatchObject({
      failure: { status: 409 },
    });
  await expect(call("reopen", created)).rejects.toMatchObject({
    failure: { status: 409 },
  });
  expect((await call("reopen", done)).payload.completed_at).toBeNull();
});

it("validates timestamps and offsets and clears only explicit preferences", async () => {
  const { call, channel } = fixture();
  for (const bad of [
    { due_at: "2032-02-31T12:00Z" },
    { due_at: "2032-02-12T12:00" },
    { alert_offsets_minutes: [5, 5] },
    { repeat_alert_minutes: 0 },
    { channel_ids: [] },
  ]) {
    await expect(
      call("create", undefined, { ...timed, ...bad }),
    ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
  }
  const created = await call("create", undefined, {
    ...timed,
    channel_ids: [channel],
  });
  for (const invalid of [
    {},
    { minutes: 0 },
    { minutes: 5, until: "2032-03-14T10:00Z" },
    { until: "2031-02-15T20:00Z" },
  ]) {
    await expect(call("snooze", created, invalid)).rejects.toMatchObject({
      failure: expect.anything(),
    });
  }
  const snoozed = await call("snooze", created, { minutes: 5 });
  const edited = await call("update", snoozed, {
    due_at: "2032-04-01T10:20+05:30",
    channel_ids: null,
    repeat_alert_minutes: null,
  });
  expect(edited.payload).toMatchObject({
    due_at: "2032-04-01T04:50:00.000Z",
    original_due_at: null,
    notify: true,
    alert_offsets_minutes: [10, 0],
  });
  expect(edited.payload).not.toHaveProperty("channel_ids");
  expect(edited.payload).not.toHaveProperty("repeat_alert_minutes");
});

it("applies filters before pagination and binds cursors to the query", async () => {
  const { call, list } = fixture();
  for (const title of ["First", "Second", "Third"])
    await call("create", undefined, {
      ...timed,
      title,
      flagged: title !== "Third",
    });
  const query =
    "flagged=true&completed=false&notify=true&repeat=none&from=2032-03-13&to=2032-03-13&limit=1";
  const first = await list(query);
  expect(first.data).toHaveLength(1);
  expect(first.nextCursor).toBeTruthy();
  const second = await list(query + "&cursor=" + first.nextCursor);
  expect(second.nextCursor).toBeNull();
  expect(second.data).not.toEqual(first.data);
  for (const invalid of [
    "cursor=" + first.nextCursor,
    "notify=maybe",
    "repeat=hourly",
    "from=2032-03-14&to=2032-03-01",
    "unexpected=true",
  ]) {
    await expect(list(invalid)).rejects.toMatchObject({
      failure: { code: "INVALID_INPUT" },
    });
  }
});

it("only lists permitted reminder destinations without credentials", async () => {
  const { call, channel } = fixture();
  const result = await call("destinations");
  expect(result).toMatchObject({
    global_enabled: true,
    module_enabled: true,
    inbox: true,
    channels: [{ id: channel }],
  });
  expect(JSON.stringify(result)).not.toContain("never-include");
});

it("keeps weekly recurrence independent of follow-ups through a partial update, snooze and completion", async () => {
  const { call, channel } = fixture();
  const reminder = await call("create", undefined, {
    ...timed,
    repeat: "weekly",
    notes: "Private",
    channel_ids: [channel],
  });
  const paused = await call("update", reminder, { repeat_alert_minutes: null });
  expect(paused.payload).not.toHaveProperty("repeat_alert_minutes");
  expect(paused.payload).toMatchObject({
    repeat: "weekly",
    alert_offsets_minutes: [10, 0],
  });
  const changed = await call("update", paused, {
    repeat_alert_minutes: 7,
    flagged: true,
  });
  const snoozed = await call("snooze", changed, { minutes: 15 });
  const next = await call("complete", snoozed, { timezone: "Asia/Kolkata" });
  expect(next.payload).toEqual({
    ...changed.payload,
    due_at: "2032-03-20T14:00:00.000Z",
    original_due_at: null,
  });
  await expect(call("complete", snoozed)).rejects.toMatchObject({
    failure: { status: 409 },
  });
  const last = await call("update", next, { repeat: "none" });
  expect(last.payload.repeat_alert_minutes).toBe(7);
  const done = await call("complete", last);
  expect(done.payload.completed_at).toBeTruthy();
  expect((await call("reopen", done)).payload).toEqual(last.payload);
});
