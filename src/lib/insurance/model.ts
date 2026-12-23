import { z } from "zod";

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
export const intervals = {
  Monthly: 1,
  Quarterly: 3,
  "Half-yearly": 6,
  Yearly: 12,
  "One-time": 0,
} as const;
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
  .superRefine((p, ctx) => {
    function issue(path: string, message: string) {
      ctx.addIssue({ code: "custom", path: [path], message });
    }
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
export function nextDue(
  p: Pick<
    Schedule,
    | "firstDue"
    | "frequency"
    | "payments"
    | "payUntil"
    | "expiry"
    | "maturity"
    | "archived"
  >,
) {
  if (!p.firstDue || p.archived) return "";
  const paid = new Set(p.payments.map((v) => v.due));
  const step = intervals[p.frequency];
  const [year, month, day] = p.firstDue.split("-").map(Number);
  // Always anchor to the original day so February doesn't shift a 31st schedule.
  for (let i = 0; i <= paid.size; i++) {
    const end = new Date(0);
    end.setUTCFullYear(year, month + i * step, 0);
    if (end.getUTCFullYear() > 9999) return "";
    end.setUTCDate(Math.min(day, end.getUTCDate()));
    const due = end.toISOString().slice(0, 10);
    if (
      [p.expiry, p.maturity, p.payUntil].some((limit) => limit && due > limit)
    )
      return "";
    if (!paid.has(due)) return due;
    if (!step) return "";
  }
  return "";
}

export function milestones(p: Schedule, today: string) {
  const events: {
    date: string;
    kind: "Premium" | "Expiry" | "Maturity" | "Follow-up";
    index?: number;
  }[] = [];
  if (p.archived) return events;
  const due = nextDue(p);
  if (due) events.push({ date: due, kind: "Premium" });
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
    (p.firstDue && !nextDue(p))
  )
    return 0;
  return p.premium * (12 / step);
}
