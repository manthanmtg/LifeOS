import { z } from "zod";

export const MAX_FILES_BYTES = 8 * 1024 * 1024;
export const HISTORY_LIMIT = 20;
export const noteKey = (name: string) =>
  name.trim().normalize("NFC").toLowerCase();

export const NoteInput = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, "Give the note a name.")
    .max(120)
    .regex(/^[^\r\n[\]]+$/, "Avoid square brackets and line breaks in names."),
  body: z.string().max(60000).optional(),
  tags: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(40)
        .regex(/^[^,\n]+$/),
    )
    .max(20)
    .optional(),
  pinned: z.boolean().optional(),
  dashboard: z.boolean().optional(),
});
export const NoteUpdate = NoteInput.partial().refine(
  (input) => Object.keys(input).length > 0,
  "Provide at least one field.",
);
export const NoteAppend = z.strictObject({
  text: z
    .string()
    .max(60000)
    .refine((s) => !!s.trim(), "Enter text to append."),
});
export const FileId = z.uuid();
export const NoteSchema = NoteInput.extend({
  body: NoteInput.shape.body.default(""),
  tags: NoteInput.shape.tags.default([]),
  pinned: z.boolean().default(false),
  dashboard: z.boolean().default(false),
  trashed: z.boolean().default(false),
  files: z
    .array(
      z.strictObject({
        id: FileId,
        name: z
          .string()
          .trim()
          .min(1, "Filename is required")
          .max(255, "Filename is too long")
          .refine(
            (filename) => filename !== "." && filename !== "..",
            "Filename cannot be '.' or '..'",
          )
          .refine(
            (filename) => !/[\\/\u0000-\u001F\u007F]/.test(filename),
            "Filename cannot contain path separators or control characters",
          ),
        size: z.number().int().positive().max(MAX_FILES_BYTES),
      }),
    )
    .max(50)
    .default([]),
});
export const RevisionSchema = z.object({
  date: z.iso.datetime(),
  name: NoteSchema.shape.name,
  body: NoteSchema.shape.body,
  tags: NoteSchema.shape.tags,
});
export type Revision = z.infer<typeof RevisionSchema>;
export type Note = z.infer<typeof NoteSchema>;
export type NoteRecord = {
  id: string;
  version: string;
  sharedUntil?: string;
  updated_at: string;
  payload: Note;
};

export const referencePattern = /\[\[([^[\]\n]{1,120})\]\]/g;

export function references(body: string) {
  return [
    ...new Set(
      Array.from(body.matchAll(referencePattern), (m) => m[1].trim()).filter(
        Boolean,
      ),
    ),
  ];
}
