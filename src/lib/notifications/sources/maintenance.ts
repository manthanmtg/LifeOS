import { MaintenanceTaskSchema } from "@/lib/schemas";
import { dueDay } from "@/lib/dashboard/reminders";
import type { ContentDocument } from "@/lib/types";
import type {
  NotificationCandidate,
  NotificationSource,
  NotificationSourceContext,
} from "../contracts";
import { isCandidateDue } from "../time";

async function readTasks({ db }: NotificationSourceContext) {
  const records = await db
    .collection<ContentDocument>("content")
    .find({
      module_type: "maintenance_task",
      "payload.reminder_enabled": { $ne: false },
      "payload.next_due": { $exists: true },
      "payload.status": { $nin: ["completed", "skipped"] },
    })
    .toArray();
  const candidates: NotificationCandidate[] = [];
  let items_skipped = 0;
  for (const record of records) {
    const parsed = MaintenanceTaskSchema.safeParse(record.payload);
    if (!parsed.success) {
      items_skipped++;
      continue;
    }
    const task = parsed.data;
    const date = dueDay(task.next_due);
    if (
      !date ||
      !task.reminder_enabled ||
      ["completed", "skipped"].includes(task.status)
    )
      continue;
    candidates.push({
      source: {
        module_type: "maintenance_task",
        document_id: String(record._id),
        event: "task_due",
        event_date: date,
      },
      scheduled_date: date,
      offset_days: 0,
      message: {
        title: task.name,
        body: `Maintenance due · ${date}`,
        url: "/admin/maintenance",
      },
    });
  }
  return { candidates, items_skipped };
}
export const maintenanceNotificationSource: NotificationSource = {
  moduleType: "maintenance_task",
  async collectCandidates(ctx) {
    const { candidates, items_skipped } = await readTasks(ctx);
    return {
      candidates: candidates.filter((item) =>
        isCandidateDue(item, ctx.settings, ctx.now),
      ),
      items_skipped,
    };
  },
  async getActivationSummary(ctx) {
    const count = (await readTasks(ctx)).candidates.length;
    return {
      module_type: "maintenance_task",
      label: "Maintenance",
      eligible_count: count,
      explicit_count: count,
      inherited_count: 0,
    };
  },
};
