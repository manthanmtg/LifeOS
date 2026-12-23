// @vitest-environment node
import { it, expect } from "vitest";
import type { Db } from "mongodb";
import { mockDb, MockCollection } from "@/lib/cli/__tests__/mongo-mock";
import { getBriefing } from "./briefing";
import { period } from "./period";
const now = new Date("2026-04-20T18:45:00Z");
const range = period({ from: "2026-03-01", to: "2026-03-31" });
const past = "2026-04-20",
  today = "2026-04-21",
  next = "2026-04-22";
const iso = (d: string) => d + "T00:00:00.000Z";
function row(module_type: string, payload: object, _id = "one") {
  return {
    _id,
    module_type,
    payload,
    created_at: iso(past),
    updated_at: iso(today),
  };
}
function brief(
  records: ReturnType<typeof row>[],
  keys: string[],
  peopleSettings = {},
) {
  const store = mockDb({
    content: new MockCollection(records),
    system: new MockCollection([{ _id: "global", peopleSettings }]),
  });
  return getBriefing(
    store as unknown as Db,
    new Set(keys),
    range,
    "Asia/Kolkata",
    now,
  );
}
it("keeps individual doses and active refills actionable in a historical reporting range", async () => {
  const result = await brief(
    [
      row("health_profile", {
        name: "Test profile",
        vaccinations: [
          { id: "1", name: "Dose A", next_due: iso(past) },
          { id: "2", name: "Dose B", next_due: iso(past) },
          {
            id: "3",
            name: "Muted",
            next_due: iso(past),
            reminder_enabled: false,
          },
          { id: "4", name: "Given" },
          { id: "5", name: "Upcoming", next_due: iso(next) },
          { id: "6", name: "Later", next_due: iso("2026-06-30") },
        ],
        medications: ["active", "completed", "discontinued"].map((status) => ({
          id: status,
          status,
          name: status,
          refill_date: iso(today),
        })),
        visits: [
          { id: "visit", type: "follow_up", date: iso(next) },
          { id: "old", date: iso(past) },
        ],
      }),
    ],
    ["health"],
  );
  expect(result.overdue).toBe(2);
  expect(result.queue.map((s) => s.title)).toEqual(
    expect.arrayContaining(["Dose A", "Dose B", "active", "Upcoming"]),
  );
  expect(result.queue).toHaveLength(4);
  expect(new Set(result.queue.map((s) => s.id)).size).toBe(4);
  expect(result.queue.every((s) => s.detail.includes("Test profile"))).toBe(
    true,
  );
  expect(result.agenda.map((s) => s.date)).toEqual([next, "2026-06-30"]);
});
it("keeps dates actionable today and honors closed, archived, paid and muted states", async () => {
  const out = await brief(
    [
      row("maintenance_task", { name: "Due today", next_due: today }),
      row(
        "maintenance_task",
        { name: "Muted", next_due: past, reminder_enabled: false },
        "m",
      ),
      row(
        "maintenance_task",
        { name: "Skipped", status: "skipped", next_due: past },
        "s",
      ),
      row("compass_task", {
        title: "Critical",
        priority: "p1",
        status: "in_progress",
      }),
      row("compass_task", { title: "Review", status: "review" }, "r"),
      row(
        "compass_task",
        { title: "Deadline", target_date: past, status: "backlog" },
        "d",
      ),
      row(
        "compass_task",
        { title: "Done", status: "done", target_date: past },
        "f",
      ),
      row("lending_loan", {
        borrower_name: "Settled",
        principal: 100,
        due_on: past,
        repayments: [{ amount: 100 }],
      }),
      row(
        "lending_loan",
        {
          borrower_name: "Borrower",
          principal: 100,
          due_on: past,
          repayments: [{ amount: 99 }],
        },
        "open",
      ),
      ...["owned", "sold", "retired"].map((ownership_status) =>
        row(
          "warranty_item",
          {
            ownership_status,
            name: "Camera",
            coverages: [
              {
                id: "a",
                label: "Muted",
                start_date: past,
                end_date: next,
                reminder_enabled: false,
              },
              { id: "b", label: "Lens", start_date: past, end_date: next },
              {
                id: "c",
                label: "Archived",
                start_date: past,
                end_date: next,
                archived: true,
              },
              { id: "d", label: "Expired", end_date: past },
            ],
          },
          ownership_status,
        ),
      ),
      row("vehicle", {
        name: "Car",
        insurance_expiry: iso(today),
        documents: [
          {
            id: "d",
            title: "License",
            type: "license",
            expiry_date: iso(next),
          },
          { id: "i", type: "insurance", expiry_date: iso(today) },
        ],
        odometer_reading: 120,
        next_service_odometer: 100,
      }),
      row("health_profile", {
        vaccinations: [{ name: "Disabled", next_due: past }],
      }),
    ],
    ["maintenance", "lending", "compass", "vehicle", "warranty"],
  );
  expect(
    out.queue
      .filter((s) => s.module === "compass")
      .map((s) => s.href)
      .sort(),
  ).toEqual([
    "/admin/compass?id=d",
    "/admin/compass?id=one",
    "/admin/compass?id=r",
  ]);
  expect(out.overdue).toBe(2);
  expect(out.queue.map((s) => s.title).sort()).toEqual(
    [
      "Due today",
      "Critical",
      "Review",
      "Deadline",
      "Borrower",
      "Car",
      "Car",
    ].sort(),
  );
  expect(out.agenda).toHaveLength(2);
  expect(out.agenda.map((s) => s.detail).join(" ")).toMatch(/Lens/);
});
it("uses relationship defaults, personal opt-outs and latest contact", async () => {
  const prefs = {
    enabled: true,
    rules: [{ event: "birthday", offsets_days: [1, 0] }],
  };
  const settings = {
    birthdayNotifications: { default: prefs, relationships: {} },
    contactNotifications: {
      default: {
        enabled: true,
        rules: [
          { event: "contact_reminder", offsets_days: [0], cadence_days: 10 },
        ],
      },
      relationships: {},
    },
  };
  const p = {
    relationship: "friend",
    birthday: "1993-04-21",
    last_contacted: "2026-04-01",
  };
  const result = await brief(
    [
      row("person", { ...p, name: "Enabled" }),
      row(
        "person",
        { ...p, name: "Off", notifications: { enabled: false, rules: [] } },
        "off",
      ),
      row(
        "person",
        {
          ...p,
          name: "Recent",
          interactions: [{ date: past }],
          notifications: {
            enabled: true,
            rules: [],
            disabled_events: ["birthday"],
          },
        },
        "recent",
      ),
    ],
    ["people"],
    settings,
  );
  expect(result.queue.map((s) => s.title)).toEqual(["Enabled", "Enabled"]);
  expect(result.agenda.map((s) => s.title)).toEqual(["Recent"]);
});
it("excludes finished or abandoned work before limiting Continue", async () => {
  const result = await brief(
    ["completed", "abandoned", "want_to_read", "reading"]
      .map((status) => row("book", { title: status, status }, status))
      .concat(
        ["archived", "published", "draft"].map((status) =>
          row("blog_post", { title: status, status }, status),
        ),
      ),
    ["blog", "bookshelf"],
  );
  expect(result.recent.map((r) => r.title).sort()).toEqual([
    "draft",
    "reading",
  ]);
});
it("includes the next scheduled installment of each active loan, including today", async () => {
  const loan = {
    principal: 1200,
    tenure_months: 3,
    interest_type: "fixed",
    annual_interest_rate: 0,
    monthly_emi: 400,
    start_date: iso("2026-04-01"),
    due_day_of_month: 21,
    first_due_date: iso(today),
    status: "active",
    payments: [],
    currency: "INR",
    title: "A",
  };
  const out = await brief(
    [
      row("emi_loan", loan),
      row(
        "emi_loan",
        {
          ...loan,
          title: "B",
          first_due_date: iso(next),
          due_day_of_month: 22,
        },
        "b",
      ),
      row("emi_loan", { ...loan, title: "Closed", status: "closed" }, "c"),
    ],
    ["emi-tracker"],
  );
  expect(out.queue.map((s) => s.title)).toEqual(["A"]);
  expect(out.agenda.map((s) => s.title)).toEqual(["B"]);
});

it("shows ongoing and future events once each, without marking past events overdue", async () => {
  const result = await brief(
    [
      row("calendar_event", { title: "Past", date: past, end_date: past }),
      row(
        "calendar_event",
        { title: "Trip", date: past, end_date: today },
        "trip",
      ),
      row(
        "calendar_event",
        { title: "Meet", date: next, end_date: next, start: "13:30" },
        "meet",
      ),
    ],
    ["calendar"],
  );
  expect(result.overdue).toBe(0);
  expect(result.queue).toMatchObject([
    {
      title: "Trip",
      date: today,
      module: "calendar",
      href: "/admin/calendar?date=" + today,
    },
  ]);
  expect(result.agenda).toMatchObject([
    { title: "Meet", date: next, detail: "Calendar · 13:30" },
  ]);
});

it("covers every registered module exactly once with the correct discriminator", async () => {
  const { moduleRegistry } = await import("@/registry");
  const { sources, recentSources, summaryModules } =
    await import("./contracts");
  const mapping = { ...sources, ...recentSources, emi_loan: "emi-tracker" };
  expect([...Object.values(mapping), ...summaryModules].sort()).toEqual(
    Object.keys(moduleRegistry).sort(),
  );
  for (const [type, slug] of Object.entries(mapping))
    expect(moduleRegistry[slug].contentType).toBe(type);
});

it("keeps long queues and a separate upcoming list complete without promoting history", async () => {
  const records = Array.from({ length: 55 }, (_, i) =>
    row(
      "todo",
      { title: String(i), due_date: i < 28 ? today : next },
      String(i),
    ),
  );
  const result = await brief(
    [
      ...records,
      row(
        "todo",
        { title: "Finished", completed: true, due_date: past },
        "done",
      ),
      row("reading_item", { title: "High", priority: "high" }),
      row(
        "reading_item",
        { title: "Read", is_read: true, priority: "high" },
        "read",
      ),
    ],
    ["todo", "reading"],
  );
  expect(result.queue).toHaveLength(29);
  expect(result.agenda).toHaveLength(27);
  expect(result.pending).toBe(55);
  expect(result.queue.at(-1)?.title).toBe("High");
  expect(result.overdue).toBe(0);
});

it("ignores inactive, incomplete and expired reminders and preserves valid neighbors", async () => {
  const result = await brief(
    [
      row("health_profile", {
        name: "Profile",
        medications: [
          {
            name: "Ended",
            status: "active",
            refill_date: past,
            end_date: past,
          },
        ],
        vaccinations: [
          { id: "invalid", next_due: "2026-02-31" },
          {
            id: "notice",
            name: "Long notice",
            next_due: "2026-06-01",
            reminder_offsets_days: [60],
          },
        ],
      }),
      row("warranty_item", {
        coverages: [{ label: "Missing dates", end_date: next }],
      }),
      row("recurring_expense", { is_active: false, next_renewal_date: past }),
      row("maintenance_task", { status: "completed", next_due: past }),
      row("idea", { status: "archived" }),
    ],
    ["health", "warranty", "recurring-expenses", "maintenance", "ideas"],
  );
  expect(result.queue.map((i) => i.title)).toEqual(["Long notice"]);
  expect(result.agenda).toEqual([]);
});

it("keeps the next installment after a fully recorded due-day payment, but partial payments remain due", async () => {
  const loan = {
    principal: 1200,
    tenure_months: 3,
    interest_type: "fixed",
    annual_interest_rate: 0,
    monthly_emi: 400,
    start_date: iso("2026-04-01"),
    due_day_of_month: 21,
    first_due_date: iso(today),
    status: "active",
    currency: "INR",
  };
  const records = [400, 100].map((amount) =>
    row(
      "emi_loan",
      {
        ...loan,
        title: "Loan " + amount,
        payments: [{ date: iso(today), kind: "emi", amount }],
      },
      String(amount),
    ),
  );
  const result = await brief(records, ["emi-tracker"]);
  expect(result.queue.map((i) => i.title)).toEqual(["Loan 100"]);
  expect(result.agenda[0]).toMatchObject({
    title: "Loan 400",
    date: "2026-05-21",
  });
});

it("links the dashboard count to all active ideas without archived work", async () => {
  const result = await brief(
    [
      row("idea", { status: "raw" }, "a"),
      row("idea", { status: "exploring" }, "b"),
      row("idea", { status: "archived" }, "c"),
    ],
    ["ideas"],
  );
  expect(result.queue).toMatchObject([
    { count: 2, href: "/admin/ideas?view=review" },
  ]);
});

it("includes insurance deadlines and ignores archived policies", async () => {
  const result = await brief(
    [
      row("insurance_policy", { name: "Plan", firstDue: past, maturity: next }),
      row("insurance_policy", { archived: true, firstDue: today }, "two"),
    ],
    ["insurance"],
  );
  expect(result.queue).toMatchObject([
    { detail: "Premium", href: "/admin/insurance?id=one" },
  ]);
  expect(result.agenda).toMatchObject([{ detail: "Maturity", date: next }]);
});
