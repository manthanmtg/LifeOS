// Explicit placement for every registered module. The registry parity test
// requires a decision whenever a module is added.
export const sources = {
  reading_item: "reading",
  calendar_event: "calendar",
  reminder: "reminders",
  todo: "todo",
  compass_task: "compass",
  idea: "ideas",
  maintenance_task: "maintenance",
  recurring_expense: "recurring-expenses",
  health_profile: "health",
  person: "people",
  vehicle: "vehicle",
  insurance_policy: "insurance",
  warranty_item: "warranty",
  lending_loan: "lending",
  fitness_workout: "fitness",
  habit: "habits",
} as const;

export const recentSources = {
  deck: "slides",
  whiteboard_note: "whiteboard",
  blog_post: "blog",
  book: "bookshelf",
  binge_item: "binge",
} as const;

export const continueStatus: Partial<
  Record<keyof typeof recentSources, string>
> = {
  blog_post: "draft",
  book: "reading",
  binge_item: "watching",
};

// A recorded payment, tracking metric or wish is not by itself an obligation.
export const summaryModules = [
  "journal",
  "notes",
  "portfolio",
  "expenses",
  "expense-spaces",
  "calculators",
  "analytics",
  "crop-history",
  "rain-tracker",
  "shopping-list",
  "ai-usage",
  "bills",
  "places",
  "wishlist",
  "trips",
] as const;
