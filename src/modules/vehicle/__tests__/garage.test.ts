import { expect, it } from "vitest";
import { efficiency, schedule, spending, type Vehicle } from "../garage";

const vehicle: Vehicle = {
  _id: "one",
  payload: {
    name: "Roadster",
    fuel_type: "petrol",
    odometer_reading: 24000,
    odometer_unit: "km",
    service_records: [
      {
        id: "s",
        type: "repair",
        date: "2026-12-01",
        description: "Lights",
        cost: 200,
        currency: "INR",
      },
    ],
    fuel_logs: [0, 110, 240].map((odometer, i) => ({
      id: String(i),
      date: "2026-12-0" + (i + 1),
      odometer,
      quantity: 10,
      full_tank: i !== 1,
      cost: 15,
      currency: "USD",
      fuel_unit: "liters",
    })),
    documents: [],
  },
};

it("keeps currency totals independent", () => {
  expect(spending([vehicle])).toEqual([
    { currency: "INR", fuel: 0, service: 200 },
    { currency: "USD", fuel: 45, service: 0 },
  ]);
});
it("includes partial fills and accepts an initial odometer of zero", () => {
  expect(efficiency(vehicle.payload)).toMatchObject({
    average: 12,
    unit: "km/L",
  });
  expect(
    efficiency({
      ...vehicle.payload,
      fuel_logs: vehicle.payload.fuel_logs.map((f) =>
        f.full_tank ? f : { ...f, fuel_unit: "gallons" },
      ),
    }),
  ).toBeNull();
});
it("shows mileage before the scheduled date and deduplicates insurance dates", () => {
  const date = "2027-01-03T00:00:00.000Z";
  expect(
    schedule(
      {
        ...vehicle,
        payload: {
          ...vehicle.payload,
          next_service_due: date,
          next_service_odometer: 24000,
          insurance_expiry: date,
          documents: [
            { id: "i", title: "Policy", type: "insurance", expiry_date: date },
          ],
        },
      },
      "2026-12-20",
    ).map((e) => [e.detail, e.days]),
  ).toEqual([
    ["Service mileage reached", 0],
    ["Insurance", 14],
  ]);
});
