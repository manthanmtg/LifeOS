/**
 * Expenses adapter (wave A) — the first vertical slice of the CLI.
 *
 * Reads and writes the same private `expense` records as the web client in
 * `src/modules/expenses/hooks/useExpenseData.ts`; `src/lib/schemas.ts`
 * `ExpenseSchema` stays authoritative. Recurrence provenance
 * (`is_recurring`, `recurring_source_id`) is server-owned: CLI writes never
 * touch it, and merely listing never triggers the recurring sweep.
 */

import type { Db, WithId, Document } from "mongodb";
import { ObjectId } from "mongodb";
import { ExpenseSchema, ExpenseScheduleInputSchema } from "@/lib/schemas";
import {
  createExpenseSchedule,
  deleteExpenseSchedule,
  listExpenseSchedules,
  updateExpenseSchedule,
} from "@/lib/expenses/schedules";
import { postRecurringExpenses } from "@/lib/expenses/post-recurring";
import { CliErrors, zodDetails } from "@/lib/cli/errors";
import {
  conditionFilter,
  contentIdValid,
  decodeCursor,
  encodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  recordVersion,
  stripUndefinedDeep,
  subdocumentVersion,
  versionFormatValid,
  type ContentRecord,
  type CursorPayload,
} from "@/lib/cli/version";
import {
  ExpenseCreateInputSchema,
  ExpenseSettingsUpdateInputSchema,
  ExpenseSummaryInputSchema,
  ExpenseUpdateInputSchema,
} from "@/lib/cli/catalog";
import {
  canonicalExpenseCategory,
  normalizeExpenseSettings,
} from "@/modules/expenses/lib/settings-migration";
import { expensesToCsv } from "@/modules/expenses/lib/csv";

const EXPENSE_TYPE = "expense";

/** Editable payload fields (everything else is server-owned). */
const EDITABLE_FIELDS = [
  "amount",
  "currency",
  "description",
  "merchant",
  "account",
  "category",
  "subcategory",
  "tags",
  "date",
  "type",
  "receipt_url",
] as const;

/** Recurrence provenance and system fields rejected on writes. */
const FORBIDDEN_INPUT_FIELDS = [
  "is_recurring",
  "recurring_source_id",
  "module_type",
  "is_public",
  "created_at",
  "updated_at",
  "_id",
];

export interface ExpensesActionContext {
  db: Db;
  query: URLSearchParams;
  body: { input?: Record<string, unknown>; version?: string } | null;
  id?: string;
}

async function readExpenseSettings(db: Db): Promise<{
  raw: unknown;
  normalized: ReturnType<typeof normalizeExpenseSettings>;
}> {
  const system = await db
    .collection<{ _id?: string; expenseSettings?: unknown }>("system")
    .findOne({ _id: "global" });
  const raw = system?.expenseSettings ?? undefined;
  return {
    raw,
    normalized: normalizeExpenseSettings(
      raw as Parameters<typeof normalizeExpenseSettings>[0],
    ),
  };
}

/** Convert a CLI date (YYYY-MM-DD or ISO datetime) to a stored ISO instant. */
export function normalizeExpenseDate(value: string): string {
  const calendar = /^\d{4}-\d{2}-\d{2}$/.exec(value);
  if (calendar) {
    // Reject impossible dates before parsing.
    const probe = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(probe.getTime()) ||
      probe.toISOString().slice(0, 10) !== value
    ) {
      throw CliErrors.invalidInput(`"${value}" is not a real calendar date.`);
    }
    // Midnight UTC, exactly as the web form stores it.
    return `${value}T00:00:00.000Z`;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime()) || !/Z$|[+-]\d{2}:\d{2}$/.test(value)) {
    throw CliErrors.invalidInput(
      `"${value}" must be YYYY-MM-DD or an ISO datetime with an offset.`,
    );
  }
  return parsed.toISOString();
}

function requireId(ctx: ExpensesActionContext): string {
  if (!ctx.id || !contentIdValid(ctx.id)) {
    throw CliErrors.invalidInput("A 24-hex expense id is required.");
  }
  return ctx.id;
}

function requireVersion(ctx: ExpensesActionContext): string {
  const version = ctx.body?.version;
  if (!versionFormatValid(version)) {
    throw CliErrors.invalidInput(
      "An observed `version` token is required for this operation.",
    );
  }
  return version;
}

async function loadExpense(db: Db, id: string): Promise<ContentRecord | null> {
  const collection = db.collection("content");
  const record = await collection.findOne({
    _id: new ObjectId(id),
    module_type: EXPENSE_TYPE,
  });
  return record as ContentRecord | null;
}

function requireExpense(record: ContentRecord | null): ContentRecord {
  if (!record) {
    // Wrong module id or missing id produce the same response.
    throw CliErrors.recordNotFound("expenses", "Expense not found.");
  }
  return record;
}

const EXPENSE_ACCOUNTS = [
  "Cash",
  "Debit Card",
  "Credit Card",
  "Bank Transfer",
  "UPI",
  "Other",
] as const;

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

function matchesExpenseSearch(record: ContentRecord, needle: string): boolean {
  const payload = (record.payload ?? {}) as Record<string, unknown>;
  const fields: unknown[] = [
    payload.description,
    payload.merchant,
    payload.category,
    payload.subcategory,
  ];
  if (Array.isArray(payload.tags)) {
    fields.push(...payload.tags);
  }
  return fields.some(
    (field) =>
      typeof field === "string" &&
      field.toLocaleLowerCase("en-US").includes(needle),
  );
}

function paginateExpenseMatches(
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
          r: "expenses",
          k: docIdString(page[page.length - 1]._id),
          f: options.fingerprint,
        })
      : null;
  return {
    data: page.map(projectRecord),
    nextCursor,
  };
}

/** Shared expense list filters (list and export). */
function parseExpenseFilters(query: URLSearchParams): {
  filters: Record<string, string>;
  extraFilter: Record<string, unknown>;
} {
  const filters: Record<string, string> = {};
  for (const key of [
    "category",
    "type",
    "currency",
    "account",
    "from",
    "to",
    "search",
  ]) {
    const value = query.get(key);
    if (value !== null && value !== "") filters[key] = value;
  }
  const unknown = [...query.keys()].filter(
    (key) =>
      ![
        "category",
        "type",
        "currency",
        "account",
        "from",
        "to",
        "search",
        "cursor",
        "limit",
        "id",
        "parentId",
      ].includes(key),
  );
  if (unknown.length > 0) {
    throw CliErrors.invalidInput(
      `Unknown filter parameter(s): ${unknown.join(", ")}.`,
    );
  }
  if (filters.type && !["income", "expense"].includes(filters.type)) {
    throw CliErrors.invalidInput('type must be "income" or "expense".');
  }
  if (
    filters.account &&
    !EXPENSE_ACCOUNTS.includes(
      filters.account as (typeof EXPENSE_ACCOUNTS)[number],
    )
  ) {
    throw CliErrors.invalidInput(
      `account must be one of: ${EXPENSE_ACCOUNTS.join(", ")}.`,
    );
  }
  if (filters.from && !/^\d{4}-\d{2}-\d{2}$/.test(filters.from)) {
    throw CliErrors.invalidInput("from must be YYYY-MM-DD.");
  }
  if (filters.to && !/^\d{4}-\d{2}-\d{2}$/.test(filters.to)) {
    throw CliErrors.invalidInput("to must be YYYY-MM-DD.");
  }
  if (filters.from && filters.to && filters.from >= filters.to) {
    throw CliErrors.invalidInput(
      "The from date must be before the exclusive to date.",
    );
  }

  const extraFilter: Record<string, unknown> = {};
  if (filters.category) extraFilter["payload.category"] = filters.category;
  if (filters.type) extraFilter["payload.type"] = filters.type;
  if (filters.currency) extraFilter["payload.currency"] = filters.currency;
  if (filters.account) extraFilter["payload.account"] = filters.account;
  const dateRange: Record<string, unknown> = {};
  if (filters.from) {
    dateRange.$gte = `${filters.from}T00:00:00.000Z`;
  }
  if (filters.to) {
    dateRange.$lt = `${filters.to}T00:00:00.000Z`;
  }
  if (Object.keys(dateRange).length > 0) {
    extraFilter["payload.date"] = dateRange;
  }
  return { filters, extraFilter };
}

export function createExpensesAdapter() {
  return {
    async "list-schedules"(ctx: ExpensesActionContext) {
      return { data: { schedules: await listExpenseSchedules(ctx.db) } };
    },
    async "create-schedule"(ctx: ExpensesActionContext) {
      const parsed = ExpenseScheduleInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Invalid expense schedule.",
          parsed.error.flatten(),
        );
      return {
        data: await createExpenseSchedule(ctx.db, parsed.data),
        status: 201,
      };
    },
    async "update-schedule"(ctx: ExpensesActionContext) {
      const parsed = ExpenseScheduleInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Invalid expense schedule.",
          parsed.error.flatten(),
        );
      const version = ctx.body?.version;
      if (!ctx.id || !version || !Number.isFinite(Date.parse(version))) {
        throw CliErrors.invalidInput(
          "Provide a schedule ID and the version from list-schedules.",
        );
      }
      const updated = await updateExpenseSchedule(
        ctx.db,
        ctx.id,
        version,
        parsed.data,
      );
      if (!updated)
        throw CliErrors.conflict(
          "Schedule changed. Run list-schedules and try again.",
        );
      return { data: updated };
    },
    async "post-recurring"(ctx: ExpensesActionContext) {
      return { data: await postRecurringExpenses(ctx.db) };
    },
    async "delete-schedule"(ctx: ExpensesActionContext) {
      const id = ctx.id;
      const version = ctx.body?.version;
      if (!id || !version || !Number.isFinite(Date.parse(version))) {
        throw CliErrors.invalidInput(
          "Provide a schedule ID and the version from list-schedules.",
        );
      }
      const deleted = await deleteExpenseSchedule(ctx.db, id, version);
      if (!deleted)
        throw CliErrors.conflict(
          "Schedule changed or already deleted. Run list-schedules and try again.",
        );
      return { data: { id, deleted: true } };
    },

    async list(ctx: ExpensesActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const { filters, extraFilter } = parseExpenseFilters(ctx.query);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "expenses",
            fingerprint,
          )
        : undefined;
      if (filters.search) {
        const needle = filters.search.trim().toLocaleLowerCase("en-US");
        const all = (await ctx.db
          .collection<ContentRecord>("content")
          .find({ module_type: EXPENSE_TYPE, ...extraFilter })
          .toArray()) as ContentRecord[];
        const matched = all.filter((record) =>
          matchesExpenseSearch(record, needle),
        );
        return paginateExpenseMatches(matched, { limit, cursor, fingerprint });
      }
      const { records, nextCursor } = await fetchContentPage(ctx.db, {
        resource: "expenses",
        moduleType: EXPENSE_TYPE,
        limit,
        cursor,
        fingerprint,
        extraFilter,
      });
      return {
        data: records.map((record) => projectRecord(withNormalizedId(record))),
        nextCursor,
      };
    },

    async get(ctx: ExpensesActionContext) {
      const id = requireId(ctx);
      const record = requireExpense(await loadExpense(ctx.db, id));
      return { data: projectRecord(record) };
    },

    async create(ctx: ExpensesActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      for (const field of FORBIDDEN_INPUT_FIELDS) {
        if (field in input) {
          throw CliErrors.invalidInput(
            `Field "${field}" is server-owned and cannot be set through the CLI.`,
          );
        }
      }

      const parsedInput = ExpenseCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Expense failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      const input_ = parsedInput.data;

      // Normalized per-installation defaults apply before schema defaults.
      const { normalized: settings } = await readExpenseSettings(ctx.db);
      const currency = input_.currency ?? settings.defaultCurrency;
      const account = input_.account ?? settings.defaultAccount;

      const payload = ExpenseSchema.parse({
        amount: input_.amount,
        currency,
        description: input_.description,
        merchant: input_.merchant,
        account,
        category: input_.category,
        subcategory: input_.subcategory,
        tags: input_.tags ?? [],
        date: normalizeExpenseDate(
          input_.date ?? new Date().toISOString().slice(0, 10),
        ),
        type: input_.type ?? "expense",
        is_recurring: false,
        receipt_url: input_.receipt_url,
      });

      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(payload);
      const doc = {
        module_type: EXPENSE_TYPE,
        is_public: false,
        created_at: now,
        updated_at: now,
        payload: storedPayload,
      };
      const result = await ctx.db.collection("content").insertOne(doc as never);
      return {
        status: 201,
        data: {
          id: String(result.insertedId),
          version: recordVersion({
            payload: storedPayload,
            is_public: false,
            created_at: now,
            updated_at: now,
          }),
          is_public: false,
          created_at: now,
          updated_at: now,
          payload: storedPayload,
        },
      };
    },

    async update(ctx: ExpensesActionContext) {
      const id = requireId(ctx);
      const submittedVersion = requireVersion(ctx);
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const touched = Object.keys(input);
      if (touched.length === 0) {
        throw CliErrors.invalidInput("Provide at least one field to update.");
      }
      for (const field of FORBIDDEN_INPUT_FIELDS) {
        if (field in input) {
          throw CliErrors.invalidInput(
            `Field "${field}" is server-owned and cannot be changed through the CLI.`,
          );
        }
      }
      for (const field of touched) {
        if (!(EDITABLE_FIELDS as readonly string[]).includes(field)) {
          throw CliErrors.invalidInput(
            `Field "${field}" is not an editable expense field.`,
          );
        }
      }

      const record = requireExpense(await loadExpense(ctx.db, id));
      if (recordVersion(record) !== submittedVersion) {
        throw CliErrors.conflict(
          "The expense changed since it was observed. Get the current record and retry.",
        );
      }

      const parsedInput = ExpenseUpdateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Expense failed validation.",
          zodDetails(parsedInput.error),
        );
      }

      // Legacy rows written by the web client may carry BSON null for
      // optional fields; the schema treats absent and null identically for
      // these, so normalize before merging and validating.
      const stored = Object.fromEntries(
        Object.entries(record.payload as Record<string, unknown>).filter(
          ([, value]) => value !== null,
        ),
      );
      const merged: Record<string, unknown> = { ...stored };
      const updateInput = parsedInput.data as Record<string, unknown>;
      for (const field of EDITABLE_FIELDS) {
        if (field in updateInput) {
          merged[field] = updateInput[field];
        }
      }
      if ("date" in updateInput) {
        merged.date = normalizeExpenseDate(String(updateInput.date));
      }

      const payload = stripUndefinedDeep(ExpenseSchema.parse(merged));

      const now = new Date().toISOString();
      const updated = await ctx.db
        .collection("content")
        .findOneAndUpdate(
          conditionFilter(record),
          { $set: { updated_at: now, payload } },
          { returnDocument: "after" },
        );
      if (!updated) {
        throw CliErrors.conflict(
          "The expense changed since it was observed. Get the current record and retry.",
        );
      }
      return {
        data: projectRecord(updated as ContentRecord),
      };
    },

    async delete(ctx: ExpensesActionContext) {
      const id = requireId(ctx);
      const submittedVersion = requireVersion(ctx);
      const record = requireExpense(await loadExpense(ctx.db, id));
      if (recordVersion(record) !== submittedVersion) {
        throw CliErrors.conflict(
          "The expense changed since it was observed. Get the current record and retry.",
        );
      }
      const deleted = await ctx.db
        .collection("content")
        .findOneAndDelete(conditionFilter(record));
      if (!deleted) {
        throw CliErrors.conflict(
          "The expense changed since it was observed. Get the current record and retry.",
        );
      }
      return { data: { id, deleted: true } };
    },

    /** Read-only normalized defaults from system.global.expenseSettings. */
    async defaults(ctx: ExpensesActionContext) {
      const { normalized: settings } = await readExpenseSettings(ctx.db);
      return {
        data: {
          currency: settings.defaultCurrency,
          account: settings.defaultAccount,
          categories: settings.categories.map((category) => ({
            name: category.name,
            subcategories: category.subcategories,
          })),
          monthStartDay: settings.monthStartDay,
        },
      };
    },

    /**
     * Read-mode summary for one billing month, grouped by currency so an
     * income and an expense in different currencies stay distinct.
     */
    async summary(ctx: ExpensesActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsed = ExpenseSummaryInputSchema.safeParse(input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Summary parameters failed validation.",
          zodDetails(parsed.error),
        );
      }
      const { month, currency } = parsed.data;
      const [yearRaw, monthRaw] = month.split("-");
      const year = Number(yearRaw);
      const monthIndex = Number(monthRaw) - 1;
      if (monthIndex < 0 || monthIndex > 11) {
        throw CliErrors.invalidInput("month must be between 01 and 12.");
      }

      const { normalized: settings } = await readExpenseSettings(ctx.db);
      const monthStartDay = settings.monthStartDay || 1;

      // Period bounds mirror the dashboard period math (stats.toPeriod):
      // a period starts on monthStartDay; entries dated before it belong to
      // the previous period. Day extraction uses UTC because stored dates
      // are midnight UTC instants.
      const start = new Date(Date.UTC(year, monthIndex, monthStartDay));
      const end = new Date(Date.UTC(year, monthIndex + 1, monthStartDay));

      const records = (await ctx.db
        .collection("content")
        .find({
          module_type: EXPENSE_TYPE,
          "payload.date": {
            $gte: start.toISOString(),
            $lt: end.toISOString(),
          },
        })
        .toArray()) as Array<
        WithId<Document> & { payload: Record<string, unknown> }
      >;

      const periodOf = (dateISO: string) => {
        const d = new Date(dateISO);
        let y = d.getUTCFullYear();
        let m = d.getUTCMonth();
        if (d.getUTCDate() < monthStartDay) {
          m -= 1;
          if (m < 0) {
            m = 11;
            y -= 1;
          }
        }
        return { year: y, month: m };
      };
      const target = { year, month: monthIndex };
      const inPeriod = records.filter((record) => {
        const period = periodOf(String(record.payload.date));
        return period.year === target.year && period.month === target.month;
      });

      const grouped = new Map<
        string,
        {
          currency: string;
          income: number;
          expense: number;
          categories: Map<string, number>;
        }
      >();
      for (const record of inPeriod) {
        const recordCurrency = String(record.payload.currency || "USD");
        if (currency && recordCurrency !== currency) continue;
        const direction =
          record.payload.type === "income" ? "income" : "expense";
        const bucket = grouped.get(recordCurrency) ?? {
          currency: recordCurrency,
          income: 0,
          expense: 0,
          categories: new Map<string, number>(),
        };
        const amount = Number(record.payload.amount) || 0;
        if (direction === "income") {
          bucket.income += amount;
        } else {
          bucket.expense += amount;
          const category =
            canonicalExpenseCategory(
              String(record.payload.category || "Other"),
              settings.categories,
            ) || "Other";
          bucket.categories.set(
            category,
            (bucket.categories.get(category) ?? 0) + amount,
          );
        }
        grouped.set(recordCurrency, bucket);
      }

      return {
        data: {
          month,
          monthStartDay,
          period: { start: start.toISOString(), end: end.toISOString() },
          currencies: [...grouped.values()]
            .map((bucket) => ({
              currency: bucket.currency,
              income: bucket.income,
              expense: bucket.expense,
              net: bucket.income - bucket.expense,
              categories: [...bucket.categories.entries()]
                .map(([name, value]) => ({ name, value }))
                .sort((a, b) => b.value - a.value),
            }))
            .sort((a, b) => a.currency.localeCompare(b.currency)),
        },
      };
    },

    /** Read-mode CSV export over the same filters as list (documented cap). */
    async export(ctx: ExpensesActionContext) {
      const EXPORT_ROW_CAP = 5000;
      const { filters, extraFilter } = parseExpenseFilters(ctx.query);
      const cursor = ctx.db
        .collection("content")
        .find({ module_type: EXPENSE_TYPE, ...extraFilter })
        .sort([["_id", -1 as const]]);
      const fetched = (
        filters.search
          ? await cursor.toArray()
          : await cursor.limit(EXPORT_ROW_CAP + 1).toArray()
      ) as ContentRecord[];
      const records = filters.search
        ? fetched.filter((record) =>
            matchesExpenseSearch(
              record,
              filters.search.trim().toLocaleLowerCase("en-US"),
            ),
          )
        : fetched;

      if (records.length > EXPORT_ROW_CAP) {
        throw CliErrors.invalidInput(
          `Export exceeds the ${EXPORT_ROW_CAP}-row cap; narrow the date range or filters.`,
          { details: { cap: EXPORT_ROW_CAP } },
        );
      }

      const expenses = records.map((record) => ({
        _id: docIdString(record._id),
        payload: record.payload as never,
        created_at: record.created_at,
      }));
      const csv = expensesToCsv(expenses);
      return {
        data: {
          filename: `lifeos-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
          rowCount: records.length,
          csv,
        },
      };
    },

    /** Read-only normalized settings with a CAS version token. */
    async "settings-get"(ctx: ExpensesActionContext) {
      const { raw, normalized } = await readExpenseSettings(ctx.db);
      return {
        data: {
          version: subdocumentVersion(raw),
          settings: {
            monthlyBudget: normalized.monthlyBudget,
            categoryBudgets: normalized.categoryBudgets,
            defaultCurrency: normalized.defaultCurrency,
            defaultAccount: normalized.defaultAccount,
            monthStartDay: normalized.monthStartDay,
            timezone: normalized.timezone,
            trackIncome: normalized.trackIncome,
            trackBudgets: normalized.trackBudgets,
            categories: normalized.categories.map((category) => ({
              name: category.name,
              subcategories: category.subcategories,
            })),
          },
        },
      };
    },

    /**
     * Settings update with a field allowlist and a compare-and-set on the
     * original expenseSettings subdocument. Presentation choices (theme,
     * number format) stay in the browser.
     */
    async "settings-update"(ctx: ExpensesActionContext) {
      const submittedVersion = requireVersion(ctx);
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsed = ExpenseSettingsUpdateInputSchema.safeParse(input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Settings update failed validation.",
          zodDetails(parsed.error),
        );
      }

      const { raw, normalized } = await readExpenseSettings(ctx.db);
      if (subdocumentVersion(raw) !== submittedVersion) {
        throw CliErrors.conflict(
          "The settings changed since they were observed. Re-read settings-get and retry.",
        );
      }

      const merged = {
        ...normalized,
        ...(parsed.data as Record<string, unknown>),
      };
      // Normalize fills presentation defaults and drops invalid values.
      const stored = normalizeExpenseSettings(
        merged as Parameters<typeof normalizeExpenseSettings>[0],
      );

      const updated = await ctx.db
        .collection<{ _id?: string; expenseSettings?: unknown }>("system")
        .findOneAndUpdate(
          { _id: "global", expenseSettings: raw as never },
          { $set: { expenseSettings: stored as never } },
          { returnDocument: "after" },
        );
      if (!updated) {
        throw CliErrors.conflict(
          "The settings changed since they were observed. Re-read settings-get and retry.",
        );
      }
      return {
        data: {
          version: subdocumentVersion(stored),
          settings: {
            monthlyBudget: stored.monthlyBudget,
            categoryBudgets: stored.categoryBudgets,
            defaultCurrency: stored.defaultCurrency,
            defaultAccount: stored.defaultAccount,
            monthStartDay: stored.monthStartDay,
            timezone: stored.timezone,
            trackIncome: stored.trackIncome,
            trackBudgets: stored.trackBudgets,
            categories: stored.categories.map((category) => ({
              name: category.name,
              subcategories: category.subcategories,
            })),
          },
        },
      };
    },
  };
}
