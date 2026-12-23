import "server-only";
import { acceptUploadPart } from "./upload-parts";
import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { z } from "zod";
import { CliApiError, CliErrors, zodDetails } from "@/lib/cli/errors";
import { recordVersion, versionFormatValid } from "@/lib/cli/version";
import {
  casUpdateRecord,
  loadTypedRecord,
  type ContentActionContext as Context,
} from "@/lib/cli/adapters/content";
import { parseWarrantyUpload } from "@/lib/warranty/uploads";
import { PolicySchema, type Policy } from "./model";
import {
  categoryNames,
  documentsOf,
  documentReads,
  documentWrites,
  permanentCategories,
  type PolicyDocument,
  type DocumentWrite,
} from "./documents";

function parse<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input);
  if (!result.success)
    throw CliErrors.validationFailed(
      result.error.issues[0].message,
      zodDetails(result.error),
    );
  return result.data;
}
function contentType(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
    return "image/png";
  if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (/^GIF8[79]a$/.test(bytes.subarray(0, 6).toString())) return "image/gif";
  if (
    bytes.subarray(0, 4).toString() === "RIFF" &&
    bytes.subarray(8, 12).toString() === "WEBP"
  )
    return "image/webp";
  return "application/octet-stream";
}
function findDocument(docs: PolicyDocument[], id: string) {
  const doc = docs.find((d) => d.id === id);
  if (!doc)
    throw CliErrors.recordNotFound(
      "insurance",
      "Document not found on this policy.",
    );
  return doc;
}
export async function removePolicyFiles(db: Db, payload: unknown) {
  const keys = (payload as Policy).documents
    ?.filter((d) => d.kind === "file")
    .map((d) => d.id);
  if (keys?.length)
    await db.collection("content").deleteMany({
      module_type: "insurance_file",
      "payload.key": { $in: keys },
    });
}
async function load(ctx: Context) {
  const record = await loadTypedRecord(ctx.db, "insurance_policy", ctx.id);
  const p = record.payload as Policy;
  return {
    record,
    p,
    docs: documentsOf(p).map((d) => ({ ...d })),
    version: recordVersion(record),
  };
}
export async function downloadDocument(ctx: Context) {
  const { documentId } = parse(
    documentReads["download-document"],
    ctx.body?.input,
  );
  const { docs } = await load(ctx);
  const doc = findDocument(docs, documentId);
  if (doc.kind !== "file")
    throw CliErrors.invalidInput(
      "This is a link. Open it instead of downloading an upload.",
    );
  const blob = await ctx.db.collection("content").findOne({
    module_type: "insurance_file",
    "payload.key": doc.id,
    is_public: false,
  });
  if (!blob)
    throw CliErrors.recordNotFound(
      "insurance",
      "The uploaded file is unavailable.",
    );
  const bytes = Buffer.from(blob.payload.data, "base64");
  if (
    bytes.length !== doc.size ||
    bytes.toString("base64") !== blob.payload.data
  )
    throw CliErrors.conflict("The saved file is incomplete.");
  return {
    data: {
      ...doc,
      contentType: contentType(bytes),
      data: blob.payload.data as string,
    },
  };
}

export async function writeDocument(ctx: Context, action: DocumentWrite) {
  const { record, p, docs, version } = await load(ctx);
  if (!versionFormatValid(ctx.body?.version))
    throw CliErrors.invalidInput("Supply the observed policy version.");
  if (ctx.body.version !== version)
    throw CliErrors.conflict("The policy changed. Reload it and retry.");
  const input = ctx.body.input ?? {};
  let categories = [...(p.documentCategories ?? [])];
  const now = new Date().toISOString();
  let upload: { key: string; data: string } | undefined;
  let remove: PolicyDocument | undefined;
  switch (action) {
    case "create-category": {
      categories.push(parse(documentWrites[action], input).name);
      break;
    }
    case "rename-category":
    case "delete-category": {
      const parsed = parse<{ category: string; name?: string }>(
        documentWrites[action],
        input,
      );
      const previous = parsed.category;
      if (!categories.includes(previous))
        throw CliErrors.invalidInput(
          "Only an existing custom category can be renamed or deleted.",
        );
      const target = parsed.name ?? "Other";
      categories = parsed.name
        ? categories.map((c) => (c === previous ? target : c))
        : categories.filter((c) => c !== previous);
      for (const d of docs) if (d.category === previous) d.category = target;
      break;
    }
    case "upload-document": {
      const value = parse(documentWrites[action], input);
      if (value.category && !categoryNames(p).includes(value.category))
        throw CliErrors.invalidInput("Choose a category on this policy.");
      if (value.chunk) {
        const part = await acceptUploadPart(
          ctx.db,
          String(record._id),
          version,
          value,
        );
        if ("uploadId" in part)
          return {
            status: 202,
            data: { id: String(record._id), version, ...part },
          };
        value.data = part.data;
      }
      let file;
      try {
        file = parseWarrantyUpload(value);
      } catch {
        throw CliErrors.invalidInput(
          "Choose a non-empty file up to 5 MiB with a valid filename and base64 data.",
        );
      }
      const id = randomUUID();
      upload = { key: id, data: file.data };
      docs.push({
        id,
        name: value.name ?? file.filename,
        addedAt: now,
        category: value.category ?? permanentCategories[0],
        kind: "file",
        filename: file.filename,
        contentType: contentType(Buffer.from(file.data, "base64")),
        size: file.size,
      });
      break;
    }
    case "add-link": {
      const { name, category, url } = parse(documentWrites[action], input);
      docs.push({
        id: randomUUID(),
        kind: "link",
        addedAt: now,
        name,
        category: category ?? permanentCategories[0],
        url,
      });
      break;
    }
    case "update-document": {
      const { documentId, name, category, url } = parse(
        documentWrites[action],
        input,
      );
      const doc = findDocument(docs, documentId);
      if (!name && !category && !url)
        throw CliErrors.invalidInput("Provide a name, category or link.");
      if (name) doc.name = name;
      if (category) doc.category = category;
      if (url) {
        if (doc.kind !== "link")
          throw CliErrors.invalidInput("Only links have an editable URL.");
        doc.url = url;
      }
      break;
    }
    case "delete-document": {
      const { documentId } = parse(documentWrites[action], input);
      remove = findDocument(docs, documentId);
      docs.splice(docs.indexOf(remove), 1);
      break;
    }
  }
  // A pre-library HTTPS link becomes a regular named document on the first edit.
  for (const d of docs) if (d.id === "legacy") d.id = randomUUID();
  const payload = parse(PolicySchema, {
    ...p,
    document: "",
    documentCategories: categories,
    documents: docs,
  });
  const content = ctx.db.collection("content");
  if (upload)
    await content.insertOne({
      module_type: "insurance_file",
      payload: upload,
      is_public: false,
      created_at: now,
      updated_at: now,
    });
  let updated;
  try {
    updated = await casUpdateRecord(ctx.db, record, version, {
      payload,
      is_public: false,
    });
  } catch (error) {
    // Only a definite failed compare-and-swap means the new bytes are unreferenced.
    if (
      upload &&
      error instanceof CliApiError &&
      error.failure.code === "CONFLICT"
    )
      await content.deleteMany({
        module_type: "insurance_file",
        "payload.key": upload.key,
      });
    throw error;
  }
  if (remove?.kind === "file")
    await removePolicyFiles(ctx.db, { documents: [remove] });
  return { data: updated };
}

export function documentHandlers() {
  const write = (action: DocumentWrite) => (ctx: Context) =>
    writeDocument(ctx, action);
  return {
    "create-category": write("create-category"),
    "rename-category": write("rename-category"),
    "delete-category": write("delete-category"),
    "upload-document": write("upload-document"),
    "add-link": write("add-link"),
    "update-document": write("update-document"),
    "delete-document": write("delete-document"),
    "download-document": downloadDocument,
    async "view-document"(ctx: Context) {
      const { documentId } = parse(
        documentReads["view-document"],
        ctx.body?.input,
      );
      const { docs, version } = await load(ctx);
      const doc = findDocument(docs, documentId);
      return {
        data: {
          ...doc,
          version,
          path: "/admin/insurance?id=" + ctx.id + "&document=" + doc.id,
        },
      };
    },
    async "document-categories"(ctx: Context) {
      parse(documentReads["document-categories"], ctx.body?.input ?? {});
      const { docs, p, version } = await load(ctx);
      return {
        data: categoryNames(p).map((name) => ({
          name,
          permanent: !(p.documentCategories ?? []).includes(name),
          count: docs.filter((d) => d.category === name).length,
          version,
        })),
        nextCursor: null,
      };
    },
    async documents(ctx: Context) {
      const { category, search } = parse(
        documentReads.documents,
        ctx.body?.input ?? {},
      );
      const { docs, p, version } = await load(ctx);
      if (category && !categoryNames(p).includes(category))
        throw CliErrors.invalidInput("Unknown document category.");
      return {
        data: docs
          .filter(
            (d) =>
              (!category || category === d.category) &&
              (!search ||
                [d.name, d.category, d.kind === "file" ? d.filename : ""].some(
                  (field) => field.toLowerCase().includes(search.toLowerCase()),
                )),
          )
          .map((d) => ({ ...d, version })),
        nextCursor: null,
      };
    },
  };
}
