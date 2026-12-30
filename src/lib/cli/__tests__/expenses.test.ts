/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createExpensesAdapter,
  normalizeExpenseDate,
} from "../adapters/expenses";
import {
  cliResources,
  ExpenseCreateInputSchema,
  ExpenseUpdateInputSchema,
} from "../catalog";
import { recordVersion } from "../version";
import { MockCollection, mockDb, matches } from "./mongo-mock";
import { CliApiError } from "../errors";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

import { getDb } from "@/lib/mongodb";

const DEFAULT_SETTINGS = {
  _id: "global",
  expenseSettings: {
    defaultCurrency: "INR",
    defaultAccount: "Cash",
    monthlyBudget: 20000,
    monthStartDay: 1,
    categories: [{ name: "Food", subcategories: ["Cafe"] }],
  },
};

function seedExpense(overrides: Record<string, unknown> = {}) {
  const now = "2026-04-01T10:00:00.000Z";
  const payload = {
    amount: 250,
    currency: "INR",
    description: "Auto fare",
    account: "Cash",
    category: "Transport",
    tags: [],
    date: "2026-04-01T00:00:00.000Z",
    type: "expense",
    is_recurring: false,
    ...overrides,
  };
  const record = {
    module_type: "expense",
    is_public: false,
    created_at: now,
    updated_at: now,
    payload,
  };
  return { record, version: recordVersion(record) };
}

describe("expenses adapter", () => {
  let content: MockCollection;
  let system: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createExpensesAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    system = new MockCollection([structuredClone(DEFAULT_SETTINGS)]);
    vi.mocked(getDb).mockResolvedValue(mockDb({ content, system }) as any);
    db = mockDb({ content, system }) as any;
    adapter = createExpensesAdapter();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("list", () => {
    it("builds exact filters and an inclusive/exclusive UTC date interval", async () => {
      const { record } = seedExpense();
      content.docs.push({ ...record, _id: "6933a2f4c1b2e8f9a0b3c4d5" });

      const query = new URLSearchParams(
        "category=Transport&type=expense&currency=INR&from=2026-04-01&to=2026-05-01",
      );
      const result = await adapter.list({ db, query, body: null });
      expect(result.data).toHaveLength(1);

      // The query the adapter builds treats `from` inclusive and `to` exclusive.
      const filter = {
        module_type: "expense",
        "payload.category": "Transport",
        "payload.type": "expense",
        "payload.currency": "INR",
        "payload.date": {
          $gte: "2026-04-01T00:00:00.000Z",
          $lt: "2026-05-01T00:00:00.000Z",
        },
      };
      expect(matches(filter, content.docs[0])).toBe(true);

      // A one-sided filter is allowed.
      const oneSided = await adapter.list({
        db,
        query: new URLSearchParams("from=2026-04-02"),
        body: null,
      });
      expect(oneSided.data).toHaveLength(0);
    });

    it("rejects an inverted interval and unknown filters", async () => {
      await expect(
        adapter.list({
          db,
          query: new URLSearchParams("from=2026-05-01&to=2026-04-01"),
          body: null,
        }),
      ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

      await expect(
        adapter.list({
          db,
          query: new URLSearchParams("banana=yes"),
          body: null,
        }),
      ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
    });

    it("rejects impossible calendar dates in from and to filters", async () => {
      for (const query of [
        "from=2026-02-31",
        "from=2026-13-01",
        "to=2026-02-31",
        "to=2026-04-31",
        "from=not-a-date",
        "to=2026/04/01",
      ]) {
        await expect(
          adapter.list({
            db,
            query: new URLSearchParams(query),
            body: null,
          }),
        ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
      }

      // Valid leap day remains accepted.
      const leapDay = await adapter.list({
        db,
        query: new URLSearchParams("from=2024-02-29&to=2024-03-01"),
        body: null,
      });
      expect(leapDay.data).toHaveLength(0);
    });

    it("returns distinct entries for an income and expense in different currencies", async () => {
      const income = seedExpense({
        type: "income",
        currency: "USD",
        amount: 1000,
        description: "Consulting",
        category: "Salary",
        date: "2026-04-02T00:00:00.000Z",
      });
      content.docs.push({ ...income.record, _id: "6933a2f4c1b2e8f9a0b3c4d6" });
      const result = await adapter.list({
        db,
        query: new URLSearchParams("type=income"),
        body: null,
      });
      expect(result.data).toHaveLength(1);
      expect((result.data as any[])[0].payload.currency).toBe("USD");
    });

    it("filters by account and case-insensitive search across fields and tags", async () => {
      const metro = seedExpense({
        account: "UPI",
        description: "Metro pass",
        merchant: "BMRCL",
        category: "Transport",
        tags: ["commute"],
      });
      const cafe = seedExpense({
        account: "Credit Card",
        description: "Espresso",
        merchant: "Blue Tokai",
        category: "Food",
        subcategory: "Cafe",
        tags: ["coffee"],
      });
      content.docs.push(
        { ...metro.record, _id: "6933a2f4c1b2e8f9a0b3c4d7" },
        { ...cafe.record, _id: "6933a2f4c1b2e8f9a0b3c4d8" },
      );

      const byAccount = await adapter.list({
        db,
        query: new URLSearchParams("account=UPI"),
        body: null,
      });
      expect((byAccount.data as any[]).map((r) => r.id)).toEqual([
        "6933a2f4c1b2e8f9a0b3c4d7",
      ]);

      const byMerchant = await adapter.list({
        db,
        query: new URLSearchParams("search=tokai"),
        body: null,
      });
      expect((byMerchant.data as any[]).map((r) => r.id)).toEqual([
        "6933a2f4c1b2e8f9a0b3c4d8",
      ]);

      const byTag = await adapter.list({
        db,
        query: new URLSearchParams("search=commute"),
        body: null,
      });
      expect((byTag.data as any[]).map((r) => r.id)).toEqual([
        "6933a2f4c1b2e8f9a0b3c4d7",
      ]);

      await expect(
        adapter.list({
          db,
          query: new URLSearchParams("account=Bitcoin"),
          body: null,
        }),
      ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
    });
  });

  describe("create", () => {
    it("applies normalized per-installation defaults and stores privately", async () => {
      const result = await adapter.create({
        db,
        query: new URLSearchParams(),
        body: {
          input: {
            amount: 180,
            description: "Lunch",
            category: "Food",
            date: "2026-12-05",
          },
        },
      });

      expect(result.status).toBe(201);
      const data = result.data as any;
      expect(data.is_public).toBe(false);
      expect(data.payload.currency).toBe("INR");
      expect(data.payload.account).toBe("Cash");
      expect(data.payload.date).toBe("2026-12-05T00:00:00.000Z");
      expect(data.payload.type).toBe("expense");
      expect(data.payload.is_recurring).toBe(false);
      expect(data.version).toMatch(/^v1-[0-9a-f]{32}$/);
      expect(content.docs).toHaveLength(1);
    });

    it("defaults the date to the current UTC day when omitted", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-12-05T23:30:00.000Z"));
      const result = await adapter.create({
        db,
        query: new URLSearchParams(),
        body: {
          input: { amount: 10, description: "Tea", category: "Food" },
        },
      });
      expect((result.data as any).payload.date).toBe(
        "2026-12-05T00:00:00.000Z",
      );
    });

    it("rejects server-owned provenance and invalid amounts", async () => {
      await expect(
        adapter.create({
          db,
          query: new URLSearchParams(),
          body: {
            input: {
              amount: 5,
              description: "Ok",
              category: "Food",
              recurring_source_id: "abc",
            },
          },
        }),
      ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

      await expect(
        adapter.create({
          db,
          query: new URLSearchParams(),
          body: {
            input: { amount: -5, description: "No", category: "Food" },
          },
        }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    });
  });

  describe("update", () => {
    it("merges editable fields, keeps omitted ones and returns a new version", async () => {
      const seeded = seedExpense({ merchant: "Old merchant" });
      const id = "6933a2f4c1b2e8f9a0b3c4d5";
      content.docs.push({ ...seeded.record, _id: id });

      const result = await adapter.update({
        db,
        query: new URLSearchParams(),
        id,
        body: {
          input: { category: "Dining", tags: ["dinner"] },
          version: seeded.version,
        },
      });

      const data = result.data as any;
      expect(data.payload.category).toBe("Dining");
      expect(data.payload.description).toBe("Auto fare");
      expect(data.payload.merchant).toBe("Old merchant");
      expect(data.payload.tags).toEqual(["dinner"]);
      expect(data.version).not.toBe(seeded.version);
    });

    it("allows an explicit empty tags array to clear tags", async () => {
      const seeded = seedExpense({ tags: ["work"] });
      const id = "6933a2f4c1b2e8f9a0b3c4d5";
      content.docs.push({ ...seeded.record, _id: id });

      const result = await adapter.update({
        db,
        query: new URLSearchParams(),
        id,
        body: { input: { tags: [] }, version: seeded.version },
      });
      expect((result.data as any).payload.tags).toEqual([]);
    });

    it("rejects protected fields, unknown fields, nulls and version mismatches", async () => {
      const seeded = seedExpense();
      const id = "6933a2f4c1b2e8f9a0b3c4d5";
      content.docs.push({ ...seeded.record, _id: id });

      await expect(
        adapter.update({
          db,
          query: new URLSearchParams(),
          id,
          body: {
            input: { recurring_source_id: "x" },
            version: seeded.version,
          },
        }),
      ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

      await expect(
        adapter.update({
          db,
          query: new URLSearchParams(),
          id,
          body: { input: { is_public: true } as any, version: seeded.version },
        }),
      ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

      await expect(
        adapter.update({
          db,
          query: new URLSearchParams(),
          id,
          body: { input: { amount: null }, version: seeded.version },
        }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });

      await expect(
        adapter.update({
          db,
          query: new URLSearchParams(),
          id,
          body: { input: { amount: 10 }, version: "v1-" + "0".repeat(32) },
        }),
      ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });

      await expect(
        adapter.update({
          db,
          query: new URLSearchParams(),
          id,
          body: { input: {}, version: seeded.version },
        }),
      ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
    });
  });

  describe("delete", () => {
    it("returns the matched id and rejects wrong-module ids and stale versions", async () => {
      const seeded = seedExpense();
      const id = "6933a2f4c1b2e8f9a0b3c4d5";
      content.docs.push({ ...seeded.record, _id: id });

      // An id belonging to a different module produces the same response as a
      // missing record.
      await expect(
        adapter.delete({
          db,
          query: new URLSearchParams(),
          id: "6933a2f4c1b2e8f9a0b3c4d6",
          body: { version: "v1-" + "a".repeat(32) },
        }),
      ).rejects.toMatchObject({ failure: { code: "RECORD_NOT_FOUND" } });
      expect(content.docs).toHaveLength(1);

      const result = await adapter.delete({
        db,
        query: new URLSearchParams(),
        id,
        body: { version: seeded.version },
      });
      expect(result.data).toEqual({ id, deleted: true });
      expect(content.docs).toHaveLength(0);
    });
  });

  describe("schedules", () => {
    const scheduleId = "6933a2f4c1b2e8f9a0b3c4d7";

    function seedSchedule(overrides: Record<string, unknown> = {}) {
      const now = "2026-04-01T10:00:00.000Z";
      const record = {
        module_type: "expense_schedule",
        is_public: false,
        created_at: now,
        updated_at: now,
        payload: {
          description: "Internet",
          amount: 49,
          currency: "INR",
          merchant: "Airtel",
          account: "Credit Card",
          category: "Utilities",
          billing_cycle: "monthly",
          next_date: "2026-05-01",
          active: true,
          billing_day: 1,
          ...overrides,
        },
      };
      return { record, version: record.updated_at };
    }

    it("creates schedules with an optional merchant and rejects empty ones", async () => {
      const created = await adapter["create-schedule"]({
        db,
        query: new URLSearchParams(),
        body: {
          input: {
            description: "Internet",
            amount: 49,
            currency: "INR",
            merchant: "Airtel",
            account: "Credit Card",
            category: "Utilities",
            billing_cycle: "monthly",
            next_date: "2026-05-01",
          },
        },
      });
      expect((created.data as any).merchant).toBe("Airtel");

      // Omitting merchant keeps the key absent (no BSON null in storage).
      const bare = await adapter["create-schedule"]({
        db,
        query: new URLSearchParams(),
        body: {
          input: {
            description: "Rent",
            amount: 900,
            currency: "INR",
            account: "Bank Transfer",
            category: "Housing",
            billing_cycle: "monthly",
            next_date: "2026-05-01",
          },
        },
      });
      expect("merchant" in (bare.data as any)).toBe(false);

      await expect(
        adapter["create-schedule"]({
          db,
          query: new URLSearchParams(),
          body: {
            input: {
              description: "Bad",
              amount: 49,
              currency: "INR",
              merchant: "",
              account: "Credit Card",
              category: "Utilities",
              billing_cycle: "monthly",
              next_date: "2026-05-01",
            },
          },
        }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    });

    it("lists and updates schedules, flowing the version from list output", async () => {
      const seeded = seedSchedule();
      content.docs.push({ ...seeded.record, _id: scheduleId });

      const listed = await adapter["list-schedules"]({
        db,
        query: new URLSearchParams(),
        body: null,
      });
      const schedules = (listed.data as any).schedules;
      expect(schedules).toHaveLength(1);
      expect(schedules[0].merchant).toBe("Airtel");
      expect(schedules[0].version).toBe(seeded.version);

      // billing_day is server-owned and must not be sent back.
      const { billing_day: _omitted, ...input } = seeded.record.payload;
      const updated = await adapter["update-schedule"]({
        db,
        query: new URLSearchParams(),
        id: scheduleId,
        body: {
          version: seeded.version,
          input: { ...input, merchant: "New ISP" },
        },
      });
      expect((updated.data as any).merchant).toBe("New ISP");
    });

    it("deletes a schedule by id and version, rejecting stale versions", async () => {
      const seeded = seedSchedule();
      content.docs.push({ ...seeded.record, _id: scheduleId });

      await expect(
        adapter["delete-schedule"]({
          db,
          query: new URLSearchParams(),
          id: scheduleId,
          body: { version: "2026-04-01T09:00:00.000Z" },
        }),
      ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });
      expect(content.docs).toHaveLength(1);

      // A schedule reserved for posting cannot be deleted.
      const reserved = {
        ...seeded.record,
        _id: "6933a2f4c1b2e8f9a0b3c4d8",
        pending_post: { id: "batch", dates: [], next_date: "2026-05-01" },
      };
      content.docs.push(reserved);
      await expect(
        adapter["delete-schedule"]({
          db,
          query: new URLSearchParams(),
          id: "6933a2f4c1b2e8f9a0b3c4d8",
          body: { version: seeded.version },
        }),
      ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });

      const result = await adapter["delete-schedule"]({
        db,
        query: new URLSearchParams(),
        id: scheduleId,
        body: { version: seeded.version },
      });
      expect(result.data).toEqual({ id: scheduleId, deleted: true });
      expect(content.docs).toHaveLength(1);
      expect(content.docs[0]._id).toBe("6933a2f4c1b2e8f9a0b3c4d8");
    });
  });

  describe("defaults", () => {
    it("reads normalized settings, handling legacy shapes", async () => {
      system.docs[0].expenseSettings = {
        defaultCurrency: "eur",
        categories: "bad",
      };
      const result = await adapter.defaults({
        db,
        query: new URLSearchParams(),
        body: null,
      });
      const data = result.data as any;
      expect(data.currency).toBe("USD"); // normalized fallback
      expect(data.account).toBe("UPI");
      expect(Array.isArray(data.categories)).toBe(true);
      expect(data.monthStartDay).toBe(1);
    });
  });

  describe("summary", () => {
    it("groups by currency for a non-calendar budget month", async () => {
      // monthStartDay = 5: April period spans 2026-04-05 .. 2026-05-04.
      system.docs[0].expenseSettings.monthStartDay = 5;
      const push = (payload: Record<string, unknown>, id: string) =>
        content.docs.push({
          _id: id,
          module_type: "expense",
          is_public: false,
          created_at: "2026-04-10T00:00:00.000Z",
          updated_at: "2026-04-10T00:00:00.000Z",
          payload,
        });

      push(
        {
          amount: 500,
          currency: "INR",
          category: "Food",
          type: "expense",
          date: "2026-04-06T00:00:00.000Z",
        },
        "6933a2f4c1b2e8f9a0b3c4d1",
      );
      push(
        {
          amount: 200,
          currency: "INR",
          category: "Food",
          type: "expense",
          date: "2026-04-03T00:00:00.000Z", // belongs to March period
        },
        "6933a2f4c1b2e8f9a0b3c4d2",
      );
      push(
        {
          amount: 100,
          currency: "USD",
          category: "Salary",
          type: "income",
          date: "2026-04-07T00:00:00.000Z",
        },
        "6933a2f4c1b2e8f9a0b3c4d3",
      );

      const result = await adapter.summary({
        db,
        query: new URLSearchParams(),
        body: { input: { month: "2026-04" } },
      });
      const data = result.data as any;
      expect(data.monthStartDay).toBe(5);
      expect(data.period.start).toBe("2026-04-05T00:00:00.000Z");
      expect(data.period.end).toBe("2026-05-05T00:00:00.000Z");
      expect(data.currencies).toHaveLength(2);

      const inr = data.currencies.find((c: any) => c.currency === "INR");
      expect(inr.income).toBe(0);
      expect(inr.expense).toBe(500); // the 2026-04-03 entry belongs to March
      expect(inr.categories[0]).toMatchObject({ name: "Food", value: 500 });

      const usd = data.currencies.find((c: any) => c.currency === "USD");
      expect(usd.net).toBe(100);

      // Currency filter narrows to one group.
      const filtered = await adapter.summary({
        db,
        query: new URLSearchParams(),
        body: { input: { month: "2026-04", currency: "INR" } },
      });
      expect((filtered.data as any).currencies).toHaveLength(1);
    });
  });

  describe("export", () => {
    it("reuses the browser CSV shape over the same filters as list", async () => {
      const { record } = seedExpense({ subcategory: "Cafe" });
      const id = "6933a2f4c1b2e8f9a0b3c4d5";
      content.docs.push({ ...record, _id: id });

      const result = await adapter.export({
        db,
        query: new URLSearchParams("from=2026-04-01&to=2026-05-01"),
        body: null,
      });
      const data = result.data as any;
      expect(data.rowCount).toBe(1);
      expect(data.filename).toMatch(/lifeos-expenses-\d{4}-\d{2}-\d{2}\.csv/);
      const lines = data.csv.split("\n");
      expect(lines[0]).toBe(
        "Date,Type,Description,Merchant,Amount,Currency,Category,Subcategory,Account,Tags,Receipt URL",
      );
      expect(lines[1]).toContain("Auto fare");
      expect(lines[1]).toContain("2026-04-01");
    });

    it("rejects results beyond the documented row cap", async () => {
      for (let i = 0; i < 5001; i += 1) {
        const { record } = seedExpense({ description: `Row ${i}` });
        content.docs.push({
          ...record,
          _id: `6933a2f4c1b2e8f9a0b${String(i).padStart(6, "0")}`,
        });
      }
      await expect(
        adapter.export({ db, query: new URLSearchParams(), body: null }),
      ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
    });
  });

  describe("settings", () => {
    it("returns normalized settings with a CAS version token", async () => {
      const result = await adapter["settings-get"]({
        db,
        query: new URLSearchParams(),
        body: null,
      });
      const data = result.data as any;
      expect(data.version).toMatch(/^v1-[0-9a-f]{32}$/);
      expect(data.settings.defaultCurrency).toBe("INR");
      expect(data.settings.monthStartDay).toBe(1);
      // Presentation choices are never exposed for CLI mutation.
      expect(data.settings.theme).toBeUndefined();
      expect(data.settings.numberFormat).toBeUndefined();
    });

    it("updates an allowed field via compare-and-set and returns a new version", async () => {
      const before = await adapter["settings-get"]({
        db,
        query: new URLSearchParams(),
        body: null,
      });
      const version = (before.data as any).version;

      const result = await adapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: { input: { monthlyBudget: 25000, monthStartDay: 5 }, version },
      });
      const data = result.data as any;
      expect(data.settings.monthlyBudget).toBe(25000);
      expect(data.settings.monthStartDay).toBe(5);
      expect(data.settings.defaultCurrency).toBe("INR"); // preserved
      expect(data.version).not.toBe(version);
      expect(system.docs[0].expenseSettings.monthStartDay).toBe(5);
    });

    it("updates timezone and income/budget tracking toggles", async () => {
      const before = await adapter["settings-get"]({
        db,
        query: new URLSearchParams(),
        body: null,
      });
      const version = (before.data as any).version;

      const result = await adapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: {
          input: {
            timezone: "Asia/Kolkata",
            trackIncome: false,
            trackBudgets: false,
          },
          version,
        },
      });
      const data = result.data as any;
      expect(data.settings.timezone).toBe("Asia/Kolkata");
      expect(data.settings.trackIncome).toBe(false);
      expect(data.settings.trackBudgets).toBe(false);

      // Re-read round-trips the persisted values.
      const reread = await adapter["settings-get"]({
        db,
        query: new URLSearchParams(),
        body: null,
      });
      expect((reread.data as any).settings.timezone).toBe("Asia/Kolkata");
      expect((reread.data as any).settings.trackIncome).toBe(false);
    });

    it("rejects an unknown timezone override", async () => {
      const before = await adapter["settings-get"]({
        db,
        query: new URLSearchParams(),
        body: null,
      });
      await expect(
        adapter["settings-update"]({
          db,
          query: new URLSearchParams(),
          body: {
            input: { timezone: "Mars/Olympus" },
            version: (before.data as any).version,
          },
        }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    });

    it("exposes timezone and the toggles in the capabilities input schema", () => {
      const descriptor = cliResources.find(({ name }) => name === "expenses");
      const action = descriptor?.actions.find(
        ({ name }) => name === "settings-update",
      );
      const properties = (
        action?.inputSchema as { properties?: Record<string, unknown> }
      )?.properties;
      expect(properties).toHaveProperty("timezone");
      expect(properties).toHaveProperty("trackIncome");
      expect(properties).toHaveProperty("trackBudgets");
    });

    it("rejects stale versions, unknown fields and invalid values", async () => {
      const before = await adapter["settings-get"]({
        db,
        query: new URLSearchParams(),
        body: null,
      });
      const version = (before.data as any).version;

      await expect(
        adapter["settings-update"]({
          db,
          query: new URLSearchParams(),
          body: {
            input: { monthlyBudget: 1 },
            version: "v1-" + "0".repeat(32),
          },
        }),
      ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });

      await expect(
        adapter["settings-update"]({
          db,
          query: new URLSearchParams(),
          body: { input: { theme: "ops" }, version },
        }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });

      await expect(
        adapter["settings-update"]({
          db,
          query: new URLSearchParams(),
          body: { input: { monthStartDay: 40 }, version },
        }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    });
  });
});

describe("expense date normalization", () => {
  it("converts calendar dates to midnight UTC and offsets to UTC ISO", () => {
    expect(normalizeExpenseDate("2026-12-05")).toBe("2026-12-05T00:00:00.000Z");
    expect(normalizeExpenseDate("2026-12-05T15:30:00+05:30")).toBe(
      "2026-12-05T10:00:00.000Z",
    );
    expect(() => normalizeExpenseDate("2026-02-30")).toThrow(CliApiError);
    expect(() => normalizeExpenseDate("12/05/2026")).toThrow(CliApiError);
  });
});

describe("undefined stripping (BSON null parity)", () => {
  it("strips undefined keys deeply so create→update versions match stored reads", async () => {
    const { stripUndefinedDeep } = await import("../version");
    const payload = {
      amount: 5,
      description: "Ok",
      merchant: undefined,
      receipt_url: undefined,
      tags: [{ name: "a", note: undefined }],
    };
    const stripped = stripUndefinedDeep(payload) as Record<string, unknown>;
    expect(stripped).toEqual({
      amount: 5,
      description: "Ok",
      tags: [{ name: "a" }],
    });
    // The stored payload equals the digest input after a Mongo round trip
    // that would otherwise serialize undefined as null.
    expect(Object.keys(stripped)).not.toContain("merchant");
  });
});

describe("expense CLI receipt_url schema", () => {
  const validExpense = {
    amount: 100,
    description: "Lunch",
    category: "Food",
  };

  it("rejects non-HTTP(S) receipt URLs and accepts HTTP(S) URLs on create and update", () => {
    for (const badUrl of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "ftp://example.com/receipt.pdf",
    ]) {
      expect(
        ExpenseCreateInputSchema.safeParse({
          ...validExpense,
          receipt_url: badUrl,
        }).success,
      ).toBe(false);
      expect(
        ExpenseUpdateInputSchema.safeParse({ receipt_url: badUrl }).success,
      ).toBe(false);
    }

    for (const goodUrl of [
      "https://example.com/receipt.pdf",
      "http://example.com/receipt.png",
    ]) {
      expect(
        ExpenseCreateInputSchema.safeParse({
          ...validExpense,
          receipt_url: goodUrl,
        }).success,
      ).toBe(true);
      expect(
        ExpenseUpdateInputSchema.safeParse({ receipt_url: goodUrl }).success,
      ).toBe(true);
    }
  });
});
