import { describe, expect, it } from "vitest";
import { WarrantyItemSchema } from "@/lib/schemas";
import { inventory } from "../inventory";

const today = "2026-12-20";
const plan = (end_date: string) => ({
  id: crypto.randomUUID(),
  label: "Manufacturer",
  start_date: "2026-01-01",
  end_date,
});
const item = (overrides: object) => ({
  _id: crypto.randomUUID(),
  payload: WarrantyItemSchema.parse({
    name: "Laptop",
    warranty_key: crypto.randomUUID(),
    revision: 1,
    ...overrides,
  }),
});

describe("Warranty overview", () => {
  it("counts owned products once while sorting current plans, including the last covered day", () => {
    const data = inventory(
      [
        item({
          coverages: [plan("2027-02-15"), plan("2026-12-19"), plan(today)],
        }),
        item({ coverages: [plan("2027-01-19")] }),
      ],
      today,
    );
    expect(data).toMatchObject({
      owned: 2,
      covered: 2,
      expired: 0,
      missing: 0,
    });
    expect(data.rows.map((r) => r.status)).toEqual(["expiring", "expiring"]);
    expect(data.rows[0].coverage?.end_date).toBe(today);
    expect(data.expiries.map((e) => e.remaining)).toEqual([0, 30, 57]);
  });
  it("distinguishes actual cover from reminder eligibility and ignores disposed products", () => {
    const current = plan("2026-12-27");
    const data = inventory(
      [
        item({ coverages: [{ ...current, reminder_enabled: false }] }),
        item({
          coverages: [{ ...current, archived: true }, plan("2026-12-15")],
        }),
        item({ coverages: [{ ...current, start_date: undefined }] }),
        item({ coverages: [{ ...current, start_date: "2026-12-21" }] }),
        item({ coverages: [current], ownership_status: "sold" }),
        item({ coverages: [current], ownership_status: "retired" }),
        item({ coverages: [current], archived: true }),
      ],
      today,
    );
    expect(data).toMatchObject({
      owned: 4,
      covered: 1,
      expired: 1,
      missing: 1,
      expiries: [],
    });
    expect(data.rows.map((r) => r.status)).toEqual([
      "expiring",
      "expired",
      "unknown",
      "upcoming",
      "sold",
      "retired",
    ]);
  });
});
