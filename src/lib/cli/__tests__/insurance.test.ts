// @vitest-environment node
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { createInsuranceAdapter } from "../adapters/insurance";
import { MockCollection, mockDb } from "./mongo-mock";

const api = createInsuranceAdapter();
const policy = {
  name: "Family",
  insurer: "Example",
  category: "Health",
  firstDue: "2024-01-31",
  premium: 100.25,
  frequency: "Monthly",
  cover: 50000,
  expiry: "2026-12-31",
  maturity: "2027-01-01",
  notify: true,
};
const asOf = "2024-03-15";
function setup() {
  const db = mockDb({
    system: new MockCollection([{ _id: "global" }]),
  }) as unknown as Db;
  return (
    input: Record<string, unknown> = {},
    record?: { id: string; version: string },
    query = "",
  ) => ({
    db,
    query: new URLSearchParams(query),
    id: record?.id,
    body: { input, version: record?.version },
  });
}
describe("insurance CLI", () => {
  it("tracks payment history, preserving the schedule anchor and existing fields", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    const b = (
      await api["record-payment"](
        ctx({ paid: "2024-01-30", reference: "first" }, a),
      )
    ).data;
    await expect(
      api["record-payment"](ctx({ due: "2024-01-31" }, b)),
    ).rejects.toThrow();
    await expect(api.update(ctx({ currency: "USD" }, b))).rejects.toThrow(
      /locked/,
    );
    const c = (await api["record-payment"](ctx({ paid: "2024-02-27" }, b)))
      .data;
    expect((await api.payments(ctx({}, c))).data).toMatchObject([
      { index: 1, due: "2024-02-29", amount: 100.25 },
      { index: 0, reference: "first" },
    ]);
    const d = (await api["update-payment"](ctx({ index: 0, amount: 90 }, c)))
      .data;
    expect((await api.payments(ctx({ to: "2024-01-30" }))).data).toMatchObject([
      { index: 0, amount: 90, reference: "first" },
    ]);
    expect(
      (await api.schedule(ctx({ asOf, kind: "Premium" }))).data,
    ).toMatchObject([{ date: "2024-03-31", overdue: false }]);
    await expect(api["delete-payment"](ctx({ index: 0 }, c))).rejects.toThrow(
      /changed/,
    );
    await api["delete-payment"](ctx({ index: 0 }, d));
    expect(
      (await api.schedule(ctx({ asOf, kind: "Premium" }))).data,
    ).toMatchObject([{ date: "2024-01-31", overdue: true }]);
  });
  it("tracks claim stages, follow-ups, partial receipts and removal without resetting other fields", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    const b = (
      await api["add-claim"](
        ctx(
          {
            date: "2024-01-02",
            title: "Exam",
            amount: 800,
            received: 10,
            followUp: "2024-02-01",
            notes: "Keep",
          },
          a,
        ),
      )
    ).data;
    const c = (
      await api["update-claim"](ctx({ index: 0, status: "In review" }, b))
    ).data;
    expect((await api.claims(ctx({ status: "Open" }))).data).toMatchObject([
      {
        notes: "Keep",
        received: 10,
        status: "In review",
        version: c.version,
        index: 0,
      },
    ]);
    expect(
      (await api.schedule(ctx({ asOf, kind: "Follow-up" }))).data,
    ).toMatchObject([{ title: "Exam", date: "2024-02-01", overdue: true }]);
    await expect(
      api["update-claim"](ctx({ index: 0, received: 801 }, c)),
    ).rejects.toThrow();
    await expect(api["update-claim"](ctx({ index: 0 }, c))).rejects.toThrow();
    const d = (
      await api["update-claim"](
        ctx({ index: 0, received: 750, status: "Settled" }, c),
      )
    ).data;
    expect((await api.claims(ctx({ status: "Open" }))).data).toEqual([]);
    expect((await api.schedule(ctx({ asOf, kind: "Follow-up" }))).data).toEqual(
      [],
    );
    expect((await api.summary(ctx({ asOf }))).data.currencies[0]).toMatchObject(
      { claimed: 800, received: 750 },
    );
    await api["delete-claim"](ctx({ index: 0 }, d));
    expect((await api.claims(ctx())).data).toEqual([]);
  });
  it("validates allocations, searches nominees and keeps archived policies out of active totals and dates", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    await api.create(
      ctx({ ...policy, currency: "USD", category: "Life", cover: 500 }),
    );
    await expect(
      api["set-nominees"](ctx({ nominees: [{ name: "Jo", share: 90 }] }, a)),
    ).rejects.toThrow();
    const b = (
      await api["set-nominees"](
        ctx(
          {
            nominees: [
              { name: "Jo", share: 60 },
              { name: "Sam", share: 40 },
            ],
          },
          a,
        ),
      )
    ).data;
    expect((await api.nominees(ctx({ search: "JO" }))).data).toMatchObject([
      { name: "Jo", share: 60 },
    ]);
    expect(
      (
        await api.list(
          ctx(
            {},
            undefined,
            "search=jo&status=Active&category=Health&notify=true&currency=INR&asOf=" +
              asOf,
          ),
        )
      ).data,
    ).toMatchObject([{ id: a.id, status: "Active", annualPremium: 1203 }]);
    const c = (await api.archive(ctx({}, b))).data;
    expect((await api.summary(ctx({ asOf }))).data).toMatchObject({
      policies: 2,
      active: 1,
      currencies: [
        { currency: "INR", cover: 0, annualPremium: 0 },
        { currency: "USD", cover: 500 },
      ],
    });
    expect((await api.schedule(ctx({ asOf }, c))).data).toEqual([]);
    const d = (await api.restore(ctx({}, c))).data;
    expect((await api.summary(ctx({ asOf }, d))).data).toMatchObject({
      active: 1,
      overdue: 1,
    });
    await api["set-nominees"](ctx({ nominees: [] }, d));
    expect((await api.nominees(ctx())).data).toEqual([]);
  });
  it("paginates by entry, binds cursors to filters, and rejects changed anchors", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    const first = await api.schedule(ctx({ asOf, limit: 1 }));
    expect(first.data[0].kind).toBe("Premium");
    const cursor = first.nextCursor;
    expect(cursor).toBeTruthy();
    const second = await api.schedule(ctx({ asOf, cursor }));
    expect(second.data.map((e) => e.kind)).toEqual(["Expiry", "Maturity"]);
    expect(second.nextCursor).toBeNull();
    await expect(
      api.schedule(ctx({ asOf, cursor, kind: "Expiry" })),
    ).rejects.toThrow();
    await api.archive(ctx({}, a));
    await expect(api.schedule(ctx({ asOf, cursor }))).rejects.toThrow();
  });
  it("rejects invalid filters, dates, missing schedules, bad indexes and unrecognized fields", async () => {
    const ctx = setup();
    const a = (await api.create(ctx({ ...policy, firstDue: "" }))).data;
    await expect(
      api.list(ctx({}, undefined, "category=Invalid")),
    ).rejects.toThrow();
    await expect(
      api.schedule(ctx({ from: "2026-05-13", to: "2026-01-01" })),
    ).rejects.toThrow();
    await expect(api["record-payment"](ctx({}, a))).rejects.toThrow(
      /scheduled/,
    );
    await expect(
      api["record-payment"](ctx({ due: asOf, paid: "2999-05-01" }, a)),
    ).rejects.toThrow(/future/);
    await expect(api["delete-claim"](ctx({ index: 0 }, a))).rejects.toThrow(
      /range/,
    );
    await expect(api.update(ctx({ is_public: true }, a))).rejects.toThrow();
    await expect(api.destinations(ctx({ event: "invalid" }))).rejects.toThrow();
    expect(
      (await api.destinations(ctx({ event: "maturity" }))).data,
    ).toMatchObject({ event: "maturity", channels: [] });
  });
});

it("creates from LIC terms, filters the waiting phase and recalculates after edits", async () => {
  const ctx = setup();
  const create = {
    name: "Labh",
    category: "Life",
    insurer: "LIC",
    start: "2015-01-31",
    premium: 12000,
    licPlan: "labh-16",
    priorPayments: 10,
  };
  const { data: a } = await api.create(ctx(create));
  expect(a.payload).toMatchObject({
    termType: "Maturity",
    payingYears: 10,
    waitingYears: 6,
    maturity: "2031-01-31",
    payUntil: "2024-01-31",
  });
  expect(a.payload).not.toHaveProperty("licPlan");
  const asOf = "2026-01-01";
  expect(
    (await api.list(ctx({}, undefined, "phase=Waiting&asOf=" + asOf))).data,
  ).toHaveLength(1);
  expect((await api.timeline(ctx({ asOf }, a))).data).toMatchObject({
    phase: "Waiting",
    remainingPayments: 0,
  });
  await expect(api["record-payment"](ctx({}, a))).rejects.toThrow();
  await expect(
    api.update(ctx({ maturity: "2050-01-01" }, a)),
  ).rejects.toThrow();
  const { data: b } = await api.update(ctx({ waitingYears: 7 }, a));
  expect(b.payload).toMatchObject({ maturity: "2032-01-31", premium: 12000 });
  const { data: c } = await api.update(
    ctx({ licPlan: "utsav-10", payoutAmount: 20000 }, b),
  );
  expect(
    (await api.schedule(ctx({ kind: "Income", asOf }, c))).data,
  ).toMatchObject([{ date: "2028-01-31", amount: 20000 }]);
  const { data: d } = await api.update(ctx({ termType: "Manual" }, c));
  await expect(api.timeline(ctx({}, d))).rejects.toThrow(/year-based/);
  await expect(
    api.create(ctx({ ...create, payingYears: 4 })),
  ).rejects.toThrow();
  await expect(
    api.create(ctx({ ...create, licPlan: "unknown" })),
  ).rejects.toThrow();
});
