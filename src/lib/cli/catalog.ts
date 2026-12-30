import { PlaceSchema } from "@/modules/places/model";
import { TripSchema } from "@/modules/trips/model";
import {
  insuranceActions,
  insuranceFilters,
  insuranceWriteFields,
} from "./insurance-actions";
import {
  ReminderComplete,
  ReminderSnooze,
  ReminderCreate,
  ReminderUpdate,
  reminderFilters,
} from "./adapters/reminders";
import { JournalSchema } from "@/modules/journal/model";
import { NoteInput, NoteUpdate, NoteAppend } from "@/modules/notes/model";
import { CropPeriodSchema } from "@/lib/crop-history-locks";
import {
  aiUsageResource,
  analyticsResource,
  billFoldersResource,
  billsResource,
  calculatorsResource,
  emiTrackerResource,
  expenseSpaceEntriesResource,
  expenseSpacesResource,
  lendingResource,
  portfolioResource,
  recurringExpensesResource,
  shoppingListResource,
  slidesResource,
  vehicleResource,
  warrantyResource,
} from "./catalog-extended";
import {
  BingeCreateInputSchema,
  BingeUpdateInputSchema,
} from "./adapters/binge";
import {
  BlogVisibilityInputSchema,
  BlogCreateInputSchema,
  BlogUpdateInputSchema,
} from "./adapters/blog";
import {
  BookCreateInputSchema,
  BookProgressInputSchema,
  BookUpdateInputSchema,
  BookshelfSettingsInputSchema,
} from "./adapters/bookshelf";
import {
  FitnessBcaCreateInputSchema,
  FitnessBcaUpdateInputSchema,
  FitnessWeighInCreateInputSchema,
  FitnessWeighInUpdateInputSchema,
  FitnessWorkoutCreateInputSchema,
  FitnessWorkoutUpdateInputSchema,
} from "./adapters/fitness";
import { activities } from "@/modules/fitness/model";
import { HabitCheckInSchema, HabitSettingsSchema } from "./adapters/habits";
import {
  HealthCreateInputSchema,
  HealthUpdateInputSchema,
} from "./adapters/health";
import { IdeaCreateInputSchema, IdeaUpdateInputSchema } from "./adapters/ideas";
import {
  PersonCreateInputSchema,
  PersonUpdateInputSchema,
} from "./adapters/people";
import {
  ReadingCreateInputSchema,
  ReadingUpdateInputSchema,
} from "./adapters/reading";
import { TodoCreateInputSchema, TodoUpdateInputSchema } from "./adapters/todo";
import {
  CompassCreateInputSchema,
  CompassMoveSchema,
  CompassUpdateInputSchema,
} from "./adapters/compass";
import {
  CropHistoryCreateInputSchema,
  CropHistoryRenameInputSchema,
  CropHistoryUpdateInputSchema,
} from "./adapters/crop-history";
import {
  WhiteboardCreateInputSchema,
  WhiteboardUpdateInputSchema,
  WhiteboardVisibilitySchema,
} from "./adapters/whiteboard";
import {
  WishlistEnsureInputSchema,
  WishlistItemCreateInputSchema,
  WishlistItemUpdateInputSchema,
  WishlistListCreateInputSchema,
  WishlistListUpdateInputSchema,
  WishlistMarkPurchasedInputSchema,
  WishlistMoveInputSchema,
  WishlistSettingsInputSchema,
  WishlistSummaryInputSchema,
} from "./adapters/wishlist";
/**
 * CLI catalog (v1) — the machine-readable coverage table from `cli_plan/coverage.md`.
 *
 * Every module in the registry is classified here upfront, including planned
 * and ineligible actions, so capability discovery is complete for the client.
 * Catalog values are data only: never executable paths or code.
 *
 * Rules enforced by the catalog tests:
 * - registry parity in both directions with `Object.keys(moduleRegistry)`
 * - unique resource and action keys
 * - every `planned` / `ineligible` action carries a concrete reason
 * - every `available` action resolves to exactly one handler
 */

import { z } from "zod";
import {
  RainAnalyticsInputSchema,
  RainAreaCreateInputSchema,
  RainAreaUpdateInputSchema,
  RainEntryCreateInputSchema,
  RainEntryUpdateInputSchema,
  RainSettingsInputSchema,
} from "./adapters/rain";
import {
  MaintenanceCompletionSchema,
  MaintenanceCreateInputSchema,
  MaintenanceScheduleSchema,
  MaintenanceUpdateInputSchema,
} from "./adapters/maintenance";
import type {
  CliActionDescriptor,
  CliActionState,
  CliExcludedSurface,
  CliModuleDescriptor,
  CliResourceDescriptor,
} from "./types";
import {
  CalendarEventSchema,
  ExpenseSchema,
  ExpenseScheduleInputSchema,
  SchemaRegistry,
} from "@/lib/schemas";

/* ------------------------------------------------------------------ */
/* Typed input schemas (JSON Schema is derived for the catalog).      */
/* ------------------------------------------------------------------ */

/** Dates accepted by direct API callers: calendar date or ISO datetime. */
const ExpenseDateInputSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) ||
      (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) &&
        !Number.isNaN(new Date(value).getTime())),
    "Use YYYY-MM-DD or an ISO datetime with an offset.",
  );

/** Expenses create input — mirrors the typed CLI flags. */
export const ExpenseCreateInputSchema = z
  .object({
    ...ExpenseSchema.pick({
      amount: true,
      description: true,
      merchant: true,
      category: true,
      subcategory: true,
      receipt_url: true,
    }).shape,
    currency: ExpenseSchema.shape.currency.unwrap().optional(),
    account: ExpenseSchema.shape.account.unwrap().optional(),
    tags: ExpenseSchema.shape.tags.unwrap().optional(),
    date: ExpenseDateInputSchema.optional(),
    type: z.enum(["income", "expense"]).optional(),
  })
  .strict();

/** Expenses update input — at least one editable field. */
export const ExpenseUpdateInputSchema = ExpenseCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const ExpenseSummaryInputSchema = z
  .object({
    month: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM"),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/)
      .optional(),
  })
  .strict();

/** Settings update allowlist: budgets, categories, defaults, month boundary. */
export const ExpenseSettingsUpdateInputSchema = z
  .object({
    monthlyBudget: z.number().min(0).optional(),
    categoryBudgets: z
      .record(z.string().trim().min(1), z.number().min(0))
      .optional(),
    defaultCurrency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    defaultAccount: z
      .enum([
        "Cash",
        "Debit Card",
        "Credit Card",
        "Bank Transfer",
        "UPI",
        "Other",
      ])
      .optional(),
    monthStartDay: z.number().int().min(1).max(28).optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine((tz) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, "Unknown IANA timezone")
      .optional(),
    trackIncome: z.boolean().optional(),
    trackBudgets: z.boolean().optional(),
    categories: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(80),
          subcategories: z.array(z.string().trim().min(1).max(80)).max(50),
        }),
      )
      .max(100)
      .optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one settings field to update.",
  );

/* ------------------------------------------------------------------ */
/* Builders                                                           */
/* ------------------------------------------------------------------ */

interface CrudOptions {
  state: CliActionState;
  reason?: string;
  wave?: string;
  requiresVersion?: boolean;
  resource: string;
}

function crudActions(options: CrudOptions): CliActionDescriptor[] {
  const { state, resource } = options;
  const base = {
    state,
    reason: options.reason,
    wave: options.wave,
    uiHint:
      state === "ineligible"
        ? undefined
        : `Open /admin/${resource.split(".")[0]}.`,
  };
  return [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      tableColumns: ["id", "updated_at", "payload"],
      ...base,
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      ...base,
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      ...base,
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: options.requiresVersion ?? true,
      outputKind: "record",
      ...base,
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: options.requiresVersion ?? true,
      outputKind: "value",
      ...base,
    },
  ];
}

function plannedAction(
  name: string,
  options: {
    mode: "read" | "write";
    resource: string;
    reason: string;
    wave: string;
    requiresId?: boolean;
    requiresVersion?: boolean;
    uiHint?: string;
    requiredModules?: string[];
  },
): CliActionDescriptor {
  return {
    name,
    verb: "run",
    mode: options.mode,
    method: "POST",
    requiresId: options.requiresId,
    requiresVersion: options.requiresVersion,
    outputKind: "record",
    state: "planned",
    reason: options.reason,
    wave: options.wave,
    uiHint: options.uiHint ?? `Open /admin/${options.resource.split(".")[0]}.`,
    requiredModules: options.requiredModules,
  };
}

function ineligibleAction(
  name: string,
  options: {
    mode: "read" | "write";
    resource: string;
    reason: string;
    uiHint: string;
  },
): CliActionDescriptor {
  return {
    name,
    verb: "run",
    mode: options.mode,
    method: "POST",
    outputKind: "none",
    state: "ineligible",
    reason: options.reason,
    uiHint: options.uiHint,
  };
}

/** Safely derive a JSON Schema from a Zod schema (catalog never crashes). */
function toJsonSchemaSafe(
  schema: z.ZodTypeAny,
): Record<string, unknown> | undefined {
  try {
    return z.toJSONSchema(schema) as unknown as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/* ------------------------------------------------------------------ */
/* Expenses (wave A)                                                  */
/* ------------------------------------------------------------------ */

const expensesResource: CliResourceDescriptor = {
  name: "expenses",
  owner: "expenses",
  summary: "Private spending ledger: income and expense entries.",
  contentType: "expense",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      tableColumns: [
        "id",
        "payload.date",
        "payload.type",
        "payload.category",
        "payload.description",
        "payload.amount",
        "payload.currency",
      ],
      state: "available",
      filters: [
        {
          name: "category",
          description: "Exact category match",
          type: "string",
        },
        {
          name: "type",
          description: "Entry direction",
          type: "enum",
          values: ["income", "expense"],
        },
        {
          name: "currency",
          description: "Exact currency code",
          type: "string",
        },
        {
          name: "account",
          description: "Payment account",
          type: "enum",
          values: [
            "Cash",
            "Debit Card",
            "Credit Card",
            "Bank Transfer",
            "UPI",
            "Other",
          ],
        },
        {
          name: "from",
          description: "Inclusive UTC date lower bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "to",
          description: "Exclusive UTC date upper bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "search",
          description:
            "Case-insensitive search across description, merchant, category, subcategory, and tags",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List December entries",
          command:
            "lifeos list expenses --filter from 2026-12-01 --filter to 2027-01-01 --format json",
          response: {
            success: true,
            data: [
              {
                id: "6933a2f4c1b2e8f9a0b3c4d5",
                version: "v1-5f8a…",
                payload: {
                  amount: 180,
                  currency: "INR",
                  description: "Lunch",
                  category: "Food",
                  date: "2026-12-05T00:00:00.000Z",
                  type: "expense",
                },
              },
            ],
            meta: { apiVersion: 1, requestId: "req-example", nextCursor: null },
          },
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one expense",
          command: 'lifeos get expenses "$expense_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(ExpenseCreateInputSchema),
      examples: [
        {
          title: "Create an expense",
          command:
            'lifeos create expenses --amount 180 --currency INR --description "Lunch" --category Food --date 2026-12-05',
          request: {
            input: {
              amount: 180,
              currency: "INR",
              description: "Lunch",
              category: "Food",
              date: "2026-12-05",
            },
          },
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(ExpenseUpdateInputSchema),
      examples: [
        {
          title: "Update an expense category",
          command:
            'lifeos update expenses "$expense_id" --version "$version" --category Dining',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete an expense",
          command:
            'lifeos delete expenses "$expense_id" --version "$version" --yes',
        },
      ],
    },
    {
      name: "list-schedules",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "List recurring expense schedules",
          command: "lifeos run expenses list-schedules --format json",
        },
      ],
    },
    {
      name: "create-schedule",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(ExpenseScheduleInputSchema),
      examples: [
        {
          title: "Create a recurring expense schedule",
          command: "lifeos run expenses create-schedule --input schedule.json",
        },
      ],
    },
    {
      name: "update-schedule",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(ExpenseScheduleInputSchema),
      examples: [
        {
          title: "Update or pause a recurring schedule",
          command:
            'lifeos run expenses update-schedule "$schedule_id" --version "$version" --input schedule.json',
        },
      ],
    },
    {
      name: "delete-schedule",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a recurring expense schedule",
          command:
            'lifeos run expenses delete-schedule "$schedule_id" --version "$version"',
        },
      ],
    },
    {
      name: "post-recurring",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(z.strictObject({})),
      examples: [
        {
          title: "Post due recurring expenses",
          command: "lifeos run expenses post-recurring",
        },
      ],
    },
    {
      name: "defaults",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Inspect default currency, account, and categories",
          command: "lifeos run expenses defaults --format json",
        },
      ],
    },
    {
      name: "summary",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(ExpenseSummaryInputSchema),
      examples: [
        {
          title: "Summarize one billing month by currency",
          command:
            'lifeos run expenses summary --input \'{"month":"2026-12"}\' --format json',
        },
      ],
    },
    {
      name: "export",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "record",
      state: "available",
      filters: [
        {
          name: "category",
          description: "Exact category match",
          type: "string",
        },
        {
          name: "type",
          description: "Entry direction",
          type: "enum",
          values: ["income", "expense"],
        },
        {
          name: "currency",
          description: "Exact currency code",
          type: "string",
        },
        {
          name: "account",
          description: "Payment account",
          type: "enum",
          values: [
            "Cash",
            "Debit Card",
            "Credit Card",
            "Bank Transfer",
            "UPI",
            "Other",
          ],
        },
        {
          name: "from",
          description: "Inclusive UTC date lower bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "to",
          description: "Exclusive UTC date upper bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "search",
          description:
            "Case-insensitive search across description, merchant, category, subcategory, and tags",
          type: "string",
        },
      ],
      examples: [
        {
          title: "Export a filtered range",
          command:
            "lifeos run expenses export --filter from 2026-12-01 --filter to 2027-01-01",
        },
      ],
    },
    plannedAction("import-preview", {
      mode: "write",
      resource: "expenses",
      reason: "Restartable CSV import ships in wave C.",
      wave: "C",
    }),
    plannedAction("import", {
      mode: "write",
      resource: "expenses",
      reason: "Restartable CSV import ships in wave C.",
      wave: "C",
    }),
    plannedAction("auto-post", {
      mode: "write",
      resource: "expenses",
      reason: "Recurring auto-post needs the shared sweep service (wave C).",
      wave: "C",
    }),
    {
      name: "settings-get",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "record",
      state: "available",
      tableColumns: [
        "settings.monthlyBudget",
        "settings.defaultCurrency",
        "settings.defaultAccount",
        "settings.monthStartDay",
      ],
      examples: [
        {
          title: "Fetch expense budgets, defaults, and categories",
          command: "lifeos run expenses settings-get --format json",
        },
      ],
    },
    {
      name: "settings-update",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(ExpenseSettingsUpdateInputSchema),
      examples: [
        {
          title: "Set the monthly budget",
          command: "lifeos run expenses settings-update --input settings.json",
          request: {
            input: { monthlyBudget: 20000 },
            version: "v1-…",
          },
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Wave B — schema-backed content records (available CRUD)            */
/* ------------------------------------------------------------------ */

const bingeResource: CliResourceDescriptor = {
  name: "binge",
  owner: "binge",
  summary: "Track shows, movies, watchlists, and viewing progress.",
  contentType: "binge_item",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.title",
        "payload.type",
        "payload.status",
        "payload.rating",
        "payload.platform",
        "updated_at",
      ],
      filters: [
        {
          name: "status",
          description: "Watchlist status",
          type: "enum",
          values: ["to_watch", "watching", "completed", "dropped"],
        },
        {
          name: "type",
          description: "Media format",
          type: "enum",
          values: ["movie", "series", "documentary", "anime"],
        },
        {
          name: "platform",
          description: "Streaming platform or service (case-insensitive match)",
          type: "string",
        },
        {
          name: "rewatched",
          description: "Filter by rewatch status",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "search",
          description:
            "Case-insensitive search across title, genre, platform, recommended_by, and notes",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List titles currently being watched",
          command: "lifeos list binge --filter status watching --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one binge record",
          command: 'lifeos get binge "$binge_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(BingeCreateInputSchema),
      examples: [
        {
          title: "Add a series to the watchlist",
          command:
            'lifeos create binge --title "Andor" --type series --status watching --platform "Disney+"',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(BingeUpdateInputSchema),
      examples: [
        {
          title: "Mark a title completed and rate it",
          command:
            'lifeos update binge "$binge_id" --version "$version" --status completed --rating 9',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a watchlist item",
          command: 'lifeos delete binge "$binge_id" --version "$version" --yes',
        },
      ],
    },
    {
      name: "summary",
      verb: "run",
      mode: "read",
      method: "GET",
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Summarize the watchlist: status counts, ratings, next up",
          command: "lifeos run binge summary --format json",
        },
      ],
    },
  ],
};

function contentResource(entry: {
  resource: string;
  owner?: string;
  contentType: string;
  summary: string;
  extraActions?: CliActionDescriptor[];
}): CliResourceDescriptor {
  const schema = SchemaRegistry[entry.contentType];
  const inputSchema = schema ? toJsonSchemaSafe(schema) : undefined;
  const actions = crudActions({
    state: "available",
    resource: entry.resource,
  });
  return {
    name: entry.resource,
    owner: entry.owner ?? entry.resource,
    summary: entry.summary,
    contentType: entry.contentType,
    actions: [
      ...actions.map((action) =>
        action.state === "available" &&
        (action.verb === "create" || action.verb === "update")
          ? { ...action, inputSchema }
          : action,
      ),
      ...(entry.extraActions ?? []),
    ],
  };
}

const whiteboardResource: CliResourceDescriptor = {
  name: "whiteboard",
  owner: "whiteboard",
  summary: "Freeform notes, sketches, and visual thinking space.",
  contentType: "whiteboard_note",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.name",
        "payload.color_label",
        "payload.is_favorite",
        "is_public",
        "updated_at",
      ],
      filters: [
        {
          name: "favorite",
          description: "Filter by favorite state",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "color",
          description: "Color label",
          type: "enum",
          values: [
            "none",
            "red",
            "blue",
            "green",
            "yellow",
            "purple",
            "orange",
          ],
        },
        {
          name: "tag",
          description: "Exact tag match (case-insensitive)",
          type: "string",
        },
        {
          name: "public",
          description: "Filter by public visibility",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "search",
          description:
            "Case-insensitive search across name, description, color label, and tags",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List favorite whiteboards",
          command:
            "lifeos list whiteboard --filter favorite true --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch a whiteboard record",
          command: 'lifeos get whiteboard "$board_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(WhiteboardCreateInputSchema),
      examples: [
        {
          title: "Create a whiteboard note",
          command:
            'lifeos create whiteboard --name "System Architecture" --color blue --favorite true',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(WhiteboardUpdateInputSchema),
      examples: [
        {
          title: "Rename or recolor a whiteboard",
          command:
            'lifeos update whiteboard "$board_id" --version "$version" --color green',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a whiteboard",
          command:
            'lifeos delete whiteboard "$board_id" --version "$version" --yes',
        },
      ],
    },
    {
      name: "duplicate",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      requiresId: true,
      examples: [
        {
          title: "Create a private copy of a whiteboard",
          command: 'lifeos run whiteboard duplicate "$board_id"',
        },
      ],
    },
    {
      name: "set-visibility",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      requiresId: true,
      requiresVersion: true,
      inputSchema: toJsonSchemaSafe(WhiteboardVisibilitySchema),
      examples: [
        {
          title: "Make a whiteboard public",
          command:
            'lifeos run whiteboard set-visibility "$board_id" --version "$version" --input visibility.json',
        },
      ],
    },
    ineligibleAction("draw", {
      mode: "write",
      resource: "whiteboard",
      reason: "Drawing on a whiteboard requires the browser canvas editor.",
      uiHint: "Open /admin/whiteboard.",
    }),
  ],
};

const healthResource: CliResourceDescriptor = {
  name: "health",
  owner: "health",
  summary: "Private health profiles and their medical records.",
  contentType: "health_profile",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: ["id", "payload.name", "payload.type", "updated_at"],
      filters: [
        {
          name: "type",
          description: "Profile type",
          type: "enum",
          values: ["self", "family", "pet"],
        },
        {
          name: "search",
          description:
            "Case-insensitive search across name, relation, blood group, allergies, notes, and tags",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List family health profiles",
          command: "lifeos list health --filter type family --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch a full private health profile",
          command: 'lifeos get health "$profile_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(HealthCreateInputSchema),
      examples: [
        {
          title: "Create a health profile",
          command:
            'lifeos create health --name "Alex" --type self --blood-group O+ --date-of-birth 1995-04-12',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(HealthUpdateInputSchema),
      examples: [
        {
          title: "Update health profile allergies or emergency contact",
          command:
            'lifeos update health "$profile_id" --version "$version" --allergy pollen --emergency-contact "+1-555-0100"',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a health profile",
          command:
            'lifeos delete health "$profile_id" --version "$version" --yes',
        },
      ],
    },
  ],
};

const ideasResource: CliResourceDescriptor = {
  name: "ideas",
  owner: "ideas",
  summary: "Capture ideas, concepts, and rough explorations.",
  contentType: "idea",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.title",
        "payload.status",
        "payload.priority",
        "payload.category",
        "payload.promoted_to_portfolio",
        "updated_at",
      ],
      filters: [
        {
          name: "status",
          description: "Idea status",
          type: "enum",
          values: ["raw", "exploring", "archived"],
        },
        {
          name: "priority",
          description: "Idea priority",
          type: "enum",
          values: ["high", "medium", "low"],
        },
        {
          name: "category",
          description: "Exact category match",
          type: "string",
        },
        {
          name: "tag",
          description: "Exact tag match (case-insensitive)",
          type: "string",
        },
        {
          name: "promoted",
          description: "Filter by portfolio promotion status",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "search",
          description:
            "Case-insensitive search across title, description, notes, category, and tags",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List ideas currently being explored",
          command: "lifeos list ideas --filter status exploring --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one idea",
          command: 'lifeos get ideas "$idea_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(IdeaCreateInputSchema),
      examples: [
        {
          title: "Capture a new idea",
          command:
            'lifeos create ideas --title "Offline Sync" --category Architecture --priority high --status exploring',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(IdeaUpdateInputSchema),
      examples: [
        {
          title: "Update idea status or promote to portfolio",
          command:
            'lifeos update ideas "$idea_id" --version "$version" --status exploring --promoted true',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete an idea",
          command: 'lifeos delete ideas "$idea_id" --version "$version" --yes',
        },
      ],
    },
  ],
};

const readingResource: CliResourceDescriptor = {
  name: "reading",
  owner: "reading",
  summary: "Reading queue for articles, papers, videos, and podcasts.",
  contentType: "reading_item",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.title",
        "payload.type",
        "payload.priority",
        "payload.is_read",
        "payload.source_domain",
        "updated_at",
      ],
      filters: [
        {
          name: "read",
          description: "Filter by read state",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "priority",
          description: "Queue priority",
          type: "enum",
          values: ["high", "medium", "low"],
        },
        {
          name: "type",
          description: "Item type slug (e.g. article, paper, video, podcast)",
          type: "string",
        },
        {
          name: "tag",
          description: "Exact tag match (case-insensitive)",
          type: "string",
        },
        {
          name: "search",
          description:
            "Case-insensitive search across title, source domain, type, notes, and tags",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List unread high-priority items",
          command:
            "lifeos list reading --filter read false --filter priority high --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one reading queue item",
          command: 'lifeos get reading "$item_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(ReadingCreateInputSchema),
      examples: [
        {
          title: "Save an article to the reading queue",
          command:
            'lifeos create reading --url "https://example.com/post" --title "Distributed Systems" --type article --priority high',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(ReadingUpdateInputSchema),
      examples: [
        {
          title: "Mark a reading item as read",
          command:
            'lifeos update reading "$item_id" --version "$version" --read true',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a reading item",
          command:
            'lifeos delete reading "$item_id" --version "$version" --yes',
        },
      ],
    },
  ],
};

const todoResource: CliResourceDescriptor = {
  name: "todo",
  owner: "todo",
  summary: "Task capture, prioritization, and completion flow.",
  contentType: "todo",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.title",
        "payload.priority",
        "payload.completed",
        "payload.due_date",
        "payload.completed_at",
        "updated_at",
      ],
      filters: [
        {
          name: "completed",
          description: "Filter by completion status",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "priority",
          description: "Filter by task priority",
          type: "enum",
          values: ["high", "medium", "low"],
        },
        {
          name: "from",
          description:
            "Inclusive due_date lower bound (YYYY-MM-DD or ISO datetime)",
          type: "date",
        },
        {
          name: "to",
          description:
            "Inclusive due_date upper bound (YYYY-MM-DD or ISO datetime)",
          type: "date",
        },
        {
          name: "search",
          description: "Case-insensitive search across title and notes",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List incomplete tasks",
          command: "lifeos list todo --filter completed false --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one todo item",
          command: 'lifeos get todo "$todo_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(TodoCreateInputSchema),
      examples: [
        {
          title: "Add a todo task with a due date",
          command:
            'lifeos create todo --title "Renew passport" --due-date 2026-12-20',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(TodoUpdateInputSchema),
      examples: [
        {
          title: "Mark a todo task complete",
          command:
            'lifeos update todo "$todo_id" --version "$version" --completed true',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a todo task",
          command: 'lifeos delete todo "$todo_id" --version "$version" --yes',
        },
      ],
    },
  ],
};

const cropHistoryResource: CliResourceDescriptor = {
  name: "crop-history",
  owner: "crop-history",
  summary: "Farm records, crop cycles, and seasonal history.",
  contentType: "crop_history",
  actions: [
    {
      name: "period-lock-status",
      verb: "run",
      mode: "read",
      method: "GET",
      outputKind: "record",
      state: "available",
      filters: [
        { name: "crop_id", description: "Crop identifier", type: "string" },
        {
          name: "schedule_period",
          description: "Displayed period label",
          type: "string",
        },
      ],
      examples: [
        {
          title: "Check a period lock",
          command:
            "lifeos run crop-history period-lock-status --filter crop_id cotton --filter schedule_period 2025-26",
        },
      ],
    },
    ...(["lock-period", "unlock-period"] as const).map<CliActionDescriptor>(
      (name) => ({
        name,
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        requiresConfirmation: true,
        inputSchema: toJsonSchemaSafe(CropPeriodSchema),
        examples: [
          {
            title: name === "lock-period" ? "Lock a period" : "Unlock a period",
            command: `lifeos run crop-history ${name} --input period.json --yes`,
          },
        ],
      }),
    ),
    {
      name: "rename-crop",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      requiresConfirmation: true,
      inputSchema: toJsonSchemaSafe(CropHistoryRenameInputSchema),
      examples: [
        {
          title: "Rename a crop id and its display name",
          command:
            'lifeos run crop-history rename-crop --crop-id pepper --new-crop-id areca --name "Areca" --yes',
        },
        {
          title: "Change only the display name",
          command:
            'lifeos run crop-history rename-crop --crop-id areca --name "Areca Plantation" --yes',
        },
      ],
    },

    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.crop_id",
        "payload.schedule_period",
        "payload.notes",
        "updated_at",
      ],
      filters: [
        {
          name: "crop_id",
          description: "Exact crop identifier match",
          type: "string",
        },
        {
          name: "schedule_period",
          description: "Exact schedule period match",
          type: "string",
        },
        {
          name: "search",
          description:
            "Case-insensitive search across crop id, schedule period, and notes",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List records for one crop",
          command:
            "lifeos list crop-history --filter crop_id wheat-2026 --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one crop history record",
          command: 'lifeos get crop-history "$record_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(CropHistoryCreateInputSchema),
      examples: [
        {
          title: "Create a crop period record",
          command:
            'lifeos create crop-history --crop-id wheat-2026 --schedule-period "2026-Q4" --notes "Initial sowing"',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(CropHistoryUpdateInputSchema),
      examples: [
        {
          title: "Update crop period notes",
          command:
            'lifeos update crop-history "$record_id" --version "$version" --notes "Harvest complete"',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a crop history record",
          command:
            'lifeos delete crop-history "$record_id" --version "$version" --yes',
        },
      ],
    },
  ],
};

const FITNESS_ACTIVITY_KEYS = Object.keys(activities);

const fitnessResource: CliResourceDescriptor = {
  name: "fitness",
  owner: "fitness",
  summary: "Private workout sessions and exercise history.",
  contentType: "fitness_workout",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.date",
        "payload.activity",
        "payload.title",
        "payload.duration_minutes",
        "payload.distance_km",
      ],
      filters: [
        {
          name: "activity",
          description: "Workout activity type",
          type: "enum",
          values: FITNESS_ACTIVITY_KEYS,
        },
        {
          name: "from",
          description: "Inclusive workout date lower bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "to",
          description: "Inclusive workout date upper bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "search",
          description:
            "Case-insensitive search across title, notes, and exercise names",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List strength workouts in a date range",
          command:
            "lifeos list fitness --filter activity strength --filter from 2026-12-01 --filter to 2026-12-31 --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one workout session",
          command: 'lifeos get fitness "$workout_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(FitnessWorkoutCreateInputSchema),
      examples: [
        {
          title: "Log a workout session",
          command:
            'lifeos create fitness --date 2026-12-05 --activity strength --title "Upper Body Push" --duration 50',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(FitnessWorkoutUpdateInputSchema),
      examples: [
        {
          title: "Update workout duration",
          command:
            'lifeos update fitness "$workout_id" --version "$version" --duration 60',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a workout session",
          command:
            'lifeos delete fitness "$workout_id" --version "$version" --yes',
        },
      ],
    },
  ],
};

const fitnessBcaResource: CliResourceDescriptor = {
  name: "fitness.bca",
  owner: "fitness",
  summary:
    "Private body composition scans with segmental data, device readings, and custom metrics.",
  contentType: "fitness_bca",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.date",
        "payload.weight_kg",
        "payload.body_fat_percent",
        "payload.skeletal_muscle_mass_kg",
        "payload.device",
      ],
      filters: [
        {
          name: "device",
          description: "Exact device name match (case-insensitive)",
          type: "string",
        },
        {
          name: "from",
          description: "Inclusive scan date lower bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "to",
          description: "Inclusive scan date upper bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "search",
          description:
            "Case-insensitive search across device, notes, and custom metric labels",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List BCA scans from a specific device",
          command:
            'lifeos list fitness.bca --filter device "InBody 270" --format json',
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one BCA scan",
          command: 'lifeos get fitness.bca "$scan_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(
        FitnessBcaCreateInputSchema.describe(
          "Provide date (YYYY-MM-DD) and weight_kg. Omit unmeasured fields. Control values are signed kg. Supply one impedance row per frequency in kHz with regional values in ohms. attachment.data is base64 (5 MiB decoded maximum).",
        ),
      ),
      examples: [
        {
          title: "Log a BCA scan",
          command:
            'lifeos create fitness.bca --date 2026-12-05 --weight-kg 76.2 --body-fat-percent 18.4 --skeletal-muscle-mass-kg 34.2 --device "InBody 270"',
        },
        {
          title: "Import measurements and attach a report (CLI 1.26+)",
          command:
            "lifeos create fitness.bca --input scan.json --report scan.pdf --format json",
        },
        {
          title:
            "Pipe a partial scan with signed controls, regional readings and device metrics",
          command: `echo '{"date":"2026-12-05","weight_kg":76.2,"fat_control_kg":-2,"segments":{"right_arm":{"lean_kg":3.2}},"impedance":[{"frequency_khz":50,"right_arm":299}],"custom_metrics":[{"label":"Hydration","value":74,"unit":"%"}]}' | lifeos create fitness.bca --input - --format json`,
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(
        FitnessBcaUpdateInputSchema.describe(
          "Send at least one changed field. Supplied segments, impedance and custom_metrics replace the entire field. Omit attachment to preserve it or send null to remove it.",
        ),
      ),
      examples: [
        {
          title: "Update BCA scan notes",
          command:
            'lifeos update fitness.bca "$scan_id" --version "$version" --notes "Morning fasted scan"',
        },
        {
          title: "Replace only the attached report (CLI 1.26+)",
          command:
            'lifeos update fitness.bca "$scan_id" --version "$version" --report scan.pdf --format json',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a BCA scan",
          command:
            'lifeos delete fitness.bca "$scan_id" --version "$version" --yes',
        },
      ],
    },
  ],
};

const fitnessWeighInsResource: CliResourceDescriptor = {
  name: "fitness.weigh-ins",
  owner: "fitness",
  summary:
    "Private standalone weigh-ins. Scan weights appear in the shared weight history.",
  contentType: "fitness_weigh_in",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: [
        "id",
        "payload.date",
        "payload.weight_kg",
        "payload.notes",
      ],
      filters: [
        {
          name: "from",
          description: "Inclusive weigh-in date lower bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "to",
          description: "Inclusive weigh-in date upper bound (YYYY-MM-DD)",
          type: "date",
        },
        {
          name: "search",
          description: "Case-insensitive search across notes",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List weigh-ins in December",
          command:
            "lifeos list fitness.weigh-ins --filter from 2026-12-01 --filter to 2026-12-31 --format json",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Fetch one weigh-in",
          command: 'lifeos get fitness.weigh-ins "$weigh_in_id"',
        },
      ],
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(FitnessWeighInCreateInputSchema),
      examples: [
        {
          title: "Log a weigh-in",
          command:
            'lifeos create fitness.weigh-ins --date 2026-12-05 --weight-kg 75.8 --notes "Morning"',
        },
      ],
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchemaSafe(FitnessWeighInUpdateInputSchema),
      examples: [
        {
          title: "Correct a weigh-in",
          command:
            'lifeos update fitness.weigh-ins "$weigh_in_id" --version "$version" --weight-kg 75.6',
        },
      ],
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
      examples: [
        {
          title: "Delete a weigh-in",
          command:
            'lifeos delete fitness.weigh-ins "$weigh_in_id" --version "$version" --yes',
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Resource table (mirrors coverage.md rows)                          */
/* ------------------------------------------------------------------ */

export const cliResources: CliResourceDescriptor[] = [
  expensesResource,
  healthResource,
  fitnessResource,
  fitnessBcaResource,
  fitnessWeighInsResource,
  {
    name: "notes",
    owner: "notes",
    contentType: "note",
    summary: "Private, named Markdown notes.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.name",
          "payload.tags",
          "payload.pinned",
          "updated_at",
        ],
        filters: [
          {
            name: "search",
            description: "Case-insensitive text in name or body",
            type: "string",
          },
          {
            name: "tag",
            description: "Exact tag, ignoring case",
            type: "string",
          },
        ],
        examples: [
          {
            title: "Search notes",
            command: 'lifeos list notes --filter search "launch"',
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Read one note",
            command: 'lifeos get notes "$id" --format json',
          },
        ],
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(NoteInput),
        examples: [
          {
            title: "Create a note",
            command: 'lifeos create notes --name "Launch" --tag work',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(NoteUpdate),
        examples: [
          {
            title: "Pin a note",
            command:
              'lifeos update notes "$id" --version "$version" --pinned true',
          },
        ],
      },
      {
        name: "append",
        verb: "run",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(NoteAppend),
        examples: [
          {
            title: "Append a paragraph",
            command:
              'lifeos run notes append "$id" --version "$version" --text "Ready for review"',
          },
        ],
      },
    ],
  },
  {
    name: "journal",
    owner: "journal",
    contentType: "journal_entry",
    summary: "Private journal entries with a local date, text, mood, and tags.",
    actions: crudActions({ resource: "journal", state: "available" }).map(
      (action) => {
        if (action.verb === "list")
          return {
            ...action,
            tableColumns: [
              "id",
              "payload.date",
              "payload.kind",
              "payload.title",
              "payload.mood",
              "payload.starred",
            ],
            filters: [],
          };
        if (action.verb === "create" || action.verb === "update")
          return {
            ...action,
            inputSchema: z.toJSONSchema(
              action.verb === "create"
                ? JournalSchema
                : JournalSchema.partial(),
              { io: "input" },
            ),
          };
        return action;
      },
    ),
  },
  ideasResource,
  readingResource,
  todoResource,
  {
    name: "calendar",
    owner: "calendar",
    contentType: "calendar_event",
    summary:
      "Private events with inclusive dates. Set both local HH:mm times to null for all-day events.",
    actions: crudActions({ resource: "calendar", state: "available" }).map(
      (action) => {
        if (action.verb === "list")
          return {
            ...action,
            tableColumns: [
              "id",
              "payload.title",
              "payload.date",
              "payload.start",
              "payload.end_date",
              "payload.end",
            ],
            filters: [],
          };
        if (action.verb === "create" || action.verb === "update")
          return {
            ...action,
            inputSchema: z.toJSONSchema(
              action.verb === "create"
                ? CalendarEventSchema
                : z.strictObject(CalendarEventSchema.shape).partial(),
              { io: "input" },
            ),
          };
        return action;
      },
    ),
  },
  {
    name: "reminders",
    owner: "reminders",
    contentType: "reminder",
    summary:
      "Private reminders. Use ISO timestamps with Z or an offset. Zero alert minutes means at the due time.",
    actions: [
      ...crudActions({ resource: "reminders", state: "available" }).map(
        (action): CliActionDescriptor => {
          if (action.verb === "list")
            return {
              ...action,
              tableColumns: [
                "id",
                "payload.title",
                "payload.due_at",
                "payload.repeat",
                "payload.flagged",
                "payload.notify",
                "payload.completed_at",
              ],
              filters: reminderFilters.map((name) => {
                if (name === "search")
                  return {
                    name,
                    type: "string",
                    description:
                      "Literal text in title or notes, ignoring case",
                  };
                if (name === "from" || name === "to")
                  return {
                    name,
                    type: "date",
                    description:
                      "Inclusive due time bound (UTC date or timestamp with offset)",
                  };
                if (name === "repeat")
                  return {
                    name,
                    type: "enum",
                    values: ["none", "daily", "weekly"],
                    description: "Recurrence",
                  };
                return {
                  name,
                  type: "enum",
                  values: ["true", "false"],
                  description: "Filter by " + name,
                };
              }),
            };
          if (action.verb === "create" || action.verb === "update")
            return {
              ...action,
              inputSchema: z.toJSONSchema(
                action.verb === "create" ? ReminderCreate : ReminderUpdate,
                { io: "input" },
              ),
              examples:
                action.verb === "create"
                  ? [
                      {
                        title:
                          "Alert ten minutes early and at the due time, then every five minutes",
                        command:
                          'lifeos create reminders --title "Call home" --due-at 2030-06-12T09:00+05:30 --notify true --alert-offset-minutes 10 0 --repeat-alert-minutes 5',
                      },
                    ]
                  : [
                      {
                        title: "Pause alerts",
                        command:
                          'lifeos update reminders "$id" --version "$version" --notify false',
                      },
                    ],
            };
          return action;
        },
      ),
      {
        name: "destinations",
        verb: "run",
        mode: "read",
        method: "GET",
        state: "available",
        outputKind: "value",
        examples: [
          {
            title: "Inspect available reminder channels and inbox settings",
            command: "lifeos run reminders destinations",
          },
        ],
      },
      ...(["complete", "snooze", "reopen"] as const).map(
        (name): CliActionDescriptor => ({
          name,
          verb: "run",
          mode: "write",
          method: "POST",
          requiresId: true,
          requiresVersion: true,
          outputKind: "record",
          state: "available",
          inputSchema: z.toJSONSchema(
            name === "complete"
              ? ReminderComplete
              : name === "snooze"
                ? ReminderSnooze
                : z.strictObject({}),
            { io: "input" },
          ),
          examples: [
            {
              title:
                name === "snooze"
                  ? "Push the deadline back by ten minutes"
                  : name === "complete"
                    ? "Complete or advance a recurring reminder"
                    : "Reopen a completed reminder",
              command:
                "lifeos run reminders " +
                name +
                ' "$id" --version "$version"' +
                (name === "snooze"
                  ? " --minutes 10"
                  : name === "complete"
                    ? " --timezone Asia/Kolkata"
                    : ""),
            },
          ],
        }),
      ),
    ],
  },
  cropHistoryResource,
  bingeResource,
  {
    name: "bookshelf",
    owner: "bookshelf",
    contentType: "book",
    summary: "Books read, reading progress, and future reading list.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.title",
          "payload.author",
          "payload.status",
          "payload.current_page",
          "payload.total_pages",
          "payload.rating",
        ],
        filters: [
          {
            name: "status",
            description: "Reading status",
            type: "enum",
            values: ["want_to_read", "reading", "completed", "abandoned"],
          },
          {
            name: "tag",
            description: "Exact tag match (case-insensitive)",
            type: "string",
          },
          {
            name: "rating",
            description: "Exact rating (1-5)",
            type: "string",
          },
          {
            name: "search",
            description:
              "Case-insensitive search across title, author, isbn, summary, notes, and tags",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List books currently being read",
            command:
              "lifeos list bookshelf --filter status reading --format json",
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Fetch one book",
            command: 'lifeos get bookshelf "$book_id"',
          },
        ],
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(BookCreateInputSchema),
        examples: [
          {
            title: "Add a book to the shelf",
            command:
              'lifeos create bookshelf --title "Dune" --author "Frank Herbert" --status reading --total-pages 412',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(BookUpdateInputSchema),
        examples: [
          {
            title: "Update reading progress or rating",
            command:
              'lifeos update bookshelf "$book_id" --version "$version" --current-page 120 --rating 5',
          },
        ],
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
        examples: [
          {
            title: "Delete a book",
            command:
              'lifeos delete bookshelf "$book_id" --version "$version" --yes',
          },
        ],
      },
      {
        name: "update-progress",
        verb: "run",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(BookProgressInputSchema),
        examples: [
          {
            title: "Update page progress and auto-update status",
            command:
              'printf \'%s\' \'{"current_page":200}\' | lifeos run bookshelf update-progress "$book_id" --version "$version" --input -',
          },
        ],
      },
      {
        name: "settings-get",
        verb: "run",
        mode: "read",
        method: "POST",
        outputKind: "record",
        state: "available",
        tableColumns: ["settings.defaultStatus", "settings.yearlyGoal"],
        examples: [
          {
            title: "Fetch default book status and yearly reading goal",
            command: "lifeos run bookshelf settings-get --format json",
          },
        ],
      },
      {
        name: "settings-update",
        verb: "run",
        mode: "write",
        method: "POST",
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(BookshelfSettingsInputSchema),
        examples: [
          {
            title: "Update yearly reading goal or default status",
            command:
              'printf \'%s\' \'{"yearlyGoal":24,"defaultStatus":"reading"}\' | lifeos run bookshelf settings-update --version "$version" --input -',
          },
        ],
      },
    ],
  },
  recurringExpensesResource,
  expenseSpacesResource,
  expenseSpaceEntriesResource,
  emiTrackerResource,
  lendingResource,
  calculatorsResource,
  {
    ...contentResource({
      resource: "habits",
      contentType: "habit",
      summary: "Track routines, streaks, and habit consistency.",
    }),
    actions: [
      ...contentResource({
        resource: "habits",
        contentType: "habit",
        summary: "Habit records.",
      }).actions.map((action) => {
        if (action.name === "list") {
          return {
            ...action,
            tableColumns: [
              "id",
              "payload.name",
              "payload.frequency",
              "payload.target_count",
              "updated_at",
            ],
            filters: [
              {
                name: "frequency",
                description: "Habit frequency",
                type: "enum" as const,
                values: ["daily", "weekly"],
              },
              {
                name: "search",
                description:
                  "Case-insensitive match on habit name or description",
                type: "string" as const,
              },
            ],
            examples: [
              {
                title: "List all habits",
                command: "lifeos list habits --format json",
              },
              {
                title: "Filter daily habits by keyword",
                command:
                  "lifeos list habits --filter frequency daily --filter search water --format json",
              },
            ],
          };
        }
        if (action.name === "get") {
          return {
            ...action,
            examples: [
              {
                title: "Inspect a habit and its completion history",
                command: 'lifeos get habits "$habit_id" --format json',
              },
            ],
          };
        }
        if (action.name === "create") {
          return {
            ...action,
            examples: [
              {
                title: "Create a daily habit with typed flags",
                command:
                  'lifeos create habits --name "Drink water" --frequency daily --target-count 8',
              },
            ],
          };
        }
        if (action.name === "update") {
          return {
            ...action,
            examples: [
              {
                title: "Update a habit's target count",
                command:
                  'lifeos update habits "$habit_id" --version "$version" --target-count 6',
              },
            ],
          };
        }
        if (action.name === "delete") {
          return {
            ...action,
            examples: [
              {
                title: "Delete a habit",
                command:
                  'lifeos delete habits "$habit_id" --version "$version" --yes',
              },
            ],
          };
        }
        return action;
      }),
      {
        name: "metrics",
        verb: "run",
        mode: "read",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(HabitCheckInSchema),
        examples: [
          {
            title: "Compute habit metrics for a date",
            command:
              "lifeos run habits metrics --date 2026-12-21 --format json",
          },
        ],
      },
      ...(["check-in", "undo-check-in"] as const).map((name) => ({
        name,
        verb: "run" as const,
        mode: "write" as const,
        method: "POST" as const,
        outputKind: "record" as const,
        state: "available" as const,
        requiresId: true,
        requiresVersion: true,
        inputSchema: toJsonSchemaSafe(HabitCheckInSchema),
        examples: [
          {
            title:
              name === "check-in"
                ? "Log a habit completion for a date"
                : "Remove a habit completion for a date",
            command: `lifeos run habits ${name} "$habit_id" --version "$version" --date 2026-12-21`,
          },
        ],
      })),
      {
        name: "settings-get",
        verb: "run",
        mode: "read",
        method: "POST",
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Read habit defaults and settings version",
            command: "lifeos run habits settings-get --format json",
          },
        ],
      },
      {
        name: "settings-update",
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        requiresVersion: true,
        inputSchema: toJsonSchemaSafe(HabitSettingsSchema),
        examples: [
          {
            title: "Update habit defaults with typed flags",
            command:
              'lifeos run habits settings-update --version "$version" --default-frequency daily --default-target 2 --heatmap-months 6',
          },
          {
            title: "Update habit defaults from JSON",
            command:
              'lifeos run habits settings-update --version "$version" --input settings.json',
          },
        ],
      },
    ],
  },
  analyticsResource,
  {
    name: "compass",
    owner: "compass",
    contentType: "compass_task",
    summary: "Project navigation, current focus, and directional planning.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.title",
          "payload.status",
          "payload.priority",
          "payload.target_date",
          "updated_at",
        ],
        filters: [
          {
            name: "status",
            description: "Board column status",
            type: "enum",
            values: ["backlog", "in_progress", "review", "done"],
          },
          {
            name: "priority",
            description: "Task priority",
            type: "enum",
            values: ["p1", "p2", "p3", "p4", "p5"],
          },
          {
            name: "tag",
            description: "Exact category tag match (case-insensitive)",
            type: "string",
          },
          {
            name: "search",
            description:
              "Case-insensitive search across title, description, category tags, and checklist items",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List tasks currently in progress",
            command:
              "lifeos list compass --filter status in_progress --format json",
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Fetch one compass task",
            command: 'lifeos get compass "$task_id"',
          },
        ],
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(CompassCreateInputSchema),
        examples: [
          {
            title: "Create a compass task",
            command:
              'lifeos create compass --title "Ship v2 API" --priority p1 --status in_progress --target-date 2026-12-20',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(CompassUpdateInputSchema),
        examples: [
          {
            title: "Update priority or target date",
            command:
              'lifeos update compass "$task_id" --version "$version" --priority p2 --target-date 2026-12-24',
          },
        ],
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
        examples: [
          {
            title: "Delete a compass task",
            command:
              'lifeos delete compass "$task_id" --version "$version" --yes',
          },
        ],
      },
      {
        name: "move",
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        requiresId: true,
        requiresVersion: true,
        inputSchema: toJsonSchemaSafe(CompassMoveSchema),
        examples: [
          {
            title: "Move a task across board columns",
            command:
              'lifeos run compass move "$task_id" --version "$version" --status done',
          },
        ],
      },
    ],
  },
  {
    name: "rain-tracker",
    owner: "rain-tracker",
    contentType: "rain_area",
    summary: "Rainfall tracking areas.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.name",
          "payload.location",
          "payload.is_active",
          "payload.description",
        ],
        filters: [
          {
            name: "active",
            description: "Filter by active status",
            type: "enum",
            values: ["true", "false"],
          },
          {
            name: "search",
            description:
              "Case-insensitive search across name, location, and description",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List active rain areas",
            command:
              "lifeos list rain-tracker --filter active true --format json",
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Fetch one rain area",
            command: 'lifeos get rain-tracker "$area_id"',
          },
        ],
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(RainAreaCreateInputSchema),
        examples: [
          {
            title: "Create a rain area",
            command:
              'lifeos create rain-tracker --name "Garden" --location "Backyard" --active true',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(RainAreaUpdateInputSchema),
        examples: [
          {
            title: "Update a rain area",
            command:
              'lifeos update rain-tracker "$area_id" --version "$version" --location "North Yard"',
          },
        ],
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
        examples: [
          {
            title: "Delete a rain area (readings are retained)",
            command:
              'lifeos delete rain-tracker "$area_id" --version "$version" --yes',
          },
        ],
      },
      {
        name: "analytics",
        verb: "run",
        mode: "read",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(RainAnalyticsInputSchema),
        examples: [
          {
            title: "Compute rainfall analytics for an area",
            command:
              "lifeos run rain-tracker analytics --input analytics.json --format json",
          },
        ],
      },
      {
        name: "settings-get",
        verb: "run",
        mode: "read",
        method: "POST",
        outputKind: "record",
        state: "available",
        tableColumns: ["settings.defaultUnit", "settings.chartType"],
        examples: [
          {
            title: "Fetch Rain Tracker unit and chart preferences",
            command: "lifeos run rain-tracker settings-get --format json",
          },
        ],
      },
      {
        name: "settings-update",
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        requiresVersion: true,
        inputSchema: toJsonSchemaSafe(RainSettingsInputSchema),
        examples: [
          {
            title: "Update Rain Tracker unit or chart preferences",
            command:
              'lifeos run rain-tracker settings-update --version "$version" --input settings.json',
          },
        ],
      },
    ],
  },
  {
    name: "rain-tracker.entries",
    owner: "rain-tracker",
    contentType: "rain_entry",
    summary: "Rainfall readings tied to an area.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.date",
          "payload.area_id",
          "payload.rainfall_amount",
          "payload.rainfall_unit",
          "payload.source",
          "payload.notes",
        ],
        filters: [
          {
            name: "area_id",
            description: "Exact rain area id",
            type: "string",
          },
          {
            name: "source",
            description: "Reading source",
            type: "enum",
            values: ["manual", "sensor", "imported"],
          },
          {
            name: "from",
            description:
              "Inclusive lower date bound (YYYY-MM-DD or ISO datetime)",
            type: "date",
          },
          {
            name: "to",
            description:
              "Inclusive upper date bound (YYYY-MM-DD or ISO datetime)",
            type: "date",
          },
          {
            name: "search",
            description: "Case-insensitive search across reading notes",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List sensor readings for an area",
            command:
              'lifeos list rain-tracker.entries --filter area_id "$area_id" --filter source sensor --format json',
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Fetch one rainfall reading",
            command: 'lifeos get rain-tracker.entries "$entry_id"',
          },
        ],
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(RainEntryCreateInputSchema),
        examples: [
          {
            title: "Log a rainfall reading",
            command:
              'lifeos create rain-tracker.entries --area-id "$area_id" --amount 12.5 --unit mm --date 2026-12-06 --source manual',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(RainEntryUpdateInputSchema),
        examples: [
          {
            title: "Update a rainfall reading",
            command:
              'lifeos update rain-tracker.entries "$entry_id" --version "$version" --amount 14 --unit mm',
          },
        ],
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
        examples: [
          {
            title: "Delete a rainfall reading",
            command:
              'lifeos delete rain-tracker.entries "$entry_id" --version "$version" --yes',
          },
        ],
      },
    ],
  },
  shoppingListResource,
  aiUsageResource,
  {
    name: "people",
    owner: "people",
    contentType: "person",
    summary: "Personal CRM for contacts, relationships, and notes.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.name",
          "payload.relationship",
          "payload.company",
          "payload.last_contacted",
          "payload.is_favorite",
          "updated_at",
        ],
        filters: [
          {
            name: "relationship",
            description: "Relationship type",
            type: "enum",
            values: [
              "family",
              "friend",
              "colleague",
              "acquaintance",
              "mentor",
              "client",
              "other",
            ],
          },
          {
            name: "favorite",
            description: "Filter by favorite status",
            type: "enum",
            values: ["true", "false"],
          },
          {
            name: "tag",
            description: "Exact tag match (case-insensitive)",
            type: "string",
          },
          {
            name: "search",
            description:
              "Case-insensitive search across name, relationship, company, role, email, phone, notes, interests, and tags",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List favorite contacts",
            command: "lifeos list people --filter favorite true --format json",
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Fetch one contact",
            command: 'lifeos get people "$person_id"',
          },
        ],
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(PersonCreateInputSchema),
        examples: [
          {
            title: "Create a contact",
            command:
              'lifeos create people --name "Alex Rivera" --relationship colleague --company Acme',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(PersonUpdateInputSchema),
        examples: [
          {
            title: "Update contact role or last contacted date",
            command:
              'lifeos update people "$person_id" --version "$version" --last-contacted 2026-12-05',
          },
        ],
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
        examples: [
          {
            title: "Delete a contact",
            command:
              'lifeos delete people "$person_id" --version "$version" --yes',
          },
        ],
      },
    ],
  },
  vehicleResource,
  {
    name: "places",
    owner: "places",
    contentType: "place",
    summary: "Private places, favourites and visit history.",
    actions: crudActions({ resource: "places", state: "available" }).map(
      (action) => {
        if (action.verb === "list")
          return {
            ...action,
            filters: [],
            tableColumns: [
              "id",
              "payload.name",
              "payload.category",
              "payload.city",
              "payload.favourite",
            ],
          };
        if (action.verb === "create" || action.verb === "update")
          return {
            ...action,
            inputSchema: z.toJSONSchema(
              action.verb === "create"
                ? PlaceSchema
                : z.strictObject(PlaceSchema.shape).partial(),
              { io: "input" },
            ),
          };
        return action;
      },
    ),
  },
  {
    name: "maintenance",
    owner: "maintenance",
    contentType: "maintenance_task",
    summary: "Maintenance schedules, repair tasks, and service reminders.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.name",
          "payload.category",
          "payload.status",
          "payload.priority",
          "payload.next_due",
          "payload.is_recurring",
          "updated_at",
        ],
        filters: [
          {
            name: "status",
            description: "Task status",
            type: "enum",
            values: ["upcoming", "overdue", "completed", "skipped"],
          },
          {
            name: "category",
            description: "Maintenance category",
            type: "enum",
            values: [
              "home",
              "appliance",
              "vehicle",
              "electronics",
              "plumbing",
              "electrical",
              "hvac",
              "garden",
              "cleaning",
              "insurance",
              "subscription",
              "other",
            ],
          },
          {
            name: "priority",
            description: "Task priority",
            type: "enum",
            values: ["high", "medium", "low"],
          },
          {
            name: "service_type",
            description: "Self-serviced or managed",
            type: "enum",
            values: ["self", "managed"],
          },
          {
            name: "recurring",
            description: "Filter by recurring schedule",
            type: "enum",
            values: ["true", "false"],
          },
          {
            name: "tag",
            description: "Exact tag match (case-insensitive)",
            type: "string",
          },
          {
            name: "search",
            description:
              "Case-insensitive search across name, description, category, notes, and tags",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List overdue maintenance tasks",
            command:
              "lifeos list maintenance --filter status overdue --format json",
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Fetch one maintenance task",
            command: 'lifeos get maintenance "$task_id"',
          },
        ],
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(MaintenanceCreateInputSchema),
        examples: [
          {
            title: "Create a recurring maintenance task",
            command:
              'lifeos create maintenance --name "AC Filter" --category hvac --frequency-months 3 --next-due 2026-12-20',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(MaintenanceUpdateInputSchema),
        examples: [
          {
            title: "Update priority or next due date",
            command:
              'lifeos update maintenance "$task_id" --version "$version" --priority high --next-due 2026-12-24',
          },
        ],
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
        examples: [
          {
            title: "Delete a maintenance task",
            command:
              'lifeos delete maintenance "$task_id" --version "$version" --yes',
          },
        ],
      },
      {
        name: "log-completion",
        verb: "run",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(MaintenanceCompletionSchema),
        examples: [
          {
            title: "Log task service completion and advance schedule",
            command:
              'lifeos run maintenance log-completion "$task_id" --version "$version" --input \'{"completed_at":"2026-12-06","cost":500}\'',
          },
        ],
      },
      {
        name: "due-schedule",
        verb: "run",
        mode: "read",
        method: "POST",
        outputKind: "list",
        state: "available",
        inputSchema: toJsonSchemaSafe(MaintenanceScheduleSchema),
        examples: [
          {
            title: "Inspect tasks with computed effective_status",
            command:
              "lifeos run maintenance due-schedule --input '{}' --format json",
          },
        ],
      },
    ],
  },
  whiteboardResource,
  slidesResource,
  billsResource,
  billFoldersResource,
  warrantyResource,
  {
    name: "trips",
    owner: "trips",
    contentType: "trip",
    summary: "Private travel plans, bookings, packing lists and history.",
    actions: crudActions({ resource: "trips", state: "available" }).map(
      (action) => {
        if (action.verb === "list")
          return {
            ...action,
            filters: [],
            tableColumns: [
              "id",
              "payload.title",
              "payload.destination",
              "payload.start",
              "payload.end",
            ],
          };
        if (action.verb === "create" || action.verb === "update")
          return {
            ...action,
            inputSchema: z.toJSONSchema(
              action.verb === "create"
                ? TripSchema
                : z.strictObject(TripSchema.shape).partial(),
              { io: "input" },
            ),
          };
        return action;
      },
    ),
  },
  {
    name: "insurance",
    owner: "insurance",
    contentType: "insurance_policy",
    summary: "Private insurance policies, documents, payments and claims.",
    actions: [
      ...crudActions({ resource: "insurance", state: "available" }).map(
        (action) => {
          if (action.verb === "list")
            return {
              ...action,
              filters: insuranceFilters,
              tableColumns: [
                "id",
                "payload.name",
                "payload.insurer",
                "payload.category",
                "status",
                "phase",
                "nextDue",
                "payload.expiry",
                "payload.maturity",
              ],
            };
          if (action.verb === "create" || action.verb === "update")
            return {
              ...action,
              examples:
                action.verb === "create"
                  ? [
                      {
                        title: "Start a life policy with LIC example terms",
                        command:
                          'lifeos create insurance --name "Jeevan Labh" --insurer LIC --category Life --start 2026-01-01 --premium 25000 --lic-plan labh-16',
                      },
                    ]
                  : [
                      {
                        title: "Set a custom paying and waiting period",
                        command:
                          "lifeos update insurance <ID> --version <VERSION> --term-type Maturity --paying-years 10 --waiting-years 6",
                      },
                    ],
              inputSchema: z.toJSONSchema(
                action.verb === "create"
                  ? z.strictObject(insuranceWriteFields)
                  : z.strictObject(insuranceWriteFields).partial(),
                { io: "input" },
              ),
            };
          return action;
        },
      ),
      ...insuranceActions,
    ],
  },
  {
    name: "wishlist",
    owner: "wishlist",
    contentType: "wishlist_list",
    summary:
      "Named wishlists with occasions, target dates, and optional budgets.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.title",
          "payload.occasion",
          "payload.budget",
          "payload.currency",
          "payload.target_date",
          "payload.is_archived",
        ],
        filters: [
          {
            name: "archived",
            description: "Filter by archive state",
            type: "enum",
            values: ["true", "false"],
          },
          {
            name: "occasion",
            description: "Exact occasion match",
            type: "string",
          },
          {
            name: "currency",
            description: "Exact 3-letter currency code",
            type: "string",
          },
          {
            name: "title",
            description: "Case-insensitive title substring match",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List active wishlists",
            command:
              "lifeos list wishlist --filter archived false --format json",
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistListCreateInputSchema),
        examples: [
          {
            title: "Create a wishlist",
            command:
              'lifeos create wishlist --title "Desk Setup" --budget 1500 --currency USD',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistListUpdateInputSchema),
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
      },
      {
        name: "ensure",
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistEnsureInputSchema),
        examples: [
          {
            title: "Get or create a wishlist by title",
            command:
              'lifeos run wishlist ensure --input \'{"title":"Desk Setup","budget":1500,"currency":"USD"}\' --format json',
          },
        ],
      },
      {
        name: "get-with-items",
        verb: "run",
        mode: "read",
        method: "POST",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Fetch a wishlist with all its items and summary",
            command:
              'lifeos run wishlist get-with-items "$list_id" --format json',
          },
        ],
      },
      {
        name: "summary",
        verb: "run",
        mode: "read",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistSummaryInputSchema),
        examples: [
          {
            title: "Summarize all wishlists",
            command: "lifeos run wishlist summary --format json",
          },
        ],
      },
      {
        name: "settings-get",
        verb: "run",
        mode: "read",
        method: "POST",
        outputKind: "record",
        state: "available",
        tableColumns: [
          "settings.defaultCurrency",
          "settings.numberFormat",
          "settings.categories",
        ],
      },
      {
        name: "settings-update",
        verb: "run",
        mode: "write",
        method: "POST",
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistSettingsInputSchema),
      },
    ],
  },
  {
    name: "wishlist.items",
    owner: "wishlist",
    contentType: "wishlist_item",
    summary:
      "Individual wishlist items with prices, priorities, links, and list assignments.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.title",
          "payload.status",
          "payload.priority",
          "payload.price",
          "payload.target_price",
          "payload.currency",
          "payload.store",
        ],
        filters: [
          {
            name: "list_id",
            description: 'Exact wishlist id or "unassigned"',
            type: "string",
          },
          {
            name: "list",
            description:
              'Exact wishlist title (case-insensitive) or "unassigned"',
            type: "string",
          },
          {
            name: "status",
            description: "Item status",
            type: "enum",
            values: ["wanted", "purchased", "archived"],
          },
          {
            name: "priority",
            description: "Item priority",
            type: "enum",
            values: ["low", "medium", "high", "must_have"],
          },
          {
            name: "category",
            description: "Exact category match",
            type: "string",
          },
          {
            name: "currency",
            description: "Exact 3-letter currency code",
            type: "string",
          },
          {
            name: "recipient",
            description: "Exact recipient match",
            type: "string",
          },
          {
            name: "store",
            description: "Exact store match",
            type: "string",
          },
          {
            name: "search",
            description:
              "Case-insensitive search across title, store, category, recipient, notes, tags",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List active high-priority wishes",
            command:
              "lifeos list wishlist.items --filter status wanted --filter priority must_have --format json",
          },
          {
            title: "List wishes inside a named list",
            command:
              'lifeos list wishlist.items --filter list "Desk Setup" --format json',
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistItemCreateInputSchema),
        examples: [
          {
            title: "Add a wishlist item",
            command:
              'lifeos create wishlist.items --title "Split Keyboard" --price 280 --currency USD --priority high --category Tech',
          },
          {
            title:
              "Add a wishlist item to a named list (creating it if needed)",
            command:
              'lifeos create wishlist.items --title "Split Keyboard" --list-name "Desk Setup" --create-list true --price 280 --currency USD',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistItemUpdateInputSchema),
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
      },
      {
        name: "mark-purchased",
        verb: "run",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistMarkPurchasedInputSchema),
        examples: [
          {
            title: "Mark a wish as purchased",
            command:
              'lifeos run wishlist.items mark-purchased "$item_id" --version "$version"',
          },
        ],
      },
      {
        name: "move",
        verb: "run",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(WishlistMoveInputSchema),
        examples: [
          {
            title: "Move a wish to another list by id or name",
            command:
              'lifeos run wishlist.items move "$item_id" --version "$version" --input \'{"list_name":"Birthday","create_list_if_missing":true}\'',
          },
        ],
      },
    ],
  },
  {
    name: "blog",
    owner: "blog",
    contentType: "blog_post",
    summary: "Posts, drafts, publishing, and long-form writing.",
    actions: [
      {
        name: "list",
        verb: "list",
        mode: "read",
        method: "GET",
        outputKind: "list",
        state: "available",
        tableColumns: [
          "id",
          "payload.title",
          "payload.slug",
          "payload.status",
          "payload.published_at",
          "payload.estimated_reading_time",
          "updated_at",
        ],
        filters: [
          { name: "slug", description: "Exact post slug", type: "string" },
          {
            name: "status",
            description: "Post publication status",
            type: "enum",
            values: ["draft", "published", "archived"],
          },
          {
            name: "tag",
            description: "Exact tag match (case-insensitive)",
            type: "string",
          },
          {
            name: "search",
            description:
              "Case-insensitive search across title, slug, SEO description, content, and tags",
            type: "string",
          },
        ],
        examples: [
          {
            title: "List published blog posts",
            command: "lifeos list blog --filter status published --format json",
          },
        ],
      },
      {
        name: "get",
        verb: "get",
        mode: "read",
        method: "GET",
        requiresId: true,
        outputKind: "record",
        state: "available",
        examples: [
          {
            title: "Fetch one blog post",
            command: 'lifeos get blog "$post_id"',
          },
        ],
      },
      {
        name: "create",
        verb: "create",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(BlogCreateInputSchema),
        examples: [
          {
            title: "Create a draft blog post",
            command:
              'lifeos create blog --title "Hello World" --slug hello-world --content "First post"',
          },
        ],
      },
      {
        name: "update",
        verb: "update",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "record",
        state: "available",
        inputSchema: toJsonSchemaSafe(BlogUpdateInputSchema),
        examples: [
          {
            title: "Update post tags or SEO description",
            command:
              'lifeos update blog "$post_id" --version "$version" --seo-description "Short summary" --tag release',
          },
        ],
      },
      {
        name: "delete",
        verb: "delete",
        mode: "write",
        method: "POST",
        requiresId: true,
        requiresVersion: true,
        outputKind: "value",
        state: "available",
        examples: [
          {
            title: "Delete a blog post",
            command: 'lifeos delete blog "$post_id" --version "$version" --yes',
          },
        ],
      },
      {
        name: "publish",
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        requiresId: true,
        requiresVersion: true,
        examples: [
          {
            title: "Publish a blog post",
            command: 'lifeos run blog publish "$post_id" --version "$version"',
          },
        ],
      },
      {
        name: "unpublish",
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        requiresId: true,
        requiresVersion: true,
        examples: [
          {
            title: "Archive a published blog post",
            command:
              'lifeos run blog unpublish "$post_id" --version "$version"',
          },
        ],
      },
      {
        name: "restore",
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        requiresId: true,
        requiresVersion: true,
        examples: [
          {
            title: "Restore an archived post to draft",
            command: 'lifeos run blog restore "$post_id" --version "$version"',
          },
        ],
      },
      {
        name: "set-visibility",
        verb: "run",
        mode: "write",
        method: "POST",
        outputKind: "record",
        state: "available",
        requiresId: true,
        requiresVersion: true,
        inputSchema: toJsonSchemaSafe(BlogVisibilityInputSchema),
        examples: [
          {
            title: "Change post visibility",
            command:
              'lifeos run blog set-visibility "$post_id" --version "$version" --input visibility.json',
          },
        ],
      },
    ],
  },
  portfolioResource,
];

/* ------------------------------------------------------------------ */
/* Recognizable non-registry exclusions                               */
/* ------------------------------------------------------------------ */

export const excludedSurfaces: CliExcludedSurface[] = [
  {
    name: "browser-login",
    summary: "Browser sign-in and session management.",
    reason:
      "Credential administration belongs to the browser session; use a personal access token for the CLI.",
    uiHint: "Open /admin/login or /admin/settings.",
  },
  {
    name: "backup-restore",
    summary: "Deployment-wide backup and restore.",
    reason:
      "Global import/restore is a deployment-wide destructive operation outside module-data access.",
    uiHint: "Open /admin/settings -> Data.",
  },
  {
    name: "notification-keys",
    summary: "Notification adapter credentials and encryption keys.",
    reason:
      "Notification encryption keys and adapter credentials stay in the browser.",
    uiHint: "Open /admin/settings -> Notifications.",
  },
  {
    name: "db-diagnostics",
    summary: "Raw database diagnostics.",
    reason: "Raw database diagnostics are outside module-data access.",
    uiHint: "Open /admin/settings -> Data.",
  },
  {
    name: "system-settings",
    summary: "System-wide configuration (themes, module toggles, branding).",
    reason: "System-wide configuration is outside module-data access.",
    uiHint: "Open /admin/settings.",
  },
  {
    name: "expense-space-share-tokens",
    summary: "Public share tokens for expense spaces.",
    reason:
      "Creating share tokens grants third-party access and stays in the browser.",
    uiHint: "Open /admin/expense-spaces.",
  },
];

/* ------------------------------------------------------------------ */
/* Lookups                                                            */
/* ------------------------------------------------------------------ */

const resourceIndex = new Map<string, CliResourceDescriptor>();
for (const resource of cliResources) {
  if (resourceIndex.has(resource.name)) {
    throw new Error(`Duplicate CLI resource name: ${resource.name}`);
  }
  resourceIndex.set(resource.name, resource);
}

const actionIndex = new Map<string, CliActionDescriptor>();
for (const resource of cliResources) {
  for (const action of resource.actions) {
    const key = `${resource.name}:${action.name}`;
    if (actionIndex.has(key)) {
      throw new Error(`Duplicate CLI action key: ${key}`);
    }
    actionIndex.set(key, action);
  }
}

export function getCliResource(
  name: string,
): CliResourceDescriptor | undefined {
  return resourceIndex.get(name);
}

export function getCliAction(
  resource: string,
  action: string,
): CliActionDescriptor | undefined {
  return actionIndex.get(`${resource}:${action}`);
}

export function listCliResourceNames(): string[] {
  return cliResources.map((resource) => resource.name);
}

export function listCliResourceActions(resource: string): string[] {
  return getCliResource(resource)?.actions.map((action) => action.name) ?? [];
}

/** Per-module classification for the capabilities document. */
export function cliModuleDescriptors(): CliModuleDescriptor[] {
  const byOwner = new Map<string, CliModuleDescriptor>();
  for (const resource of cliResources) {
    const existing = byOwner.get(resource.owner);
    const status: CliModuleDescriptor["status"] = resource.actions.some(
      (action) => action.state === "available",
    )
      ? "available"
      : "planned";
    if (
      !existing ||
      (existing.status === "planned" && status === "available")
    ) {
      byOwner.set(resource.owner, { slug: resource.owner, status });
    }
  }
  // Modules whose entire surface is intentionally ineligible keep a reason.
  return [...byOwner.values()];
}
