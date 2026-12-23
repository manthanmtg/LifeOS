import { collectPlan } from "../../routing";
import { ObjectId } from "mongodb";
import { expect, it, vi } from "vitest";
import type { NotificationSourceContext } from "../../contracts";
import { NotificationCandidateSchema } from "../../schemas";
import { reminderNotificationSource, currentReminderTitle } from "../reminders";

it("selects opted-in pending reminders within the exact catch-up window and invalidates snoozed deliveries", async () => {
  const payload = {
    title: "Call home",
    due_at: "2026-12-22T22:45:00.000Z",
    notes: "private",
  };
  const record = { _id: new ObjectId(), payload };
  const find = vi.fn(() => ({ toArray: async () => [record] }));
  const findOne = vi.fn(async () => record);
  const db = {
    collection: () => ({ find, findOne }),
  } as unknown as NotificationSourceContext["db"];
  const context: NotificationSourceContext = {
    db,
    now: new Date("2026-12-22T23:00:00Z"),
    settings: {
      enabled: true,
      timezone: "Asia/Kolkata",
      deliveryHour: 9,
      catchUpHours: 1,
    },
    systemConfig: {
      _id: "global",
      moduleRegistry: {},
      site_title: "Life OS",
      bio: "",
      active_theme: "one-dark",
    },
  };
  const collect = () => reminderNotificationSource.collectCandidates(context);
  const { candidates } = await collect();
  expect(find).toHaveBeenCalledWith(
    {
      module_type: "reminder",
      "payload.notify": true,
      "payload.completed_at": null,
      $or: [
        {
          "payload.due_at": {
            $gte: "2026-12-22T22:00:00.000Z",
            $lte: "2026-12-22T23:00:00.000Z",
          },
        },
        {
          "payload.due_at": {
            $gt: "2026-12-22T23:00:00.000Z",
            $lte: "2026-12-29T23:00:00.000Z",
          },
          "payload.alert_offsets_minutes": { $gt: 0 },
          "payload.original_due_at": null,
        },
        {
          "payload.due_at": { $lt: "2026-12-22T22:00:00.000Z" },
          "payload.repeat_alert_minutes": { $gt: 0 },
        },
      ],
    },
    expect.anything(),
  );
  const candidate = NotificationCandidateSchema.parse(candidates[0]);
  const plan = await collectPlan(context, [reminderNotificationSource], []);
  expect(plan.entries).toHaveLength(1);
  expect(plan.entries[0].candidate).toEqual(candidate);
  expect(candidate.source.event).toBe("due_" + Date.parse(payload.due_at));
  expect(candidate.scheduled_at).toBe(payload.due_at);
  expect(candidate.message.url).toBe("/admin/reminders?reminder=" + record._id);
  expect(candidate.scheduled_date).toBe("2026-12-23");
  expect(JSON.stringify(candidate)).not.toContain("private");
  expect(await currentReminderTitle(db, candidate.source)).toBe("Call home");
  payload.due_at = "2026-12-22T23:00:00.000Z";
  expect(await currentReminderTitle(db, candidate.source)).toBeUndefined();
  expect((await collect()).candidates[0].source.event).not.toBe(
    candidate.source.event,
  );
  context.systemConfig.moduleRegistry.reminders = {
    enabled: false,
    isPublic: false,
  };
  expect((await collect()).candidates).toEqual([]);
});

const dueAt = "2026-12-22T18:35:00.000Z"; // 00:05 on the 23rd in Kolkata
const due = Date.parse(dueAt);
const at = (minutes: number) => new Date(due + minutes * 60_000);
function fixture() {
  const payload = {
    title: "Call home",
    due_at: dueAt,
    alert_offsets_minutes: [0, 10, 30],
    repeat_alert_minutes: 5,
    original_due_at: null as string | null,
    channel_ids: [String(new ObjectId())],
  };
  const record = {
    _id: new ObjectId(),
    updated_at: at(-60).toISOString(),
    payload,
  };
  const findOne = vi.fn(async () => record);
  const db = {
    collection: () => ({
      find: () => ({ toArray: async () => [record] }),
      findOne,
    }),
  } as unknown as NotificationSourceContext["db"];
  const settings = {
    enabled: true,
    timezone: "Asia/Kolkata",
    deliveryHour: 9,
    catchUpHours: 1,
  };
  async function collect(minutes: number) {
    const context: NotificationSourceContext = {
      db,
      now: at(minutes),
      settings,
      systemConfig: {
        _id: "global",
        moduleRegistry: {},
        site_title: "Life OS",
        bio: "",
        active_theme: "one-dark",
      },
    };
    const result = await collectPlan(context, [reminderNotificationSource], []);
    expect(result.failed).toEqual([]);
    return result.entries.map((entry) => entry.candidate);
  }
  return { collect, payload, record, db, settings, findOne };
}

it("schedules distinct advance alerts on the previous local day, without sending early", async () => {
  const { collect, payload, settings, db } = fixture();
  expect(await collect(-30.01)).toEqual([]);
  const [early] = await collect(-30);
  expect(early.scheduled_at).toBe(at(-30).toISOString());
  const [advance] = await collect(-10);
  expect(advance).toMatchObject({
    source: { event_date: "2026-12-22" },
    scheduled_date: "2026-12-22",
    scheduled_at: at(-10).toISOString(),
    offset_days: 0,
    channel_ids: payload.channel_ids,
  });
  expect(advance.source.event).not.toBe(early.source.event);
  expect(reminderNotificationSource.isDue!(advance, settings, at(-10.01))).toBe(
    false,
  );
  expect((await collect(-0.01))[0]).toEqual(advance);
  const [onTime] = await collect(0);
  expect(onTime.source.event).toBe("due_" + due);
  expect(onTime.scheduled_date).toBe("2026-12-23");
  expect(await currentReminderTitle(db, advance.source, at(0))).toBeUndefined();
});

it("skips past advance slots on save and never sends an unselected due alert", async () => {
  const { payload, record, collect } = fixture();
  record.updated_at = at(-15).toISOString();
  payload.alert_offsets_minutes = [30, 10];
  expect(await collect(-14)).toEqual([]);
  expect(await collect(-10)).toHaveLength(1);
  expect(await collect(0)).toEqual([]);
  expect(await collect(4.99)).toEqual([]);
  expect(await collect(5)).toHaveLength(1);
});

it("keeps only the latest repeat slot regardless of the backlog and rejects stale retries", async () => {
  const { payload, collect, db, findOne } = fixture();
  const [onTime] = await collect(0);
  expect(await collect(4.99)).toEqual([onTime]);
  const [first] = await collect(5);
  expect(first.scheduled_at).toBe(at(5).toISOString());
  const late = await collect(1443);
  expect(late).toHaveLength(1);
  expect(late[0].scheduled_at).toBe(at(1440).toISOString());
  expect(late[0].source.event).not.toBe(first.source.event);
  expect(await currentReminderTitle(db, first.source, at(9))).toBe(
    payload.title,
  );
  expect(await currentReminderTitle(db, first.source, at(10))).toBeUndefined();
  expect(
    await currentReminderTitle(db, first.source, at(9), String(new ObjectId())),
  ).toBeUndefined();
  payload.repeat_alert_minutes = 7;
  expect(await currentReminderTitle(db, first.source)).toBeUndefined();
  expect((await collect(1443))[0].scheduled_at).toBe(at(1442).toISOString());
  findOne.mockResolvedValueOnce(null!);
  expect(await currentReminderTitle(db, onTime.source)).toBeUndefined();
  expect(findOne).toHaveBeenCalledWith(
    expect.objectContaining({
      "payload.completed_at": null,
      "payload.notify": true,
    }),
    expect.anything(),
  );
});

it("holds during snooze, fires at the snoozed time, and restarts the interval", async () => {
  const { payload, collect, db } = fixture();
  const [first] = await collect(5);
  payload.original_due_at = dueAt;
  payload.due_at = at(30).toISOString();
  payload.alert_offsets_minutes = [10];
  expect(await currentReminderTitle(db, first.source)).toBeUndefined();
  expect(await collect(20)).toEqual([]);
  expect((await collect(30))[0].scheduled_at).toBe(at(30).toISOString());
  expect((await collect(35))[0].scheduled_at).toBe(at(35).toISOString());
});
