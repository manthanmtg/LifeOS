import type { SourceRoute, NotificationSettings } from "./contracts";
// Shared by routing, API validation and the settings UI. Keep server imports out.
export const sourceCatalog = {
  recurring_expense: {
    slug: "recurring-expenses",
    label: "Recurring expenses",
    detail: "Renewals",
    events: ["renewal"],
    defaultEnabled: true,
  },
  person: {
    slug: "people",
    label: "People",
    detail: "Birthdays and contact reminders",
    events: ["birthday", "contact_reminder"],
    defaultEnabled: true,
  },
  health_profile: {
    slug: "health",
    label: "Health",
    detail: "Vaccination due dates",
    events: ["vaccination:*"],
    defaultEnabled: true,
  },
  warranty_item: {
    slug: "warranty",
    label: "Warranty",
    detail: "Coverage expiry",
    events: ["warranty_expiry:*"],
    defaultEnabled: true,
  },
  reminder: {
    slug: "reminders",
    label: "Reminders",
    detail: "Due times and snoozed reminders",
    events: ["due_*"],
    defaultEnabled: true,
  },
  wishlist_item: {
    slug: "wishlist",
    label: "Wishlist",
    detail: "Scheduled wishes",
    events: ["wish_reminder"],
    defaultEnabled: true,
  },
  maintenance_task: {
    slug: "maintenance",
    label: "Maintenance",
    detail: "Open tasks on their due date",
    events: ["task_due"],
    defaultEnabled: false,
  },
} as const;
export type SourceId = keyof typeof sourceCatalog;
export const sourceIds = Object.keys(sourceCatalog) as SourceId[];
export function isSourceId(id: string): id is SourceId {
  return Object.hasOwn(sourceCatalog, id);
}
export const providers = {
  telegram: "Telegram",
  slack: "Slack",
  discord: "Discord",
} as const;
export function sourceRoute(
  settings: NotificationSettings,
  id: SourceId,
): SourceRoute {
  return settings.routes?.[id] ?? { enabled: sourceCatalog[id].defaultEnabled };
}
