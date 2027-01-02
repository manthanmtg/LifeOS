import { z } from "zod";
import { validateDocumentFilename } from "@/lib/expense-spaces/document-filename";

export const permanentCategories = [
  "Policy documents",
  "Renewal receipts",
  "Other",
] as const;
const title = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[^\p{Cc}]+$/u);
const category = title.max(60);
const url = z.url({ protocol: /^https$/ }).max(2048);
const filename = z
  .string()
  .trim()
  .refine(
    (v) => !validateDocumentFilename(v) && v !== "." && v !== "..",
    "Invalid filename",
  );
const documentId = z.union([z.uuid(), z.literal("legacy")]);
export const maxFileMiB = 10;
export const maxBytes = maxFileMiB * 1024 * 1024;
// Multiple of three so separately encoded parts concatenate without padding.
export const uploadPartBytes = 384 * 1024;
export const uploadPartChars = (uploadPartBytes / 3) * 4;
const chunk = z
  .strictObject({
    offset: z
      .int()
      .min(0)
      .max(maxBytes - 1)
      .multipleOf(uploadPartBytes),
    total: z
      .int()
      .min(uploadPartBytes + 1)
      .max(maxBytes),
    uploadId: z.uuid().optional(),
  })
  .describe(
    "Sequential upload in 384 KiB parts. Offset and total are decoded bytes. Omit uploadId on the first part, then use the returned ID.",
  );
const data = z
  .string()
  .min(4)
  .max(Math.ceil(maxBytes / 3) * 4);
export const InsuranceFileSchema = z.strictObject({ key: z.uuid(), data });
const base = {
  id: z.uuid(),
  name: title,
  category,
  addedAt: z.iso.datetime().optional(),
};
const entry = z.discriminatedUnion("kind", [
  z.strictObject({ ...base, kind: z.literal("link"), url }),
  z.strictObject({
    ...base,
    kind: z.literal("file"),
    filename,
    size: z.int().positive().max(maxBytes),
    contentType: z.enum([
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/octet-stream",
    ]),
  }),
]);
export const libraryFields = {
  documentCategories: z.array(category).max(80).default([]),
  documents: z.array(entry).max(500).default([]),
};
export type PolicyDocument = z.infer<typeof entry>;
type Library = {
  document?: string;
  documents?: PolicyDocument[];
  documentCategories?: string[];
};
export function categoryNames(p: Library) {
  return [...permanentCategories, ...(p.documentCategories ?? [])];
}
export function documentsOf(p: Library): PolicyDocument[] {
  const docs = p.documents ?? [];
  return p.document
    ? [
        {
          id: "legacy",
          name: "Policy document",
          category: permanentCategories[0],
          kind: "link",
          url: p.document,
        },
        ...docs,
      ]
    : docs;
}
export function libraryIssue(p: Library) {
  const categories = categoryNames(p);
  if (
    new Set(categories.map((c) => c.toLowerCase())).size !== categories.length
  )
    return "Choose a unique category name.";
  const documents = documentsOf(p);
  if (documents.length > 500) return "A policy can have up to 500 documents.";
  if (documents.some((d) => !categories.includes(d.category)))
    return "Choose a category on this policy.";
  if (new Set(documents.map((d) => d.id)).size !== documents.length)
    return "Duplicate document ID.";
}
const contentType = z
  .string()
  .trim()
  .min(1, "Content type is required")
  .max(150, "Content type is too long")
  .regex(
    /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i,
    "Must be a valid MIME type",
  );
export const documentWrites = {
  "create-category": z.strictObject({ name: category }),
  "rename-category": z.strictObject({ category, name: category }),
  "delete-category": z.strictObject({ category }),
  "upload-document": z.strictObject({
    name: title.optional(),
    category: category.optional(),
    filename,
    data,
    chunk: chunk.optional(),
    content_type: contentType.optional(),
  }),
  "add-link": z.strictObject({
    name: title,
    category: category.optional(),
    url,
  }),
  "update-document": z.strictObject({
    documentId,
    name: title.optional(),
    category: category.optional(),
    url: url.optional(),
  }),
  "delete-document": z.strictObject({ documentId }),
};
export const documentReads = {
  "document-categories": z.strictObject({}),
  documents: z.strictObject({
    category: category.optional(),
    search: z.string().trim().max(255).optional(),
  }),
  "download-document": z.strictObject({ documentId }),
  "view-document": z.strictObject({ documentId }),
};
export type DocumentWrite = keyof typeof documentWrites;
export const isDocumentWrite = (action: unknown): action is DocumentWrite =>
  typeof action === "string" && Object.hasOwn(documentWrites, action);
