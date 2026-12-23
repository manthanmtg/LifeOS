import { describe, expect, it } from "vitest";
import {
  countdown,
  duration,
  phase,
  starter,
  stats,
  templates,
  TripSchema,
  type Trip,
  type Entry,
} from "../model";
import { itineraryText } from "../offline";

const trip: Trip = {
  title: "Spring break",
  destination: "Goa",
  cover: "coast",
  start: "2028-02-28",
  end: "2028-03-01",
  companions: "",
  notes: "private memories",
  budget: 15000,
  currency: "INR",
  entries: [],
};
const booking: Entry = {
  kind: "Booking",
  id: crypto.randomUUID(),
  title: "Train",
  category: "Train",
  reference: "ABC123",
  date: trip.start,
  end: "",
  time: "15:20",
  place: "Station",
  status: "Pending",
  cost: 100.1,
  link: "https://example.com",
  notes: "Platform 5",
};
describe("Trips", () => {
  it("uses inclusive local dates across leap days and sends completed trips to history", () => {
    expect(duration(trip)).toBe(3);
    expect(countdown(trip, "2028-02-27")).toBe("Tomorrow");
    expect(countdown(trip, "2028-02-29")).toBe("Day 2 of 3");
    expect(phase(trip, trip.end)).toBe("In progress");
    expect(phase(trip, "2028-03-02")).toBe("History");
  });
  it.each(templates)(
    "creates valid plans and packing lists even on a single day ($title)",
    (template) => {
      const entries = starter(template, trip.start, trip.start);
      const t = TripSchema.parse({ ...trip, end: trip.start, entries });
      expect(stats(t).dated).toHaveLength(template.plans.length);
      expect(stats(t).items.length).toBeGreaterThan(template.gear.length);
    },
  );
  it("rejects impossible dates, orphaned entries, duplicate IDs and unsafe booking URLs", () => {
    for (const changes of [
      { start: "2028-02-30" },
      { start: "2029-01-01" },
      { entries: [booking, booking] },
      ...[
        { date: "2028-02-27" },
        { end: "2028-02-26" },
        { end: "2028-03-02" },
        { time: "24:01" },
        { link: "javascript:alert(1)" },
        { cost: -1 },
      ].map((overrides) => ({ entries: [{ ...booking, ...overrides }] })),
    ]) {
      expect(TripSchema.safeParse({ ...trip, ...changes }).success).toBe(false);
    }
  });
  it("counts pending costs once and leaves cancellations, expenses and journal notes out of the offline plan", () => {
    const t = TripSchema.parse({
      ...trip,
      entries: [
        booking,
        {
          ...booking,
          id: crypto.randomUUID(),
          status: "Cancelled",
          reference: "VOID",
        },
        {
          kind: "Expense",
          title: "Lunch",
          category: "Food",
          date: trip.start,
          cost: 0.2,
          id: crypto.randomUUID(),
        },
      ],
    });
    expect(stats(t).total).toBe(100.3);
    const text = itineraryText(t);
    expect(text).toContain("ABC123");
    expect(text).toContain("15:20");
    expect(text).not.toMatch(/VOID|Lunch|private memories/);
  });
});
