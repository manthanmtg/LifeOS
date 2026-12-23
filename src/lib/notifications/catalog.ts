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
    detail: "Vaccinations, refills and visits",
    events: ["vaccination:*", "refill:*", "appointment:*"],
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
  insurance_policy: {
    slug: "insurance",
    label: "Insurance",
    detail: "Premiums, waiting periods, payouts, maturity, expiry and claims",
    events: [
      "premium",
      "expiry",
      "maturity",
      "claim_follow_up",
      "waiting",
      "income",
      "money_back",
    ],
    defaultEnabled: true,
  },
  vehicle: {
    slug: "vehicle",
    label: "Vehicle",
    detail: "Renewals, documents and service",
    events: [
      "insurance_expiry",
      "emissions_expiry",
      "service_due",
      "service_odometer:*",
      "document_expiry:*",
    ],
    defaultEnabled: false,
  },
  emi_loan: {
    slug: "emi-tracker",
    label: "EMI Tracker",
    detail: "Installments and final payments",
    events: ["installment_due:*", "loan_completion"],
    defaultEnabled: false,
  },
  lending_loan: {
    slug: "lending",
    label: "Lending",
    detail: "Outstanding repayments",
    events: ["repayment_due", "repayment_overdue"],
    defaultEnabled: false,
  },
  todo: {
    slug: "todo",
    label: "To-do",
    detail: "Deadlines and overdue tasks",
    events: ["task_due", "task_overdue"],
    defaultEnabled: false,
  },
  compass_task: {
    slug: "compass",
    label: "Compass",
    detail: "Deadlines and reviews",
    events: ["critical_deadline", "review", "task_due"],
    defaultEnabled: false,
  },
  expense: {
    slug: "expenses",
    label: "Expenses",
    detail: "Monthly spending and budget alerts",
    events: ["budget_threshold", "overspending", "monthly_summary"],
    defaultEnabled: false,
  },
  ai_usage: {
    slug: "ai-usage",
    label: "AI Usage",
    detail: "Usage, exhausted limits and sync failures",
    events: ["usage_limit", "quota_exhausted", "sync_failure"],
    defaultEnabled: false,
  },
  habit: {
    slug: "habits",
    label: "Habits",
    detail: "Check-ins, streaks and milestones",
    events: ["check_in", "streak_at_risk", "milestone"],
    defaultEnabled: false,
  },
  fitness_workout: {
    slug: "fitness",
    label: "Fitness",
    detail: "Workout days and weekly progress",
    events: ["workout", "weekly_progress"],
    defaultEnabled: false,
  },
  shopping_list: {
    slug: "shopping-list",
    label: "Shopping List",
    detail: "Lists with outstanding items",
    events: ["shopping_reminder"],
    defaultEnabled: false,
  },
  book: {
    slug: "bookshelf",
    label: "Bookshelf",
    detail: "Yearly reading goal progress",
    events: ["reading_goal"],
    defaultEnabled: false,
  },
  reading_item: {
    slug: "reading",
    label: "Reading",
    detail: "Unread articles and priorities",
    events: ["unread_digest"],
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

export function eventName(pattern: string) {
  return pattern.replace(/[:_]\*$/, "");
}
export function eventFamily(id: SourceId, event: string) {
  const pattern = sourceCatalog[id].events.find((p) =>
    p.endsWith("*")
      ? event.startsWith(p.slice(0, -1)) && event.length >= p.length
      : p === event,
  );
  return pattern && eventName(pattern);
}
export function eventEnabled(id: SourceId, route: SourceRoute, family: string) {
  // Existing vaccination routes must never opt users into other medical alerts.
  return (
    route.events?.[family]?.enabled ??
    !(id === "health_profile" && family !== "vaccination")
  );
}
export const leadDays: Partial<Record<SourceId, number[]>> = {
  insurance_policy: [7, 1, 0],
  vehicle: [30, 7, 1, 0],
  emi_loan: [3, 1, 0],
  lending_loan: [3, 1, 0],
  health_profile: [7, 1, 0],
  todo: [1, 0],
  compass_task: [1, 0],
};

export const routineDays: Partial<Record<SourceId, number[]>> = {
  habit: [0, 1, 2, 3, 4, 5, 6],
  fitness_workout: [1, 3, 5],
  shopping_list: [0, 1, 2, 3, 4, 5, 6],
  book: [1],
  reading_item: [1],
};
export const quickEvents: Partial<Record<SourceId, string[]>> = {
  reminder: ["due"],
  vehicle: ["service_odometer"],
  compass_task: ["review"],
  expense: ["budget_threshold", "overspending"],
  ai_usage: ["usage_limit", "quota_exhausted", "sync_failure"],
  habit: ["milestone"],
};
