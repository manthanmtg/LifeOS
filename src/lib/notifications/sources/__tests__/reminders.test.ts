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
      "payload.due_at": {
        $gte: "2026-12-22T22:00:00.000Z",
        $lte: "2026-12-22T23:00:00.000Z",
      },
    },
    expect.anything(),
  );
  const candidate = NotificationCandidateSchema.parse(candidates[0]);
  const plan = await collectPlan(context, [reminderNotificationSource], []);
  expect(plan.entries).toHaveLength(1);
  expect(plan.entries[0].candidate).toEqual(candidate);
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
