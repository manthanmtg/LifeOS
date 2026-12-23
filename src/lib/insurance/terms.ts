import { z } from "zod";

export const intervals = {
  Monthly: 1,
  Quarterly: 3,
  "Half-yearly": 6,
  Yearly: 12,
  "One-time": 0,
} as const;

export const termFields = {
  termType: z.enum(["Manual", "Maturity", "Income"]).default("Manual"),
  payingYears: z.int().min(0).max(100).default(0),
  waitingYears: z.int().min(0).max(120).default(0),
  priorPayments: z.int().min(0).max(1200).default(0),
  payoutEvery: z.int().min(0).max(120).default(0),
};
type Terms = z.infer<z.ZodObject<typeof termFields>> & {
  start: string;
  frequency: keyof typeof intervals;
};
export function hasTerm(p: Pick<Terms, "termType">) {
  return p.termType === "Maturity" || p.termType === "Income";
}

// Derive each anniversary directly from commencement. Clamping February
// must not change the billing day in March or the next leap year.
export function anniversary(start: string, months: number) {
  const [year, month, day] = start.split("-").map(Number);
  const end = new Date(0);
  end.setUTCFullYear(year, month + months, 0);
  if (!Number.isFinite(end.valueOf()) || end.getUTCFullYear() > 9999) return "";
  end.setUTCDate(Math.min(day, end.getUTCDate()));
  return end.toISOString().slice(0, 10);
}

export function termDates(p: Terms) {
  const months = intervals[p.frequency];
  const totalPayments = months ? (p.payingYears * 12) / months : 1;
  const years = p.payingYears + p.waitingYears;
  if (
    !hasTerm(p) ||
    !p.start ||
    p.payingYears < 0 ||
    p.payingYears > 100 ||
    p.waitingYears < 0 ||
    p.priorPayments < 0 ||
    !Number.isInteger(totalPayments) ||
    !Number.isInteger(years) ||
    !totalPayments ||
    !years ||
    years > 120 ||
    (months === 0 && p.payingYears !== 0)
  )
    return null;
  const target = anniversary(p.start, years * 12);
  if (!target) return null;
  return {
    totalPayments,
    years,
    lastPremium: anniversary(p.start, (totalPayments - 1) * months),
    waitingStarts: anniversary(p.start, p.payingYears * 12),
    target,
    firstDue:
      p.priorPayments >= totalPayments
        ? ""
        : anniversary(p.start, p.priorPayments * months),
  };
}

export function nextPayout(p: Terms & { expiry: string }, today: string) {
  const dates = termDates(p);
  if (!dates) return "";
  const income = p.termType === "Income";
  const step = income ? 1 : p.payoutEvery;
  if (!step) return "";
  const first = income ? dates.years : step;
  const elapsed = Number(today.slice(0, 4)) - Number(p.start.slice(0, 4));
  let year = first + Math.max(0, Math.floor((elapsed - first) / step)) * step;
  if (anniversary(p.start, year * 12) < today) year += step;
  const date = anniversary(p.start, year * 12);
  if ((!income && year >= dates.years) || (p.expiry && date > p.expiry))
    return "";
  return date;
}

// Timing examples only, based on LIC's V03 Jeevan Labh and New Money Back
// brochures and Table 1 of Jeevan Utsav V02. See insurance/info.md.
export const licExamples = [
  ...[
    [10, 6],
    [15, 6],
    [16, 9],
  ].map(([payingYears, waitingYears]) => ({
    id: "labh-" + (payingYears + waitingYears),
    label: "Jeevan Labh",
    termType: "Maturity" as const,
    payingYears,
    waitingYears,
    payoutEvery: 0,
  })),
  {
    id: "money-back-20",
    label: "New Money Back",
    termType: "Maturity" as const,
    payingYears: 15,
    waitingYears: 5,
    payoutEvery: 5,
  },
  ...Array.from({ length: 12 }, (_, i) => {
    const payingYears = i + 5;
    return {
      id: "utsav-" + payingYears,
      label: "Jeevan Utsav",
      termType: "Income" as const,
      payingYears,
      waitingYears: Math.max(11 - payingYears, 3),
      payoutEvery: 0,
    };
  }),
];
