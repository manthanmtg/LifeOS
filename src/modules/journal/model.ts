import { z } from "zod";

export const kinds = [
  "Daily",
  "Memory",
  "Reflection",
  "Gratitude",
  "Win",
  "Dream",
] as const;
export const moods = ["Great", "Good", "Okay", "Low", "Rough"] as const;
export const JournalSchema = z.strictObject({
  date: z.iso.date(),
  title: z.string().trim().max(160).default(""),
  body: z.string().trim().min(1).max(50000),
  kind: z.enum(kinds).default("Daily"),
  mood: z.enum(moods).nullable().default(null),
  place: z.string().trim().max(120).default(""),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  starred: z.boolean().default(false),
  photo: z
    .string()
    .max(1500000)
    .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/)
    .nullable()
    .default(null),
});
export type Entry = z.infer<typeof JournalSchema>;
export type JournalRecord = {
  _id: string;
  created_at: string;
  payload: Entry;
  version: string;
};
export type Preview = Pick<JournalRecord, "_id" | "created_at"> & {
  payload: Omit<Entry, "photo">;
  hasPhoto: boolean;
};
