import { describe, expect, it } from "vitest";
import type { NotificationSourceContext, SourceRoute } from "../../contracts";
import type { SourceId } from "../../catalog";
import { agendaSources, healthAgendaSource } from "../agenda";

const day = "2026-07-30";
const timestamp = "2026-07-29T21:00:00.000Z"; // July 30 in Kolkata
const iso = (date: string) => date + "T00:00:00.000Z";

function fixture(
  id: SourceId,
  payloads: unknown[],
  route: SourceRoute = { enabled: true, offsets_days: [0] },
) {
  const records = payloads.map((payload, index) => ({
    _id: String(index),
    module_type: id,
    payload,
    created_at: iso("2026-06-01"),
    updated_at: timestamp,
  }));
  const context: NotificationSourceContext = {
    db: {
      collection: () => ({
        find: ({ module_type }: { module_type: string }) => ({
          toArray: async () =>
            records.filter((row) => row.module_type === module_type),
        }),
      }),
    } as never,
    systemConfig: {
      _id: "global",
      site_title: "",
      active_theme: "",
      bio: "",
      moduleRegistry: {},
    },
    settings: {
      enabled: true,
      timezone: "Asia/Kolkata",
      deliveryHour: 9,
      catchUpHours: 36,
      routes: { [id]: route },
    },
    now: new Date("2026-07-30T04:00:00Z"),
  };
  const source = [...agendaSources, healthAgendaSource].find(
    (source) => source.moduleType === id,
  )!;
  return {
    collect: () => source.collectCandidates(context),
    summary: () => source.getActivationSummary(context),
    context,
  };
}

describe("agenda collectors", () => {
  it("deduplicates insurance and emissions copies and emits each distinct dated obligation", async () => {
    const vehicle = fixture("vehicle", [
      {
        name: "City",
        insurance_expiry: iso(day),
        pollution_certificate_expiry: iso(day),
        next_service_due: iso(day),
        documents: ["insurance", "pollution", "license"].map((type) => ({
          type,
          id: type,
          title: type,
          expiry_date: iso(day),
        })),
      },
    ]);
    const { candidates } = await vehicle.collect();
    expect(candidates.map((c) => c.source.event).sort()).toEqual([
      "document_expiry:license",
      "emissions_expiry",
      "insurance_expiry",
      "service_due",
    ]);
    expect((await vehicle.summary()).eligible_count).toBe(4);
  });

  it("anchors reached mileage to the update instant and supersedes a future service date", async () => {
    const vehicle = fixture(
      "vehicle",
      [
        {
          name: "City",
          odometer_reading: 15001,
          next_service_odometer: 15000,
          next_service_due: iso("2026-09-01"),
        },
        { name: "Scooter", odometer_reading: 50, next_service_odometer: 100 },
      ],
      { enabled: true, offsets_days: [3, 1] },
    );
    expect((await vehicle.collect()).candidates).toMatchObject([
      {
        source: { event: "service_odometer:15000", event_date: day },
        scheduled_date: day,
        scheduled_at: timestamp,
        offset_days: 0,
      },
    ]);
  });

  it("uses the next unpaid EMI, including a partial payment and a single final installment alert", async () => {
    const loan = {
      title: "Laptop",
      annual_interest_rate: 0,
      principal: 2000,
      monthly_emi: 1000,
      tenure_months: 2,
      start_date: iso("2026-07-29"),
      due_day_of_month: 1,
    };
    const payment = { kind: "emi", date: iso("2026-08-01"), amount: 500 };
    const emi = fixture(
      "emi_loan",
      [
        { ...loan, payments: [payment] },
        { ...loan, payments: [payment, payment] },
        { ...loan, status: "closed" },
        { ...loan, status: "archived" },
        { ...loan, start_date: iso("2025-01-01") },
      ],
      { enabled: true, offsets_days: [2] },
    );
    expect((await emi.collect()).candidates).toMatchObject([
      {
        source: {
          document_id: "0",
          event: "installment_due:1",
          event_date: "2026-08-01",
        },
        scheduled_date: day,
      },
      {
        source: {
          document_id: "1",
          event: "loan_completion",
          event_date: "2026-09-01",
        },
        scheduled_date: "2026-08-30",
      },
    ]);
  });

  it("keeps outstanding dated loans only and never selects a borrower destination", async () => {
    const loan = {
      borrower_name: "Lee",
      borrower_id: "a".repeat(24),
      lent_on: "2026-05-01",
      principal: 10000,
      repayments: [],
      due_on: day,
    };
    const payment = {
      id: "ee152dc7-07d3-47df-ac26-c2f563b5d330",
      amount: 10000,
      paid_on: day,
    };
    const lending = fixture("lending_loan", [
      loan,
      { ...loan, repayments: [payment] },
      { ...loan, due_on: undefined },
      {
        ...loan,
        due_on: "2026-07-29",
        repayments: [{ ...payment, amount: 500 }],
      },
    ]);
    const { candidates } = await lending.collect();
    expect(candidates.map((c) => c.source.event)).toEqual([
      "repayment_due",
      "repayment_overdue",
    ]);
    expect(candidates.every((c) => !c.channel_ids)).toBe(true);
    expect(candidates[1].scheduled_date).toBe(day);
    lending.context.now = new Date("2026-07-31T04:00:00Z");
    expect((await lending.collect()).candidates[1].source).toEqual(
      candidates[1].source,
    );
  });

  it("requires separate health opt-ins and excludes ended courses, historical visits and vaccinations", async () => {
    const med = { id: "a", name: "A", refill_date: iso(day) };
    const profile = {
      name: "Lee",
      medications: [
        med,
        { ...med, id: "b", end_date: iso("2026-07-29") },
        { ...med, id: "c", status: "completed" },
      ],
      visits: [
        { id: "past", date: iso("2026-07-29") },
        { id: "next", date: iso(day) },
      ],
      vaccinations: [
        {
          id: "v",
          name: "V",
          date_administered: iso("2026-01-01"),
          next_due: iso(day),
        },
      ],
    };
    const disabled = fixture("health_profile", [profile]);
    expect((await disabled.collect()).candidates).toEqual([]);
    expect((await disabled.summary()).eligible_count).toBe(0);
    const health = fixture("health_profile", [profile], {
      enabled: true,
      offsets_days: [1, 0],
      events: { refill: { enabled: true } },
    });
    expect((await health.summary()).eligible_count).toBe(1);
    expect(
      (await health.collect()).candidates.map((c) => c.source.event),
    ).toEqual(["refill:a", "refill:a"]);
    const visits = fixture("health_profile", [profile], {
      enabled: true,
      offsets_days: [0],
      events: { appointment: { enabled: true } },
    });
    expect((await visits.collect()).candidates).toMatchObject([
      { source: { event: "appointment:next" } },
    ]);
  });

  it("preserves date inputs and localizes capture timestamps, suppressing completed or unscheduled tasks", async () => {
    const todo = fixture(
      "todo",
      [
        { title: "Date", due_date: iso(day) },
        { title: "Instant", due_date: timestamp },
        { title: "Older", due_date: iso("2026-07-29") },
        { title: "Done", due_date: iso(day), completed: true },
        { title: "Undated" },
        { title: "Bad", due_date: "2026-02-30T00:00:00.000Z" },
      ],
      { enabled: true, offsets_days: [3, 0] },
    );
    const { candidates, items_skipped } = await todo.collect();
    expect(items_skipped).toBe(1);
    expect(candidates.map((c) => [c.source.event, c.scheduled_date])).toEqual([
      ["task_due", "2026-07-27"],
      ["task_due", day],
      ["task_due", "2026-07-27"],
      ["task_due", day],
      ["task_overdue", day],
    ]);
    expect((await todo.summary()).eligible_count).toBe(3);
  });

  it("selects a single Compass signal per task and ignores completed work", async () => {
    const task = { title: "Prepare", target_date: iso(day) };
    const compass = fixture("compass_task", [
      task,
      { ...task, priority: "p1" },
      { title: "Review", status: "review" },
      { ...task, status: "done", priority: "p1" },
      { title: "Undated" },
    ]);
    expect((await compass.collect()).candidates).toMatchObject([
      { source: { event: "task_due" } },
      { source: { event: "critical_deadline" } },
      { source: { event: "review", event_date: day }, scheduled_at: timestamp },
    ]);
  });
});

it("schedules insurance deadlines without leaking policy details", async () => {
  const { collect } = fixture("insurance_policy", [
    {
      notify: true,
      name: "Sensitive",
      number: "123456",
      firstDue: day,
      expiry: "2026-08-01",
      claims: [{ status: "Submitted", followUp: "2026-08-02" }],
    },
  ]);
  const { candidates } = await collect();
  expect(candidates.map((c) => c.source.event)).toEqual([
    "premium",
    "expiry",
    "claim_follow_up",
  ]);
  expect(JSON.stringify(candidates)).not.toMatch(/Sensitive|123456/);
});

it("routes year-based life plan events without exposing projected payouts", async () => {
  const terms = {
    termType: "Income",
    start: "2015-07-30",
    payingYears: 5,
    waitingYears: 6,
    payoutAmount: 54321,
    notify: true,
  };
  const { collect } = fixture("insurance_policy", [
    terms,
    { ...terms, start: "2021-07-30" },
    {
      ...terms,
      termType: "Maturity",
      start: "2021-07-30",
      payingYears: 15,
      payoutEvery: 5,
    },
  ]);
  const { candidates } = await collect();
  expect(
    candidates
      .filter((c) => c.source.event_date === day)
      .map((c) => c.source.event)
      .sort(),
  ).toEqual(["income", "money_back", "waiting"]);
  expect(JSON.stringify(candidates)).not.toContain("54321");
});
