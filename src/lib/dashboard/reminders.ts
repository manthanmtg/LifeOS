import { distance } from "./period";

// Form dates are saved as calendar keys or midnight UTC. Their day must
// survive a change of time zone. Event timestamps use calendar(zone) instead.
export function dueDay(value?: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(T|$)/.test(value))
    return;
  const day = value.slice(0, 10);
  if (
    Number.isFinite(Date.parse(value)) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  )
    return day;
}

export interface HealthDates {
  medications?: {
    id?: string;
    name?: string;
    status?: string;
    refill_date?: string;
    end_date?: string;
  }[];
  vaccinations?: {
    id?: string;
    name?: string;
    next_due?: string;
    reminder_enabled?: boolean;
    reminder_offsets_days?: number[];
    dose_label?: string;
  }[];
  visits?: { id?: string; type?: string; date?: string }[];
}

export function refillDay(
  med: NonNullable<HealthDates["medications"]>[number],
  today: string,
) {
  const date = dueDay(med.refill_date),
    end = dueDay(med.end_date);
  if (
    med.status === "active" &&
    date &&
    (!end || (today <= end && date <= end))
  )
    return date;
}

export function vaccinationDay(
  v: NonNullable<HealthDates["vaccinations"]>[number],
) {
  return v.reminder_enabled === false ? undefined : dueDay(v.next_due);
}

export function healthWindow(offsets?: number[]) {
  return Math.max(
    30,
    ...(offsets ?? []).filter((n) => Number.isInteger(n) && n <= 3650),
  );
}

export function healthDates(p: HealthDates, today: string) {
  const result: {
    key: string;
    title: string;
    detail: string;
    date: string;
    tab: "medications" | "vaccinations" | "visits";
    attention: boolean;
  }[] = [];
  p.medications?.forEach((m, i) => {
    const date = refillDay(m, today);
    if (date)
      result.push({
        key: "med:" + (m.id || i),
        title: m.name || "Medication",
        detail: "Refill",
        date,
        tab: "medications",
        attention: distance(today, date) <= healthWindow(),
      });
  });
  p.vaccinations?.forEach((v, i) => {
    const date = vaccinationDay(v);
    if (date)
      result.push({
        key: "vac:" + (v.id || i),
        title: [v.name || "Vaccine", v.dose_label].filter(Boolean).join(" · "),
        detail: "Vaccination",
        date,
        tab: "vaccinations",
        attention:
          distance(today, date) <= healthWindow(v.reminder_offsets_days),
      });
  });
  // A past visit is history. There is no missed-appointment state.
  p.visits?.forEach((v, i) => {
    const date = dueDay(v.date);
    if (date && date >= today)
      result.push({
        key: "visit:" + (v.id || i),
        title: (v.type || "Health visit")
          .replaceAll("_", " ")
          .replace(/^./, (c) => c.toUpperCase()),
        detail: "Visit",
        date,
        tab: "visits",
        attention: date === today,
      });
  });
  return result;
}

export interface VehicleDates {
  insurance_expiry?: string;
  pollution_certificate_expiry?: string;
  next_service_due?: string;
  odometer_reading?: number;
  next_service_odometer?: number;
  documents?: {
    id?: string;
    type?: string;
    title?: string;
    expiry_date?: string;
  }[];
}
export function vehicleDates(p: VehicleDates, today: string) {
  const result: { key: string; detail: string; date?: string }[] = [];
  const service = dueDay(p.next_service_due);
  const mileageDue =
    !!p.next_service_odometer &&
    (p.odometer_reading ?? 0) >= p.next_service_odometer;
  if (mileageDue || service)
    result.push({
      key: "service:" + p.next_service_odometer,
      detail: mileageDue ? "Service mileage reached" : "Service",
      date: mileageDue && (!service || service > today) ? undefined : service,
    });
  const insurance = dueDay(p.insurance_expiry),
    pollution = dueDay(p.pollution_certificate_expiry);
  if (insurance)
    result.push({ key: "insurance", detail: "Insurance", date: insurance });
  if (pollution)
    result.push({
      key: "pollution",
      detail: "Emissions certificate",
      date: pollution,
    });
  p.documents?.forEach((doc, i) => {
    const date = dueDay(doc.expiry_date);
    if (
      !date ||
      (doc.type === "insurance" && insurance === date) ||
      (doc.type === "pollution" && pollution === date)
    )
      return;
    result.push({
      key: "document:" + (doc.id || i),
      detail: doc.title || "Document expiry",
      date,
    });
  });
  return result;
}
