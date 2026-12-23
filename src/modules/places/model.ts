import { z } from "zod";

export const categories = {
  restaurants: "Restaurants",
  cafes: "Cafés & bakeries",
  nature: "Outdoors",
  culture: "Arts & culture",
  destinations: "Destinations",
  stays: "Stays",
  shopping: "Shopping",
  activities: "Things to do",
  other: "Other spots",
} as const;
export type Category = keyof typeof categories;
export const categoryKeys = Object.keys(categories) as Category[];
export type View = "explore" | "visited" | "favourites";

export const PlaceSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a place name.").max(140),
    category: z.enum(categoryKeys),
    city: z.string().trim().max(100).default(""),
    address: z.string().trim().max(350).default(""),
    mapUrl: z
      .union([
        z.literal(""),
        z
          .url({
            protocol: /^https?$/,
            hostname: z.regexes.domain,
            error: "Enter a full map link starting with https://",
          })
          .max(2048),
      ])
      .default(""),
    notes: z.string().trim().max(3000).default(""),
    tags: z
      .array(
        z.string().trim().min(1).max(40, "Keep each tag under 41 characters."),
      )
      .max(15, "Use up to 15 tags.")
      .default([]),
    favourite: z.boolean().default(false),
    rating: z.number().int().min(0).max(5).default(0),
    priority: z.boolean().default(false),
    visits: z
      .array(
        z.object({
          date: z.union([z.iso.date(), z.literal("")]),
          note: z.string().trim().max(500),
        }),
      )
      .max(1000)
      .default([]),
  })
  .refine(
    (p) => (p.visits.length ? !p.priority : !p.favourite && !p.rating),
    "Only visited places can have a rating or be a favourite. Priority is for places to explore.",
  );

export type Place = z.infer<typeof PlaceSchema>;
export type Entry = {
  _id: string;
  payload: Place;
  version: string;
  created_at: string;
};

export function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function latest(p: Place) {
  return p.visits.reduce((last, v) => (v.date > last ? v.date : last), "");
}

export function mapLink(p: Place) {
  return (
    p.mapUrl ||
    "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent([p.name, p.address, p.city].filter(Boolean).join(", "))
  );
}

export function inView(p: Place, view: View) {
  return view === "favourites"
    ? p.favourite
    : view === "visited"
      ? p.visits.length > 0
      : p.visits.length === 0;
}

export const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
export function matches(p: Place, search: string, city: string, tag: string) {
  if (city && normalize(p.city) !== normalize(city)) return false;
  if (tag && !p.tags.some((t) => normalize(t) === normalize(tag))) return false;
  if (!search.trim()) return true;
  const haystack = normalize(
    [
      p.name,
      categories[p.category],
      p.city,
      p.address,
      p.notes,
      ...p.tags,
      ...p.visits.map((v) => v.note),
    ].join(" "),
  );
  return normalize(search)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export function order(view: View, sort: string) {
  return (a: Entry, b: Entry) => {
    const x = a.payload,
      y = b.payload;
    if (sort === "name") return x.name.localeCompare(y.name);
    const rank =
      sort === "rating"
        ? y.rating - x.rating
        : sort === "visits"
          ? y.visits.length - x.visits.length
          : sort === "recent"
            ? 0
            : view === "explore"
              ? Number(y.priority) - Number(x.priority)
              : latest(y).localeCompare(latest(x));
    return rank || b.created_at.localeCompare(a.created_at);
  };
}
