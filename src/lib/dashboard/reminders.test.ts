import { describe, expect, it } from "vitest";
import {
  dueDay,
  healthDates,
  healthWindow,
  refillDay,
  vaccinationDay,
  vehicleDates,
} from "./reminders";

describe("dueDay", () => {
  it("accepts calendar date keys and ISO datetimes without shifting the day", () => {
    expect(dueDay("2026-04-20")).toBe("2026-04-20");
    expect(dueDay("2026-04-20T00:00:00Z")).toBe("2026-04-20");
    expect(dueDay("2026-04-20T23:59:59+05:30")).toBe("2026-04-20");
    expect(dueDay("2024-02-29")).toBe("2024-02-29");
  });

  it("rejects missing, malformed, or impossible calendar dates", () => {
    expect(dueDay(undefined)).toBeUndefined();
    expect(dueDay("")).toBeUndefined();
    expect(dueDay("2026/04/20")).toBeUndefined();
    expect(dueDay("2026-04-20 12:00:00")).toBeUndefined();
    expect(dueDay("2026-04-20T99:00:00Z")).toBeUndefined();
    expect(dueDay("2025-02-29")).toBeUndefined();
    expect(dueDay("2026-02-30")).toBeUndefined();
  });
});

describe("refillDay", () => {
  it("returns refill dates only for active medications within their end date", () => {
    expect(
      refillDay({ status: "active", refill_date: "2026-05-01" }, "2026-04-20"),
    ).toBe("2026-05-01");
    expect(
      refillDay(
        {
          status: "active",
          refill_date: "2026-05-01",
          end_date: "2026-05-01",
        },
        "2026-05-01",
      ),
    ).toBe("2026-05-01");
    expect(
      refillDay(
        {
          status: "active",
          refill_date: "2026-05-01",
          end_date: "invalid-date",
        },
        "2026-04-20",
      ),
    ).toBe("2026-05-01");
  });

  it("excludes inactive medications, invalid refill dates, and past end dates", () => {
    expect(
      refillDay({ status: "paused", refill_date: "2026-05-01" }, "2026-04-20"),
    ).toBeUndefined();
    expect(
      refillDay({ status: "active", refill_date: "2026-02-30" }, "2026-04-20"),
    ).toBeUndefined();
    expect(
      refillDay(
        {
          status: "active",
          refill_date: "2026-05-01",
          end_date: "2026-04-30",
        },
        "2026-04-20",
      ),
    ).toBeUndefined();
    expect(
      refillDay(
        {
          status: "active",
          refill_date: "2026-04-25",
          end_date: "2026-04-30",
        },
        "2026-05-01",
      ),
    ).toBeUndefined();
  });
});

describe("vaccinationDay", () => {
  it("respects reminder_enabled and validates next_due", () => {
    expect(vaccinationDay({ next_due: "2026-06-15" })).toBe("2026-06-15");
    expect(
      vaccinationDay({ next_due: "2026-06-15", reminder_enabled: true }),
    ).toBe("2026-06-15");
    expect(
      vaccinationDay({ next_due: "2026-06-15", reminder_enabled: false }),
    ).toBeUndefined();
    expect(vaccinationDay({ next_due: "bad-date" })).toBeUndefined();
  });
});

describe("healthWindow", () => {
  it("defaults to 30 days and uses the largest valid integer offset up to 3650", () => {
    expect(healthWindow()).toBe(30);
    expect(healthWindow([])).toBe(30);
    expect(healthWindow([7, 14, 30])).toBe(30);
    expect(healthWindow([14, 90, 45])).toBe(90);
    expect(healthWindow([3650])).toBe(3650);
    expect(
      healthWindow([45.5, 4000, Number.NaN, Number.POSITIVE_INFINITY]),
    ).toBe(30);
  });
});

describe("healthDates", () => {
  it("returns an empty list for an empty health payload", () => {
    expect(healthDates({}, "2026-04-20")).toEqual([]);
  });

  it("maps active medication refills with a 30-day attention threshold and fallbacks", () => {
    expect(
      healthDates(
        {
          medications: [
            {
              id: "m1",
              name: "Vitamin D",
              status: "active",
              refill_date: "2026-05-20",
            },
            {
              status: "active",
              refill_date: "2026-05-21",
            },
            {
              id: "m3",
              name: "Old Med",
              status: "stopped",
              refill_date: "2026-04-21",
            },
          ],
        },
        "2026-04-20",
      ),
    ).toEqual([
      {
        key: "med:m1",
        title: "Vitamin D",
        detail: "Refill",
        date: "2026-05-20",
        tab: "medications",
        attention: true,
      },
      {
        key: "med:1",
        title: "Medication",
        detail: "Refill",
        date: "2026-05-21",
        tab: "medications",
        attention: false,
      },
    ]);
  });

  it("maps enabled vaccinations with dose labels and custom reminder offsets", () => {
    expect(
      healthDates(
        {
          vaccinations: [
            {
              id: "v1",
              name: "Tetanus",
              dose_label: "Booster",
              next_due: "2026-06-15",
              reminder_offsets_days: [60],
            },
            {
              next_due: "2026-06-15",
            },
            {
              id: "v3",
              name: "Flu",
              next_due: "2026-04-22",
              reminder_enabled: false,
            },
          ],
        },
        "2026-04-20",
      ),
    ).toEqual([
      {
        key: "vac:v1",
        title: "Tetanus · Booster",
        detail: "Vaccination",
        date: "2026-06-15",
        tab: "vaccinations",
        attention: true,
      },
      {
        key: "vac:1",
        title: "Vaccine",
        detail: "Vaccination",
        date: "2026-06-15",
        tab: "vaccinations",
        attention: false,
      },
    ]);
  });

  it("skips past visits, formats visit types, and flags only today's visits", () => {
    expect(
      healthDates(
        {
          visits: [
            { id: "past", type: "annual_exam", date: "2026-04-19" },
            { id: "now", type: "dental_check", date: "2026-04-20" },
            { date: "2026-05-05" },
          ],
        },
        "2026-04-20",
      ),
    ).toEqual([
      {
        key: "visit:now",
        title: "Dental check",
        detail: "Visit",
        date: "2026-04-20",
        tab: "visits",
        attention: true,
      },
      {
        key: "visit:2",
        title: "Health visit",
        detail: "Visit",
        date: "2026-05-05",
        tab: "visits",
        attention: false,
      },
    ]);
  });
});

describe("vehicleDates", () => {
  it("returns an empty list when no vehicle dates or mileage thresholds are set", () => {
    expect(vehicleDates({}, "2026-04-20")).toEqual([]);
  });

  it("handles service date and mileage-due combinations", () => {
    expect(
      vehicleDates(
        { next_service_due: "2026-05-10", next_service_odometer: 50000 },
        "2026-04-20",
      ),
    ).toEqual([
      { key: "service:50000", detail: "Service", date: "2026-05-10" },
    ]);

    expect(
      vehicleDates(
        {
          odometer_reading: 50000,
          next_service_odometer: 50000,
          next_service_due: "2026-05-10",
        },
        "2026-04-20",
      ),
    ).toEqual([
      {
        key: "service:50000",
        detail: "Service mileage reached",
        date: undefined,
      },
    ]);

    expect(
      vehicleDates(
        {
          odometer_reading: 51000,
          next_service_odometer: 50000,
          next_service_due: "2026-04-20",
        },
        "2026-04-20",
      ),
    ).toEqual([
      {
        key: "service:50000",
        detail: "Service mileage reached",
        date: "2026-04-20",
      },
    ]);
  });

  it("includes insurance, pollution, and non-duplicate valid document expiries", () => {
    expect(
      vehicleDates(
        {
          insurance_expiry: "2026-07-01",
          pollution_certificate_expiry: "2026-08-01",
          documents: [
            {
              id: "dup-ins",
              type: "insurance",
              title: "Policy",
              expiry_date: "2026-07-01",
            },
            {
              id: "dup-pol",
              type: "pollution",
              title: "PUC",
              expiry_date: "2026-08-01",
            },
            {
              id: "new-ins",
              type: "insurance",
              title: "Renewal policy",
              expiry_date: "2027-07-01",
            },
            {
              expiry_date: "2026-09-15",
            },
            {
              id: "bad",
              type: "other",
              title: "Invalid",
              expiry_date: "not-a-date",
            },
          ],
        },
        "2026-04-20",
      ),
    ).toEqual([
      { key: "insurance", detail: "Insurance", date: "2026-07-01" },
      { key: "pollution", detail: "Emissions certificate", date: "2026-08-01" },
      { key: "document:new-ins", detail: "Renewal policy", date: "2027-07-01" },
      { key: "document:3", detail: "Document expiry", date: "2026-09-15" },
    ]);
  });
});
