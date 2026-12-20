import type { z } from "zod";
import type { VehicleSchema } from "@/lib/schemas";
import { distance } from "@/lib/dashboard/period";
import { dueDay, vehicleDates } from "@/lib/dashboard/reminders";

export type Payload = z.infer<typeof VehicleSchema>;
export type Vehicle = { _id: string; payload: Payload };
export type Service = Payload["service_records"][number];
export type Fill = Payload["fuel_logs"][number];
export type DocumentRecord = Payload["documents"][number];
export type Section = "service_records" | "fuel_logs" | "documents";
export type Editor =
  | { kind: "vehicle"; vehicle?: Vehicle }
  | { kind: "service_records"; vehicle: Vehicle; record?: Service }
  | { kind: "fuel_logs"; vehicle: Vehicle; record?: Fill }
  | { kind: "documents"; vehicle: Vehicle; record?: DocumentRecord };

export const fuelTypes = {
  petrol: "Petrol",
  diesel: "Diesel",
  electric: "Electric",
  hybrid: "Hybrid",
  cng: "CNG",
  lpg: "LPG",
  other: "Other",
};
export const services = {
  routine: "Routine",
  repair: "Repair",
  inspection: "Inspection",
  tire: "Tire",
  oil_change: "Oil change",
  brake: "Brake",
  battery: "Battery",
  wash: "Wash",
  other: "Other",
};
export const documents = {
  insurance: "Insurance",
  registration: "Registration",
  pollution: "Pollution certificate",
  license: "License",
  warranty: "Warranty",
  other: "Other",
};
export const singular = {
  vehicle: "Vehicle",
  service_records: "Service record",
  fuel_logs: "Fuel log",
  documents: "Document",
};

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export function dateLabel(value?: string) {
  const day = dueDay(value);
  return day ? dateFormatter.format(Date.parse(day)) : "No date set";
}
export function timing(date: string | undefined, today: string) {
  if (!date) return "Due now";
  const days = distance(today, date);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return days < 0 ? Math.abs(days) + "d overdue" : "In " + days + "d";
}

export function schedule(vehicle: Vehicle, today: string) {
  return vehicleDates(vehicle.payload, today)
    .map((event) => ({
      ...event,
      vehicle,
      days: event.date ? distance(today, event.date) : 0,
    }))
    .sort((a, b) => a.days - b.days);
}
export type Reminder = ReturnType<typeof schedule>[number];

export function money(value: number, currency: string) {
  const symbol = currency === "INR" ? "₹" : currency + " ";
  return (
    symbol +
    value.toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
      maximumFractionDigits: 2,
    })
  );
}

export function spending(vehicles: Vehicle[]) {
  const totals = new Map<
    string,
    { currency: string; fuel: number; service: number }
  >();
  for (const { payload: p } of vehicles) {
    for (const items of [p.service_records, p.fuel_logs]) {
      for (const item of items) {
        if (item.cost == null) continue;
        const currency = item.currency || "INR";
        const total = totals.get(currency) ?? { currency, fuel: 0, service: 0 };
        if ("quantity" in item) total.fuel += item.cost;
        else total.service += item.cost;
        totals.set(currency, total);
      }
    }
  }
  return Array.from(totals.values());
}

// Each interval ends with a full tank. Include partial fills in the quantity
// and never combine incompatible units or bridge an odometer reset.
export function efficiency(p: Payload) {
  const fills = [...p.fuel_logs].sort(
    (a, b) =>
      a.date.localeCompare(b.date) || (a.odometer ?? 0) - (b.odometer ?? 0),
  );
  let start: number | undefined,
    volume = 0;
  let unit: Fill["fuel_unit"] | undefined;
  const intervals: { rate: number; date: string; unit: Fill["fuel_unit"] }[] =
    [];
  for (const fill of fills) {
    if (unit && unit !== fill.fuel_unit) start = undefined;
    unit = fill.fuel_unit;
    volume += fill.quantity;
    if (!fill.full_tank) continue;
    if (
      start !== undefined &&
      fill.odometer != null &&
      fill.odometer > start &&
      volume > 0
    ) {
      intervals.push({
        rate: (fill.odometer - start) / volume,
        date: fill.date,
        unit: fill.fuel_unit,
      });
    }
    start = fill.odometer;
    volume = 0;
    unit = undefined;
  }
  const latest = intervals.at(-1);
  if (!latest) return null;
  const values = intervals.filter((v) => v.unit === latest.unit);
  return {
    values,
    average: values.reduce((sum, v) => sum + v.rate, 0) / values.length,
    unit: p.odometer_unit + "/" + (latest.unit === "liters" ? "L" : "gal"),
  };
}
