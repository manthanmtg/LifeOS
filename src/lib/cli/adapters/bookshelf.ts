import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import { BookSchema } from "@/lib/schemas";
import { CliErrors, zodDetails } from "../errors";
import {
  contentIdValid,
  decodeCursor,
  encodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  subdocumentVersion,
  versionFormatValid,
  type ContentRecord,
  type CursorPayload,
} from "../version";
import {
  createContentAdapter,
  parseDeclaredFilters,
  type ContentActionContext,
} from "./content";

const BOOK_STATUSES = [
  "want_to_read",
  "reading",
  "completed",
  "abandoned",
] as const;

const CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_BOOKSHELF_SETTINGS = {
  defaultStatus: "want_to_read" as (typeof BOOK_STATUSES)[number],
  yearlyGoal: 0,
};

function normalizeBookDate(value: string): string {
  const trimmed = value.trim();
  if (CALENDAR_DATE_RE.test(trimmed)) {
    const probe = new Date(`${trimmed}T00:00:00.000Z`);
    if (
      Number.isNaN(probe.getTime()) ||
      probe.toISOString().slice(0, 10) !== trimmed
    ) {
      throw CliErrors.invalidInput(`"${value}" is not a real calendar date.`);
    }
    return `${trimmed}T00:00:00.000Z`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime()) || !/Z$|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    throw CliErrors.invalidInput(
      `"${value}" must be YYYY-MM-DD or an ISO datetime with an offset.`,
    );
  }
  return parsed.toISOString();
}

const BookDateInputSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (CALENDAR_DATE_RE.test(value)) {
      const probe = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(probe.getTime()) &&
        probe.toISOString().slice(0, 10) === value
      );
    }
    return (
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) &&
      /Z$|[+-]\d{2}:\d{2}$/.test(value) &&
      !Number.isNaN(new Date(value).getTime())
    );
  }, "Use YYYY-MM-DD or an ISO datetime with an offset.");

export const BookCreateInputSchema = BookSchema.extend({
  started_at: BookDateInputSchema.optional(),
  finished_at: BookDateInputSchema.optional(),
}).strict();

export const BookUpdateInputSchema = BookCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const BookProgressInputSchema = z
  .object({
    current_page: z.number().int().min(0),
    total_pages: z.number().int().positive().max(50000).optional(),
    status: z.enum(BOOK_STATUSES).optional(),
  })
  .strict();

export const BookshelfSettingsInputSchema = z
  .object({
    defaultStatus: z.enum(BOOK_STATUSES).optional(),
    yearlyGoal: z.number().int().min(0).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one settings field to update.",
  );

function docIdString(rawId: unknown): string {
  if (typeof rawId === "string") return rawId;
  if (rawId instanceof ObjectId) return rawId.toHexString();
  if (
    typeof rawId === "object" &&
    rawId !== null &&
    "buffer" in rawId &&
    (rawId as { buffer: unknown }).buffer instanceof Uint8Array
  ) {
    return new ObjectId((rawId as { buffer: Uint8Array }).buffer).toHexString();
  }
  return String(rawId);
}

function withNormalizedId(record: ContentRecord): ContentRecord {
  const idStr = docIdString(record._id);
  return contentIdValid(idStr)
    ? { ...record, _id: new ObjectId(idStr) }
    : record;
}

function paginateBooks(
  records: ContentRecord[],
  options: {
    limit: number;
    cursor?: CursorPayload;
    fingerprint: string;
  },
) {
  const sorted = [...records]
    .map(withNormalizedId)
    .sort((a, b) => docIdString(b._id).localeCompare(docIdString(a._id)));
  const afterCursor = options.cursor
    ? sorted.filter((record) => docIdString(record._id) < options.cursor!.k)
    : sorted;
  const page = afterCursor.slice(0, options.limit);
  const hasMore = afterCursor.length > options.limit;
  const nextCursor =
    hasMore && page.length > 0
      ? encodeCursor({
          v: 1,
          r: "bookshelf",
          k: docIdString(page[page.length - 1]._id),
          f: options.fingerprint,
        })
      : null;
  return {
    data: page.map(projectRecord),
    nextCursor,
  };
}

async function readBookshelfSettings(db: Db) {
  const doc = await db
    .collection<{
      _id: string;
      bookshelfSettings?: Record<string, unknown>;
    }>("system")
    .findOne({ _id: "global" });
  const raw = doc?.bookshelfSettings;
  const rawStatus = raw?.defaultStatus;
  const defaultStatus = BOOK_STATUSES.includes(
    rawStatus as (typeof BOOK_STATUSES)[number],
  )
    ? (rawStatus as (typeof BOOK_STATUSES)[number])
    : DEFAULT_BOOKSHELF_SETTINGS.defaultStatus;
  const yearlyGoal =
    typeof raw?.yearlyGoal === "number" &&
    Number.isInteger(raw.yearlyGoal) &&
    raw.yearlyGoal >= 0
      ? raw.yearlyGoal
      : DEFAULT_BOOKSHELF_SETTINGS.yearlyGoal;
  return {
    raw,
    settings: { defaultStatus, yearlyGoal },
  };
}

function validatePageBounds(currentPage: unknown, totalPages: unknown): void {
  if (
    typeof totalPages === "number" &&
    typeof currentPage === "number" &&
    currentPage > totalPages
  ) {
    throw CliErrors.validationFailed(
      "Current page cannot exceed total pages.",
      [
        {
          path: "current_page",
          message: "Current page cannot exceed total pages",
        },
      ],
    );
  }
}

export function createBookshelfAdapter() {
  const crud = createContentAdapter({
    resource: "bookshelf",
    contentType: "book",
  });

  function normalizeInput(input: Record<string, unknown>) {
    const next = { ...input };
    if (typeof next.started_at === "string") {
      next.started_at = normalizeBookDate(next.started_at);
    }
    if (typeof next.finished_at === "string") {
      next.finished_at = normalizeBookDate(next.finished_at);
    }
    return next;
  }

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "status",
        "tag",
        "rating",
        "search",
      ]);
      if (
        filters.status &&
        !BOOK_STATUSES.includes(
          filters.status as (typeof BOOK_STATUSES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `status must be one of: ${BOOK_STATUSES.join(", ")}.`,
        );
      }
      let ratingFilter: number | undefined;
      if (filters.rating !== undefined) {
        const parsed = Number(filters.rating);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
          throw CliErrors.invalidInput(
            "rating must be an integer from 1 to 5.",
          );
        }
        ratingFilter = parsed;
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "bookshelf",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.status) extraFilter["payload.status"] = filters.status;
      if (ratingFilter !== undefined) {
        extraFilter["payload.rating"] = ratingFilter;
      }

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "bookshelf",
          moduleType: "book",
          limit,
          cursor,
          fingerprint,
          extraFilter,
        });
        return {
          data: records.map((record) =>
            projectRecord(withNormalizedId(record)),
          ),
          nextCursor,
        };
      }

      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "book", ...extraFilter })
        .toArray()) as ContentRecord[];
      const tagNeedle = filters.tag?.trim().toLocaleLowerCase("en-US");
      const searchNeedle = filters.search?.trim().toLocaleLowerCase("en-US");
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        if (
          tagNeedle &&
          !tags.some(
            (t) =>
              typeof t === "string" &&
              t.toLocaleLowerCase("en-US") === tagNeedle,
          )
        ) {
          return false;
        }
        if (searchNeedle) {
          const fields: unknown[] = [
            payload.title,
            payload.author,
            payload.isbn,
            payload.summary,
            payload.notes,
            ...tags,
          ];
          return fields.some(
            (field) =>
              typeof field === "string" &&
              field.toLocaleLowerCase("en-US").includes(searchNeedle),
          );
        }
        return true;
      });
      return paginateBooks(matched, { limit, cursor, fingerprint });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.create(ctx);
      }
      const next = normalizeInput(input);
      if (next.status === undefined) {
        const { settings } = await readBookshelfSettings(ctx.db);
        next.status = settings.defaultStatus;
      }
      if (next.status === "reading" && next.started_at === undefined) {
        next.started_at = new Date().toISOString();
      }
      if (next.status === "completed" && next.finished_at === undefined) {
        next.finished_at = new Date().toISOString();
      }
      validatePageBounds(next.current_page ?? 0, next.total_pages);
      return crud.create({
        ...ctx,
        body: { ...ctx.body, input: next },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.update(ctx);
      }
      const next = normalizeInput(input);
      if (next.current_page !== undefined || next.total_pages !== undefined) {
        const current = (await crud.get(ctx)).data.payload as Record<
          string,
          unknown
        >;
        validatePageBounds(
          next.current_page ?? current.current_page ?? 0,
          next.total_pages ?? current.total_pages,
        );
      }
      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: next },
      });
    },

    async "update-progress"(ctx: ContentActionContext) {
      const parsed = BookProgressInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Progress update failed validation.",
          zodDetails(parsed.error),
        );
      }
      const current = (await crud.get(ctx)).data.payload as Record<
        string,
        unknown
      >;
      const totalPages = parsed.data.total_pages ?? current.total_pages;
      validatePageBounds(parsed.data.current_page, totalPages);

      const updateInput: Record<string, unknown> = {
        current_page: parsed.data.current_page,
      };
      if (parsed.data.total_pages !== undefined) {
        updateInput.total_pages = parsed.data.total_pages;
      }
      let nextStatus = parsed.data.status;
      if (
        nextStatus === undefined &&
        typeof totalPages === "number" &&
        parsed.data.current_page === totalPages
      ) {
        nextStatus = "completed";
      } else if (
        nextStatus === undefined &&
        parsed.data.current_page > 0 &&
        current.status === "want_to_read"
      ) {
        nextStatus = "reading";
      }
      if (nextStatus !== undefined) {
        updateInput.status = nextStatus;
        if (nextStatus === "reading" && !current.started_at) {
          updateInput.started_at = new Date().toISOString();
        }
        if (nextStatus === "completed" && !current.finished_at) {
          updateInput.finished_at = new Date().toISOString();
        }
      }
      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: updateInput },
      });
    },

    async "settings-get"(ctx: ContentActionContext) {
      const { raw, settings } = await readBookshelfSettings(ctx.db);
      return {
        data: {
          version: subdocumentVersion(raw),
          settings,
        },
      };
    },

    async "settings-update"(ctx: ContentActionContext) {
      if (!versionFormatValid(ctx.body?.version)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      }
      const parsed = BookshelfSettingsInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Settings update failed validation.",
          zodDetails(parsed.error),
        );
      }
      const collection = ctx.db.collection<{
        _id: string;
        bookshelfSettings?: Record<string, unknown>;
      }>("system");
      const { raw, settings: current } = await readBookshelfSettings(ctx.db);
      if (subdocumentVersion(raw) !== ctx.body?.version) {
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      }
      const nextSettings = { ...current, ...parsed.data };
      const updated = await collection.findOneAndUpdate(
        { _id: "global", bookshelfSettings: raw },
        { $set: { bookshelfSettings: nextSettings } },
        { returnDocument: "after" },
      );
      if (!updated) {
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      }
      return {
        data: {
          version: subdocumentVersion(nextSettings),
          settings: nextSettings,
        },
      };
    },
  };
}
