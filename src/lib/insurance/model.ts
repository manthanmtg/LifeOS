import { z } from "zod";
import { libraryFields, libraryIssue } from "./documents";
import {
  anniversary,
  hasTerm,
  intervals,
  nextPayout,
  termDates,
  termFields,
} from "./terms";
export { intervals } from "./terms";

export const categories = [
  "Life",
  "Health",
  "Motor",
  "Home",
  "Travel",
  "Accident",
  "Business",
  "Other",
] as const;
export const stages = [
  "Submitted",
  "In review",
  "Documents needed",
  "Approved",
  "Settled",
  "Rejected",
  "Withdrawn",
] as const;
export const currencies = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "AUD",
  "CAD",
  "SGD",
  "JPY",
  "CHF",
  "NZD",
  "SAR",
] as const;
const name = z.string().trim().min(1).max(150);
const text = z.string().trim().max(250).default("");
const date = z.iso.date().or(z.literal("")).default("");
const amount = z.number().nonnegative().max(1e13).multipleOf(0.01);
const notes = z.string().trim().max(3000).default("");

export const PolicySchema = z
  .object({
    name,
    insurer: name,
    category: z.enum(categories),
    number: text,
    holder: text,
    insured: text,
    contact: text,
    notes,
    ...libraryFields,
    document: z
      .url({ protocol: /^https$/ })
      .max(2048)
      .or(z.literal(""))
      .default(""),
    currency: z.enum(currencies).default("INR"),
    cover: amount.default(0),
    premium: amount.default(0),
    frequency: z
      .enum(Object.keys(intervals) as (keyof typeof intervals)[])
      .default("Yearly"),
    ...termFields,
    payoutAmount: amount.default(0),
    start: date,
    expiry: date,
    maturity: date,
    benefit: amount.default(0),
    firstDue: date,
    payUntil: date,
    archived: z.boolean().default(false),
    notify: z.boolean().default(false),
    nominees: z
      .array(
        z.object({
          name,
          relation: text,
          share: z.number().positive().max(100).multipleOf(0.01),
        }),
      )
      .max(30)
      .default([]),
    payments: z
      .array(
        z.object({
          due: z.iso.date(),
          paid: z.iso.date(),
          amount: amount.positive(),
          reference: text,
        }),
      )
      .max(1200)
      .default([]),
    claims: z
      .array(
        z.object({
          title: name,
          reference: text,
          date: z.iso.date(),
          amount: amount.positive(),
          status: z.enum(stages),
          received: amount.default(0),
          followUp: date,
          notes,
        }),
      )
      .max(500)
      .default([]),
  })
  .overwrite((p) => {
    const dates = termDates(p);
    if (!dates) return p;
    return {
      ...p,
      firstDue: dates.firstDue,
      payUntil: dates.lastPremium,
      maturity: p.termType === "Maturity" ? dates.target : "",
    };
  })
  .superRefine((p, ctx) => {
    function issue(path: string, message: string) {
      ctx.addIssue({ code: "custom", path: [path], message });
    }
    const problem = libraryIssue(p);
    if (problem) issue("documents", problem);
    if (hasTerm(p)) {
      const dates = termDates(p);
      if (p.category !== "Life")
        issue(
          "category",
          "Year-based terms are only available for life policies.",
        );
      if (!p.start) issue("start", "Enter the policy commencement date.");
      if (!p.premium) issue("premium", "Enter the premium per payment.");
      if (!dates)
        issue(
          "payingYears",
          "Use 0 paying years for a single payment, at least 1 for recurring payments and 1–120 total years.",
        );
      else {
        if (p.priorPayments > dates.totalPayments)
          issue(
            "priorPayments",
            "Past payments exceed the scheduled instalments.",
          );
        if (p.expiry && p.expiry < dates.target)
          issue("expiry", "Coverage cannot end before the target date.");
        if (
          p.payoutEvery &&
          (p.termType === "Income" || p.payoutEvery >= dates.years)
        )
          issue(
            "payoutEvery",
            "Money-back intervals must fall before maturity.",
          );
        if (p.termType === "Maturity" && !p.payoutEvery && p.payoutAmount)
          issue(
            "payoutAmount",
            "Set a money-back interval for periodic payouts.",
          );
        if (p.termType === "Income" && p.benefit)
          issue("benefit", "Use the annual payout amount for an income plan.");
        if (p.payments.length) {
          const dueDates = new Set<string>();
          for (let i = p.priorPayments; i < dates.totalPayments; i++)
            dueDates.add(anniversary(p.start, i * intervals[p.frequency]));
          if (p.payments.some((v) => !dueDates.has(v.due)))
            issue(
              "payments",
              "Use a scheduled due date. Exclude logged instalments from the count paid before tracking.",
            );
        }
      }
    } else if (
      p.payingYears ||
      p.waitingYears ||
      p.priorPayments ||
      p.payoutEvery ||
      p.payoutAmount
    )
      issue("termType", "Choose Maturity or Income to track a plan in years.");
    if (
      p.nominees.length &&
      p.nominees.reduce((sum, n) => sum + Math.round(n.share * 100), 0) !==
        10000
    )
      issue("nominees", "Nominee shares must add up to 100%.");
    if (new Set(p.payments.map((v) => v.due)).size !== p.payments.length)
      issue("payments", "A payment already exists for this due date.");
    if (
      p.start &&
      [p.expiry, p.maturity, p.payUntil].some((d) => d && d < p.start)
    )
      issue("start", "End dates cannot precede the policy start.");
    if (p.firstDue && !p.premium)
      issue("premium", "Enter a premium to schedule payments.");
    if (p.firstDue && [p.expiry, p.maturity].some((d) => d && d < p.firstDue))
      issue(
        "firstDue",
        "First due date must fall before or on expiry and maturity.",
      );
    if (p.firstDue && p.payUntil && p.payUntil < p.firstDue)
      issue("payUntil", "Last premium date cannot precede the first due date.");
    if (p.claims.some((c) => c.received > c.amount))
      issue("claims", "Received amount cannot exceed the claim.");
    if (p.claims.some((c) => c.followUp && c.followUp < c.date))
      issue("claims", "Follow-up cannot precede submission.");
  });
export type Policy = z.infer<typeof PolicySchema>;
export type Item = { _id: string; version: string; payload: Policy };
export type Claim = Policy["claims"][number];
export type Category = Policy["category"];
// Dashboard and alert queries only need dates and lifecycle fields.
export const scheduleFields = [
  ...Object.keys(termFields),
  "archived",
  "start",
  "expiry",
  "maturity",
  "firstDue",
  "payUntil",
  "frequency",
  "payments.due",
  "claims.status",
  "claims.followUp",
];
export const scheduleProjection = Object.fromEntries(
  scheduleFields.map((key) => ["payload." + key, 1]),
);
export const ScheduleSchema = z.object({
  ...termFields,
  archived: PolicySchema.shape.archived,
  start: date,
  expiry: date,
  maturity: date,
  firstDue: date,
  payUntil: date,
  frequency: PolicySchema.shape.frequency,
  payments: z.array(z.object({ due: z.iso.date() })).default([]),
  claims: z
    .array(z.object({ status: z.enum(stages), followUp: date }))
    .default([]),
});
type Schedule = z.infer<typeof ScheduleSchema>;
export function openClaim(c: Pick<Claim, "status">) {
  return !["Settled", "Rejected", "Withdrawn"].includes(c.status);
}
export function state(
  p: Pick<Policy, "archived" | "expiry" | "maturity" | "start">,
  today: string,
) {
  if (p.archived) return "Archived";
  if (p.maturity && p.maturity <= today) return "Matured";
  if (p.expiry && p.expiry < today) return "Expired";
  return p.start > today ? "Upcoming" : "Active";
}
export function nextDue(p: Omit<Schedule, "claims">) {
  if (!p.firstDue || p.archived) return "";
  const paid = new Set(p.payments.map((v) => v.due));
  const step = intervals[p.frequency];
  const terms = hasTerm(p);
  for (let i = 0; i <= paid.size; i++) {
    const due = anniversary(
      terms ? p.start : p.firstDue,
      (i + (terms ? p.priorPayments : 0)) * step,
    );
    if (
      !due ||
      [p.expiry, p.maturity, p.payUntil].some((limit) => limit && due > limit)
    )
      return "";
    if (!paid.has(due)) return due;
    if (!step) return "";
  }
  return "";
}

export function timeline(p: Policy, today: string) {
  const dates = termDates(p);
  if (!dates) return null;
  const status = state(p, today);
  const phase =
    status !== "Active"
      ? status
      : today < dates.waitingStarts
        ? "Paying"
        : today < dates.target
          ? "Waiting"
          : "Income";
  const remainingPayments =
    dates.totalPayments - p.priorPayments - p.payments.length;
  return {
    phase,
    termType: p.termType,
    payingYears: p.payingYears,
    waitingYears: p.waitingYears,
    ...dates,
    priorPayments: p.priorPayments,
    recordedPayments: p.payments.length,
    remainingPayments,
    nextDue: nextDue(p),
    nextPayout: p.archived ? "" : nextPayout(p, today),
    currency: p.currency,
    estimatedRemaining: (Math.round(p.premium * 100) * remainingPayments) / 100,
    payoutAmount: p.payoutAmount,
    benefit: p.benefit,
  };
}

export function milestones(p: Schedule, today: string) {
  const events: {
    date: string;
    kind:
      | "Premium"
      | "Expiry"
      | "Maturity"
      | "Follow-up"
      | "Waiting"
      | "Income"
      | "Money-back";
    index?: number;
  }[] = [];
  if (p.archived) return events;
  const due = nextDue(p);
  if (due) events.push({ date: due, kind: "Premium" });
  const dates = termDates(p);
  if (dates && p.payingYears && p.waitingYears && dates.waitingStarts >= today)
    events.push({ date: dates.waitingStarts, kind: "Waiting" });
  const payout = nextPayout(p, today);
  if (payout)
    events.push({
      date: payout,
      kind: p.termType === "Income" ? "Income" : "Money-back",
    });
  if (p.expiry >= today && (!p.maturity || p.expiry < p.maturity))
    events.push({ date: p.expiry, kind: "Expiry" });
  if (p.maturity >= today) events.push({ date: p.maturity, kind: "Maturity" });
  p.claims.forEach((c, index) => {
    if (openClaim(c) && c.followUp)
      events.push({ date: c.followUp, kind: "Follow-up", index });
  });
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export function annualCost(p: Policy, today: string) {
  const step = intervals[p.frequency];
  if (
    !step ||
    state(p, today) !== "Active" ||
    (p.payUntil && p.payUntil < today) ||
    ((p.firstDue || hasTerm(p)) && !nextDue(p))
  )
    return 0;
  return p.premium * (12 / step);
}
