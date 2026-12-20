import { ZodError } from "zod";
import {
  activeNotes,
  changeNote,
  compact,
  createNote,
  loadNote,
  notes,
  present,
  Change,
} from "@/modules/notes/store";
import { CliErrors, zodDetails } from "../errors";
import { decodeCursor, filterFingerprint, parseLimit } from "../version";
import {
  hasMatchingTag,
  matchesSearchFields,
  paginateFilteredRecords,
  parseDeclaredFilters,
  type ContentActionContext,
} from "./content";

async function write(
  ctx: ContentActionContext,
  action: "create" | "update" | "append",
) {
  const input = ctx.body?.input;
  try {
    if (action === "create")
      return { data: await createNote(ctx.db, input), status: 201 };
    const change = Change.parse({ action, input });
    return {
      data: await changeNote(ctx.db, ctx.id, ctx.body?.version, change),
    };
  } catch (error) {
    if (error instanceof ZodError)
      throw CliErrors.validationFailed(
        "Invalid note input.",
        zodDetails(error),
        { hint: "Run lifeos describe notes." },
      );
    throw error;
  }
}

export function createNotesAdapter() {
  return {
    async list({ db, query }: ContentActionContext) {
      const filters = parseDeclaredFilters(query, ["search", "tag"]);
      const fingerprint = filterFingerprint(filters);
      const limit = parseLimit(query.get("limit"));
      const token = query.get("cursor");
      const cursor = token
        ? decodeCursor(token, "notes", fingerprint)
        : undefined;
      const rows = await notes(db)
        .find(activeNotes, { projection: compact })
        .toArray();
      return paginateFilteredRecords(
        rows.filter(
          ({ payload }) =>
            hasMatchingTag(payload.tags, filters.tag) &&
            matchesSearchFields([payload.name, payload.body], filters.search),
        ),
        { resource: "notes", limit, cursor, fingerprint },
      );
    },
    async get({ db, id }: ContentActionContext) {
      const doc = await loadNote(db, id);
      if (doc.payload.trashed) throw CliErrors.recordNotFound("notes");
      return { data: present(doc) };
    },
    create: (ctx: ContentActionContext) => write(ctx, "create"),
    update: (ctx: ContentActionContext) => write(ctx, "update"),
    append: (ctx: ContentActionContext) => write(ctx, "append"),
  };
}
