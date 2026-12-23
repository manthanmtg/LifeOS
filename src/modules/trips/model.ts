import { z } from "zod";
import { coverImageUrl, MAX_COVER_URL_LENGTH } from "./cover-image";
import { distance, shift } from "@/lib/dashboard/period";

export const covers = {
  alpine: "Lake",
  coast: "Beach",
  tokyo: "City",
  peak: "Mountains",
  desert: "Desert",
  forest: "Forest",
};
export const groups = [
  "Essentials",
  "Clothing",
  "Toiletries",
  "Electronics",
  "Health",
  "Gear",
  "Other",
] as const;
export const bookingTypes = [
  "Flight",
  "Stay",
  "Train",
  "Bus",
  "Car",
  "Tour",
  "Other",
] as const;
export const expenseTypes = [
  "Food",
  "Transport",
  "Shopping",
  "Tickets",
  "Other",
] as const;
const label = z.string().trim().min(1, "Enter a name").max(120);
const amount = z.number().min(0).max(999999999).multipleOf(0.01);
const named = { id: z.uuid(), title: label };
const scheduled = {
  ...named,
  date: z.iso.date(),
  time: z.union([z.literal(""), z.iso.time({ precision: -1 })]),
  place: z.string().trim().max(200),
  notes: z.string().trim().max(2000),
  cost: amount,
};
const activity = z.object({ ...scheduled, kind: z.literal("Activity") });
const booking = z.object({
  ...scheduled,
  kind: z.literal("Booking"),
  category: z.enum(bookingTypes),
  status: z.enum(["Confirmed", "Pending", "Cancelled"]),
  reference: z.string().trim().max(100),
  link: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]),
  end: z.union([z.literal(""), z.iso.date()]),
});
const expense = z.object({
  ...named,
  kind: z.literal("Expense"),
  date: z.iso.date(),
  cost: amount.positive("Enter a cost above zero"),
  category: z.enum(expenseTypes),
});
const item = z.object({
  ...named,
  kind: z.literal("Item"),
  category: z.enum(groups),
  packed: z.boolean(),
  quantity: z.int().min(1).max(999),
});
const entry = z.discriminatedUnion("kind", [activity, booking, expense, item]);
export const TripSchema = z
  .strictObject({
    title: label,
    destination: label,
    cover: z.union(
      [
        z.enum(coversKeys()),
        z
          .string()
          .trim()
          .max(MAX_COVER_URL_LENGTH)
          .refine((value) => !!coverImageUrl(value)),
      ],
      { error: "Choose a cover or paste a cover image URL." },
    ),
    start: z.iso.date(),
    end: z.iso.date(),
    companions: z.string().trim().max(300),
    notes: z.string().trim().max(8000),
    budget: amount,
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/, "Enter a three-letter currency code"),
    entries: z.array(entry).max(1000),
  })
  .superRefine((t, ctx) => {
    const error = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (t.end < t.start) error("Choose a return date on or after departure.");
    if (new Set(t.entries.map((e) => e.id)).size !== t.entries.length)
      error("Duplicate entry IDs.");
    for (const e of t.entries) {
      if (e.kind === "Item") continue;
      if (
        e.date < t.start ||
        e.date > t.end ||
        (e.kind === "Booking" && e.end > t.end)
      ) {
        error(
          `“${e.title}” falls outside the trip. Adjust the dates or move the entry first.`,
        );
        break;
      }
      if (e.kind === "Booking" && e.end && e.end < e.date)
        error("The booking cannot end before it starts.");
    }
  });
export function coversKeys() {
  return Object.keys(covers) as (keyof typeof covers)[];
}
export type Trip = z.infer<typeof TripSchema>;
export type RecordTrip = { _id: string; version: string; payload: Trip };
export type Entry = z.infer<typeof entry>;
export type Item = z.infer<typeof item>;
export type Dated = Exclude<Entry, Item>;
export type Scheduled = Exclude<Dated, { kind: "Expense" }>;

export function todayKey(now = new Date()) {
  return now.toLocaleDateString("sv-SE");
}
export function pretty(date: string, year = false) {
  return new Date(date).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
  });
}
export function range({ start, end }: Pick<Trip, "start" | "end">) {
  return start === end
    ? pretty(start, true)
    : pretty(start, start.slice(0, 4) !== end.slice(0, 4)) +
        " – " +
        pretty(end, true);
}
export function phase(t: Trip, today: string) {
  return t.end < today
    ? "History"
    : t.start > today
      ? "Upcoming"
      : "In progress";
}
export function countdown(t: Trip, today: string) {
  const days = distance(today, t.start);
  if (t.end < today) return "Completed";
  if (days > 0) return days === 1 ? "Tomorrow" : `In ${days} days`;
  return `Day ${1 - days} of ${duration(t)}`;
}
export const duration = (t: Trip) => distance(t.start, t.end) + 1;
export const money = (t: Trip, n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: t.currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
export function stats(t: Trip) {
  const items = t.entries.filter((e) => e.kind === "Item");
  const packed = items.filter((i) => i.packed).length;
  const dated = t.entries
    .filter((e) => e.kind !== "Item")
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        ("time" in a ? a.time : "").localeCompare("time" in b ? b.time : ""),
    );
  const bookings = dated.filter((e) => e.kind === "Booking");
  const costs = dated.filter(
    (e) => e.cost > 0 && !(e.kind === "Booking" && e.status === "Cancelled"),
  );
  const total = costs.reduce((n, e) => n + Math.round(e.cost * 100), 0) / 100;
  return { items, packed, dated, bookings, costs, total };
}

export const templates = [
  {
    title: "Beach escape",
    cover: "coast",
    plans: [
      "Check in by the sea",
      "Snorkelling",
      "Sunset cruise",
      "Beachside breakfast",
    ],
    gear: ["Swimwear", "Beach towel", "Sunglasses", "Waterproof bag"],
  },
  {
    title: "City break",
    cover: "tokyo",
    plans: ["Old town walk", "Visit a museum", "Local food tour"],
    gear: ["Transit card", "Walking shoes", "Day bag"],
  },
  {
    title: "Mountain trek",
    cover: "peak",
    plans: [
      "Arrive at base camp",
      "Acclimatisation walk",
      "Summit hike",
      "Return to trailhead",
    ],
    gear: [
      "Hiking boots",
      "Warm layers",
      "Rain jacket",
      "Headlamp",
      "First aid kit",
    ],
  },
] as const;
export type Template = (typeof templates)[number];
export const essentialItems: Pick<Item, "title" | "category">[] = [
  { title: "ID or passport", category: "Essentials" },
  { title: "Wallet", category: "Essentials" },
  { title: "Travel insurance", category: "Essentials" },
  { title: "Phone charger", category: "Electronics" },
  { title: "Medication", category: "Health" },
  { title: "Toothbrush", category: "Toiletries" },
  { title: "Change of clothes", category: "Clothing" },
];
export function makeItem(item: Pick<Item, "title" | "category">): Item {
  return {
    ...item,
    id: crypto.randomUUID(),
    kind: "Item",
    packed: false,
    quantity: 1,
  };
}
export function starter(
  template: Template,
  start: string,
  end: string,
): Entry[] {
  const plans = template.plans.map(
    (title, i): Scheduled => ({
      kind: "Activity",
      title,
      id: crypto.randomUUID(),
      date: shift(
        start,
        Math.round((distance(start, end) * i) / (template.plans.length - 1)),
      ),
      time: "",
      cost: 0,
      place: "",
      notes: "",
    }),
  );
  return [
    ...plans,
    ...essentialItems.map(makeItem),
    ...template.gear.map((title) => makeItem({ title, category: "Gear" })),
  ];
}
