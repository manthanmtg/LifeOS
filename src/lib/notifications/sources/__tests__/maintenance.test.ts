import { ObjectId } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { NotificationSourceContext } from "../../contracts";
import { NotificationCandidateSchema } from "../../schemas";
import { maintenanceNotificationSource } from "../maintenance";

function createContext(
  records: Array<{ _id: unknown; payload: unknown }>,
  overrides?: Partial<NotificationSourceContext>,
) {
  const toArray = vi.fn().mockResolvedValue(records);
  const find = vi.fn().mockReturnValue({ toArray });
  const collection = vi.fn().mockReturnValue({ find });
  const db = { collection } as unknown as NotificationSourceContext["db"];

  const context: NotificationSourceContext = {
    db,
    // 2026-04-01T03:30:00.000Z === 2026-04-01 09:00 Asia/Kolkata
    now: new Date("2026-04-01T03:30:00.000Z"),
    settings: {
      enabled: true,
      timezone: "Asia/Kolkata",
      deliveryHour: 9,
      catchUpHours: 12,
    },
    systemConfig: {
      _id: "global",
      site_title: "Life OS",
      active_theme: "one-dark",
      bio: "",
      moduleRegistry: {},
    },
    ...overrides,
  };

  return { context, collection, find, toArray };
}

describe("maintenanceNotificationSource", () => {
  it("exposes maintenance_task moduleType and queries active tasks with reminders", async () => {
    const { context, collection, find } = createContext([]);

    const result =
      await maintenanceNotificationSource.collectCandidates(context);

    expect(maintenanceNotificationSource.moduleType).toBe("maintenance_task");
    expect(collection).toHaveBeenCalledWith("content");
    expect(find).toHaveBeenCalledWith({
      module_type: "maintenance_task",
      "payload.reminder_enabled": { $ne: false },
      "payload.next_due": { $exists: true },
      "payload.status": { $nin: ["completed", "skipped"] },
    });
    expect(result).toEqual({ candidates: [], items_skipped: 0 });
  });

  it("emits a schema-valid candidate for a task due inside the delivery window", async () => {
    const id = new ObjectId();
    const { context } = createContext([
      {
        _id: id,
        payload: {
          name: "Service AC unit",
          next_due: "2026-04-01",
          status: "upcoming",
          reminder_enabled: true,
        },
      },
    ]);

    const result =
      await maintenanceNotificationSource.collectCandidates(context);

    expect(result.items_skipped).toBe(0);
    expect(result.candidates).toHaveLength(1);
    const candidate = NotificationCandidateSchema.parse(result.candidates[0]);
    expect(candidate).toEqual({
      source: {
        module_type: "maintenance_task",
        document_id: String(id),
        event: "task_due",
        event_date: "2026-04-01",
      },
      scheduled_date: "2026-04-01",
      offset_days: 0,
      message: {
        title: "Service AC unit",
        body: "Maintenance due · 2026-04-01",
        url: "/admin/maintenance",
      },
    });
  });

  it("normalizes full ISO datetime next_due values to their calendar date", async () => {
    const { context } = createContext([
      {
        _id: "task-iso-datetime",
        payload: {
          name: "Replace water filter",
          next_due: "2026-04-01T14:30:00.000Z",
          status: "upcoming",
        },
      },
    ]);

    const result =
      await maintenanceNotificationSource.collectCandidates(context);

    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].source.event_date).toBe("2026-04-01");
    expect(result.candidates[0].scheduled_date).toBe("2026-04-01");
    expect(result.candidates[0].message.body).toBe(
      "Maintenance due · 2026-04-01",
    );
  });

  it("includes overdue tasks when their scheduled delivery falls within the catch-up window", async () => {
    const { context } = createContext(
      [
        {
          _id: "task-overdue",
          payload: {
            name: "Inspect smoke detector",
            next_due: "2026-03-31",
            status: "overdue",
          },
        },
      ],
      {
        settings: {
          enabled: true,
          timezone: "Asia/Kolkata",
          deliveryHour: 9,
          catchUpHours: 24,
        },
      },
    );

    const result =
      await maintenanceNotificationSource.collectCandidates(context);

    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].source.document_id).toBe("task-overdue");
    expect(result.candidates[0].scheduled_date).toBe("2026-03-31");
  });

  it("omits tasks outside the delivery and catch-up window", async () => {
    const { context } = createContext([
      {
        _id: "task-future",
        payload: {
          name: "Future task",
          next_due: "2026-04-05",
          status: "upcoming",
        },
      },
      {
        _id: "task-too-old",
        payload: {
          name: "Expired window task",
          next_due: "2026-03-20",
          status: "overdue",
        },
      },
      {
        _id: "task-due-today",
        payload: {
          name: "Today task",
          next_due: "2026-04-01",
          status: "upcoming",
        },
      },
    ]);

    const result =
      await maintenanceNotificationSource.collectCandidates(context);

    expect(result.items_skipped).toBe(0);
    expect(result.candidates.map((c) => c.source.document_id)).toEqual([
      "task-due-today",
    ]);
  });

  it("skips schema-invalid payloads and increments items_skipped", async () => {
    const { context } = createContext([
      {
        _id: "invalid-empty-name",
        payload: {
          name: "   ",
          next_due: "2026-04-01",
        },
      },
      {
        _id: "invalid-status",
        payload: {
          name: "Bad status",
          next_due: "2026-04-01",
          status: "archived",
        },
      },
      {
        _id: "valid-task",
        payload: {
          name: "Clean dryer vent",
          next_due: "2026-04-01",
        },
      },
    ]);

    const result =
      await maintenanceNotificationSource.collectCandidates(context);

    expect(result.items_skipped).toBe(2);
    expect(result.candidates.map((c) => c.source.document_id)).toEqual([
      "valid-task",
    ]);
  });

  it("defensively filters disabled reminders, missing next_due, and completed or skipped tasks", async () => {
    const { context } = createContext([
      {
        _id: "disabled",
        payload: {
          name: "Muted task",
          next_due: "2026-04-01",
          reminder_enabled: false,
        },
      },
      {
        _id: "missing-due",
        payload: {
          name: "No due date",
          status: "upcoming",
        },
      },
      {
        _id: "completed",
        payload: {
          name: "Done task",
          next_due: "2026-04-01",
          status: "completed",
        },
      },
      {
        _id: "skipped",
        payload: {
          name: "Skipped task",
          next_due: "2026-04-01",
          status: "skipped",
        },
      },
    ]);

    const result =
      await maintenanceNotificationSource.collectCandidates(context);

    expect(result).toEqual({ candidates: [], items_skipped: 0 });
  });

  it("returns activation summary counting all valid active tasks regardless of delivery window", async () => {
    const { context } = createContext([
      {
        _id: "due-today",
        payload: { name: "Task A", next_due: "2026-04-01" },
      },
      {
        _id: "due-later",
        payload: { name: "Task B", next_due: "2026-06-15" },
      },
      {
        _id: "invalid",
        payload: { name: "", next_due: "2026-04-01" },
      },
      {
        _id: "completed",
        payload: {
          name: "Task C",
          next_due: "2026-04-01",
          status: "completed",
        },
      },
    ]);

    const summary =
      await maintenanceNotificationSource.getActivationSummary(context);

    expect(summary).toEqual({
      module_type: "maintenance_task",
      label: "Maintenance",
      eligible_count: 2,
      explicit_count: 2,
      inherited_count: 0,
    });
  });

  it("propagates database query failures", async () => {
    const { context, toArray } = createContext([]);
    toArray.mockRejectedValueOnce(new Error("mongo unavailable"));

    await expect(
      maintenanceNotificationSource.collectCandidates(context),
    ).rejects.toThrow("mongo unavailable");
  });
});
