import { createNotesAdapter } from "./adapters/notes";
import { createAiUsageAdapter } from "./adapters/ai-usage";
import { createAnalyticsAdapter } from "./adapters/analytics";
import { createBingeAdapter } from "./adapters/binge";
import { createBillFoldersAdapter, createBillsAdapter } from "./adapters/bills";
import { createCalculatorsAdapter } from "./adapters/calculators";
import { createEmiTrackerAdapter } from "./adapters/emi-tracker";
import {
  createExpenseSpaceEntriesAdapter,
  createExpenseSpacesAdapter,
} from "./adapters/expense-spaces";
import {
  createFitnessBcaAdapter,
  createFitnessWeighInAdapter,
  createFitnessWorkoutAdapter,
} from "./adapters/fitness";
import { createHabitsAdapter } from "./adapters/habits";
import { createHealthAdapter } from "./adapters/health";
import { createIdeasAdapter } from "./adapters/ideas";
import { createLendingAdapter } from "./adapters/lending";
import { createPeopleAdapter } from "./adapters/people";
import { createPortfolioAdapter } from "./adapters/portfolio";
import { createReadingAdapter } from "./adapters/reading";
import { createRecurringExpensesAdapter } from "./adapters/recurring-expenses";
import { createShoppingListAdapter } from "./adapters/shopping-list";
import { createSlidesAdapter } from "./adapters/slides";
import { createContentAdapter } from "./adapters/content";
import { createRemindersAdapter } from "./adapters/reminders";
import { createTodoAdapter } from "./adapters/todo";
import { createVehicleAdapter } from "./adapters/vehicle";
import { createWarrantyAdapter } from "./adapters/warranty";
import { createBlogAdapter } from "./adapters/blog";
import { createBookshelfAdapter } from "./adapters/bookshelf";
import { createCompassAdapter } from "./adapters/compass";
import { createCropHistoryAdapter } from "./adapters/crop-history";
import { createWhiteboardAdapter } from "./adapters/whiteboard";
import {
  createWishlistAdapter,
  createWishlistItemAdapter,
} from "./adapters/wishlist";
/**
 * Guarded dispatcher for `/api/cli/v1` data operations.
 *
 * Order of checks (authenticate before catalog or id resolution):
 *   1. Feature flag (`LIFEOS_CLI_ENABLED`, on by default; set "false" to
 *      disable) -> CLI_DISABLED
 *   2. Bearer PAT verification (sole credential; cookies are rejected)
 *   3. Catalog resolution (resource, action, eligibility)
 *   4. Module enablement (existing admin module toggles, default enabled)
 *   5. Token mode check (write actions need a write token)
 *   6. Adapter execution with request-scoped envelopes
 *
 * Never forwards credentials internally, never synthesizes browser cookies,
 * and never accepts client-supplied module_type, visibility, timestamps or
 * other protected system fields through ordinary writes.
 */

import "server-only";

import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/mongodb";
import { getDisabledModules } from "@/lib/admin-modules";
import { recordOperation } from "@/lib/metrics/server";
import {
  CliApiError,
  CliErrors,
  cliErrorBody,
  cliSuccessBody,
  closestNames,
} from "./errors";
import {
  getCliAction,
  getCliResource,
  listCliResourceActions,
  listCliResourceNames,
} from "./catalog";
import { verifyCliBearer, type VerifiedCliToken } from "./token";
import { createRainAdapter, createRainEntryAdapter } from "./adapters/rain";
import { createMaintenanceAdapter } from "./adapters/maintenance";
import { createExpensesAdapter } from "./adapters/expenses";

/** Default body cap before buffering oversized payloads (256 KiB). */
const DEFAULT_BODY_LIMIT_BYTES = 256 * 1024;
// Health profiles and contacts can contain base64 documents and photos.
const HEALTH_BODY_LIMIT_BYTES = 15 * 1024 * 1024;

export const CLI_API_VERSION = 1 as const;
/** Header carrying the client's API major version. */
const CLI_VERSION_HEADER = "x-lifeos-cli-version";

export function isCliEnabled(): boolean {
  // On by default; deployments explicitly opt out with "false".
  return process.env.LIFEOS_CLI_ENABLED !== "false";
}

/**
 * Reject clients speaking a different API major with 426
 * INCOMPATIBLE_VERSION. Older clients that omit the header keep working.
 */
export function assertCompatibleClient(request: Request): void {
  const declared = request.headers.get(CLI_VERSION_HEADER)?.trim();
  if (!declared) return;
  const major = Number(declared.split(".")[0]);
  if (Number.isInteger(major) && major !== CLI_API_VERSION) {
    throw CliErrors.incompatibleVersion(
      `This client speaks CLI API major version ${major}; the server supports ${CLI_API_VERSION}.`,
      {
        hint: "Upgrade lifeos (pipx install <server>/api/cli/wheel) or downgrade the server.",
      },
    );
  }
}

/* ------------------------------------------------------------------ */
/* Handler registry — every available action resolves to one handler. */
/* ------------------------------------------------------------------ */

type AdapterAction = (ctx: {
  db: Awaited<ReturnType<typeof getDb>>;
  query: URLSearchParams;
  body: { input?: Record<string, unknown>; version?: string } | null;
  id?: string;
  parentId?: string;
}) => Promise<{ data: unknown; nextCursor?: string | null; status?: number }>;

function buildHandlerIndex(): Map<string, AdapterAction> {
  const handlers = new Map<string, AdapterAction>();
  for (const [resource, adapter] of [
    ["ai-usage", createAiUsageAdapter()],
    ["analytics", createAnalyticsAdapter()],
    ["binge", createBingeAdapter()],
    ["bills", createBillsAdapter()],
    ["bills.folders", createBillFoldersAdapter()],
    ["blog", createBlogAdapter()],
    [
      "insurance",
      createContentAdapter({
        resource: "insurance",
        contentType: "insurance_policy",
      }),
    ],
    ["bookshelf", createBookshelfAdapter()],
    ["calculators", createCalculatorsAdapter()],
    [
      "calendar",
      createContentAdapter({
        resource: "calendar",
        contentType: "calendar_event",
      }),
    ],
    ["compass", createCompassAdapter()],
    ["crop-history", createCropHistoryAdapter()],
    ["emi-tracker", createEmiTrackerAdapter()],
    ["expense-spaces", createExpenseSpacesAdapter()],
    ["expense-spaces.entries", createExpenseSpaceEntriesAdapter()],
    ["fitness", createFitnessWorkoutAdapter()],
    ["fitness.bca", createFitnessBcaAdapter()],
    ["fitness.weigh-ins", createFitnessWeighInAdapter()],
    ["habits", createHabitsAdapter()],
    ["health", createHealthAdapter()],
    [
      "journal",
      createContentAdapter({
        resource: "journal",
        contentType: "journal_entry",
      }),
    ],
    ["notes", createNotesAdapter()],
    ["ideas", createIdeasAdapter()],
    ["lending", createLendingAdapter()],
    ["people", createPeopleAdapter()],
    [
      "places",
      createContentAdapter({ resource: "places", contentType: "place" }),
    ],
    ["portfolio", createPortfolioAdapter()],
    ["reading", createReadingAdapter()],
    ["recurring-expenses", createRecurringExpensesAdapter()],
    ["shopping-list", createShoppingListAdapter()],
    ["slides", createSlidesAdapter()],
    ["reminders", createRemindersAdapter()],
    ["todo", createTodoAdapter()],
    ["trips", createContentAdapter({ resource: "trips", contentType: "trip" })],
    ["vehicle", createVehicleAdapter()],
    ["warranty", createWarrantyAdapter()],
    ["whiteboard", createWhiteboardAdapter()],
    ["rain-tracker", createRainAdapter()],
    ["rain-tracker.entries", createRainEntryAdapter()],
    ["wishlist", createWishlistAdapter()],
    ["wishlist.items", createWishlistItemAdapter()],
  ] as const) {
    for (const [action, implementation] of Object.entries(adapter))
      handlers.set(`${resource}:${action}`, implementation as AdapterAction);
  }
  const maintenance = createMaintenanceAdapter();
  for (const [actionName, implementation] of Object.entries(maintenance)) {
    handlers.set(`maintenance:${actionName}`, implementation as AdapterAction);
  }
  const expenses = createExpensesAdapter();
  for (const [actionName, implementation] of Object.entries(expenses)) {
    handlers.set(`expenses:${actionName}`, implementation as AdapterAction);
  }
  return handlers;
}

/** Lazily built per process; adapters are stateless. */
let handlerIndex: Map<string, AdapterAction> | null = null;
export function getHandlerIndex(): Map<string, AdapterAction> {
  if (!handlerIndex) {
    handlerIndex = buildHandlerIndex();
  }
  return handlerIndex;
}

/* ------------------------------------------------------------------ */
/* Request plumbing                                                   */
/* ------------------------------------------------------------------ */

/** Extract a CLI bearer credential. Cookie-based or mixed requests fail. */
export function extractCliAuthorization(request: Request): string | null {
  const header = request.headers.get("authorization");
  const hasCookie = request.headers.get("cookie")?.includes("lifeos_token=");

  if (hasCookie && header) {
    // A request carrying both credentials fails; CLI calls never receive a
    // browser session.
    throw CliErrors.invalidToken(
      "Provide either a personal access token or a browser session, not both.",
    );
  }
  if (hasCookie && !header) {
    throw CliErrors.invalidToken(
      "This endpoint accepts only an Authorization bearer token.",
    );
  }
  if (!header || !header.startsWith("Bearer ")) {
    throw CliErrors.invalidToken(
      "Missing personal access token. Run `lifeos auth login` or set LIFEOS_TOKEN.",
    );
  }
  const token = header.slice("Bearer ".length).trim();
  if (token.startsWith("eyJ")) {
    // A JWT in the bearer header fails.
    throw CliErrors.invalidToken(
      "Browser JWTs are not accepted; use a personal access token from Settings.",
    );
  }
  if (token.includes(" ") || token.length === 0) {
    throw CliErrors.invalidToken("Malformed Authorization header.");
  }
  return token;
}

interface CliBodyCap {
  limitBytes: number;
}

/** Read a bounded request body; oversized payloads never fully buffer. */
export async function readBoundedBody(
  request: Request,
  options: CliBodyCap = { limitBytes: DEFAULT_BODY_LIMIT_BYTES },
): Promise<string | null> {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > options.limitBytes) {
      try {
        await reader.cancel();
      } catch {
        // Reader already closed.
      }
      throw CliErrors.inputTooLarge(
        `Request body exceeds the ${Math.round(options.limitBytes / 1024)} KiB limit.`,
      );
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

export interface ParsedCliBody {
  confirmed?: boolean;
  input?: Record<string, unknown>;
  version?: string;
  id?: string;
  parentId?: string;
}

/** Parse and shape-check a POST body (duplicate keys are a client error). */
export function parseCliBody(text: string | null): ParsedCliBody {
  if (text === null || text.trim() === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw CliErrors.invalidInput("Request body must be valid JSON.");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw CliErrors.invalidInput("Request body must be a JSON object.");
  }
  const body = parsed as Record<string, unknown>;
  const result: ParsedCliBody = {};
  if (body.confirmed === true) result.confirmed = true;
  if (body.input !== undefined) {
    if (
      typeof body.input !== "object" ||
      body.input === null ||
      Array.isArray(body.input)
    ) {
      throw CliErrors.invalidInput("`input` must be a JSON object.");
    }
    result.input = body.input as Record<string, unknown>;
  }
  if (body.version !== undefined) {
    if (typeof body.version !== "string") {
      throw CliErrors.invalidInput("`version` must be a string.");
    }
    result.version = body.version;
  }
  if (body.id !== undefined) {
    if (typeof body.id !== "string") {
      throw CliErrors.invalidInput("`id` must be a string.");
    }
    result.id = body.id;
  }
  if (body.parentId !== undefined) {
    if (typeof body.parentId !== "string") {
      throw CliErrors.invalidInput("`parentId` must be a string.");
    }
    result.parentId = body.parentId;
  }
  return result;
}

/** Validate module enablement using the existing admin toggle semantics. */
async function assertModulesEnabled(
  db: Awaited<ReturnType<typeof getDb>>,
  slugs: string[],
): Promise<void> {
  let config: unknown;
  try {
    config = await db
      .collection<{ _id?: string; moduleRegistry?: unknown }>("system")
      .findOne({ _id: "global" });
  } catch (error) {
    console.error("CLI: settings read failed:", error);
    throw CliErrors.serviceUnavailable(
      "Module settings are temporarily unavailable.",
    );
  }
  const disabled = getDisabledModules(
    config as Parameters<typeof getDisabledModules>[0],
  );
  // Missing module config uses the registry default of enabled.
  const blocked = slugs.filter((slug) => disabled.has(slug));
  if (blocked.length > 0) {
    const first = blocked[0];
    throw CliErrors.moduleDisabled(first, {
      resource: first,
      hint: `Enable ${first} in Settings -> Modules, or ask the administrator.`,
    });
  }
}

/* ------------------------------------------------------------------ */
/* Dispatch                                                           */
/* ------------------------------------------------------------------ */

export interface CliDispatchResult {
  status: number;
  body: Record<string, unknown>;
  requestId: string;
}

/** Structured rollout log — counts by action/result/duration, no record values. */
export function logCliAccess(entry: {
  requestId: string;
  resource: string;
  action: string;
  status: number;
  durationMs: number;
  /** Human token name (ids/names only — never digests or plaintext). */
  tokenName?: string;
  errorCode?: string;
}): void {
  const line: Record<string, unknown> = {
    channel: "cli",
    requestId: entry.requestId,
    resource: entry.resource,
    action: entry.action,
    result: entry.status < 400 ? "ok" : "error",
    status: entry.status,
    durationMs: entry.durationMs,
  };
  if (entry.tokenName) {
    line.tokenName = entry.tokenName;
  }
  if (entry.errorCode) {
    line.errorCode = entry.errorCode;
  }
  console.log(JSON.stringify(line));
}

export interface DispatchOptions {
  resource: string;
  action: string;
  request: Request;
  bodyLimitBytes?: number;
}

/**
 * Handle one CLI data request. Returns the envelope payload and status so
 * route handlers can wrap it in a NextResponse with shared headers.
 */
export async function dispatchCliRequest(
  options: DispatchOptions,
): Promise<CliDispatchResult> {
  const requestId = randomUUID();
  const { resource, action } = options;
  const startedAt = Date.now();
  let verifiedTokenName: string | undefined;
  let outcome: CliDispatchResult;
  let operation:
    | {
        db: Awaited<ReturnType<typeof getDb>>;
        module: string;
        resource: string;
        action: string;
        mode: "read" | "write";
      }
    | undefined;

  try {
    // 1. Feature flag.
    if (!isCliEnabled()) {
      throw CliErrors.cliDisabled();
    }

    // 2. Client compatibility.
    assertCompatibleClient(options.request);

    // 3. Authentication.
    const token = extractCliAuthorization(options.request);
    const verified: VerifiedCliToken | null = await verifyCliBearer(token);
    if (!verified) {
      throw CliErrors.invalidToken(
        "This personal access token is invalid, expired or revoked. Create a new one in Settings -> CLI Access.",
      );
    }
    verifiedTokenName = verified.tokenName;

    const db = await getDb();

    // 3. Catalog resolution.
    const resourceDescriptor = getCliResource(resource);
    if (!resourceDescriptor) {
      throw CliErrors.resourceUnknown(
        resource,
        closestNames(resource, listCliResourceNames()),
      );
    }
    const actionDescriptor = getCliAction(resource, action);
    if (!actionDescriptor) {
      throw CliErrors.actionUnknown(
        resource,
        action,
        closestNames(action, listCliResourceActions(resource)),
      );
    }
    if (actionDescriptor.state === "ineligible") {
      throw CliErrors.actionNotEligible(
        actionDescriptor.reason ?? "This action requires the browser.",
        {
          resource,
          action,
          hint: actionDescriptor.uiHint,
        },
      );
    }
    if (actionDescriptor.state === "planned") {
      throw CliErrors.actionPlanned(
        `${resource} ${action} is planned for delivery wave ${actionDescriptor.wave ?? "C"}.`,
        {
          resource,
          action,
          hint: actionDescriptor.reason,
        },
      );
    }

    // Only authenticated, available catalog actions can become module metrics.
    operation = {
      db,
      module: resourceDescriptor.owner,
      resource: resourceDescriptor.name,
      action: actionDescriptor.name,
      mode: actionDescriptor.mode,
    };

    // 4. Module enablement, including cross-module dependencies.
    const requiredModules = [
      resourceDescriptor.owner,
      ...(actionDescriptor.requiredModules ?? []),
    ];
    await assertModulesEnabled(db, [...new Set(requiredModules)]);

    // 5. Token mode.
    if (actionDescriptor.mode === "write" && verified.mode !== "write") {
      throw CliErrors.insufficientScope(
        "This action requires a read/write token.",
        {
          resource,
          action,
          hint: "Issue a write-capable token in Settings -> CLI Access.",
        },
      );
    }

    // 6. Handler execution.
    const handler = getHandlerIndex().get(`${resource}:${action}`);
    if (!handler) {
      // A descriptor without a handler is a server bug, not client input.
      throw CliErrors.internalError(
        `No handler is wired for ${resource} ${action}.`,
      );
    }

    const text = await readBoundedBody(options.request, {
      limitBytes:
        options.bodyLimitBytes ??
        ([
          "health",
          "fitness.bca",
          "people",
          "blog",
          "slides",
          "bills",
          "warranty",
          "expense-spaces",
          "expense-spaces.entries",
        ].includes(resource)
          ? HEALTH_BODY_LIMIT_BYTES
          : DEFAULT_BODY_LIMIT_BYTES),
    });
    const body = parseCliBody(text);
    const query = new URL(options.request.url).searchParams;

    const id =
      options.request.method === "GET"
        ? (query.get("id") ?? undefined)
        : (body.id ?? query.get("id") ?? undefined);
    const parentId =
      options.request.method === "GET"
        ? (query.get("parentId") ?? undefined)
        : (body.parentId ?? query.get("parentId") ?? undefined);

    if (actionDescriptor.requiresId && !id) {
      throw CliErrors.invalidInput("This action requires a record id.");
    }
    if (actionDescriptor.requiresParentId && !parentId) {
      throw CliErrors.invalidInput("This action requires a parent id.");
    }
    if (actionDescriptor.requiresVersion && !body.version) {
      throw CliErrors.invalidInput(
        "This action requires the observed record version.",
      );
    }

    if (actionDescriptor.requiresConfirmation && !body.confirmed) {
      throw CliErrors.invalidInput("Confirm this action before submitting.", {
        hint: "Use an updated lifeos CLI. Pass --yes for scripted use.",
      });
    }

    const result = await handler({ db, query, body, id, parentId });

    outcome = {
      status: result.status ?? 200,
      requestId,
      body: cliSuccessBody(
        result.data,
        requestId,
        result.nextCursor !== undefined ? result.nextCursor : undefined,
      ) as unknown as Record<string, unknown>,
    };
  } catch (error) {
    outcome = {
      requestId,
      status: errorStatus(error),
      body: errorEnvelope(error, requestId, { resource, action }),
    };
  }

  const errorCode =
    outcome.status >= 400
      ? ((outcome.body as { error?: { code?: string } }).error?.code ??
        "UNKNOWN")
      : undefined;
  const durationMs = Date.now() - startedAt;
  logCliAccess({
    requestId,
    resource,
    action,
    status: outcome.status,
    durationMs,
    tokenName: verifiedTokenName,
    errorCode,
  });
  if (operation) {
    const { db, ...descriptor } = operation;
    await recordOperation(
      {
        source: "cli",
        ...descriptor,
        status: outcome.status,
        durationMs,
        errorCode,
      },
      db,
    );
  }
  return outcome;
}

function errorStatus(error: unknown): number {
  if (error instanceof CliApiError) return error.failure.status;
  return 500;
}

function errorEnvelope(
  error: unknown,
  requestId: string,
  context: { resource?: string; action?: string },
): Record<string, unknown> {
  let failure;
  if (error instanceof CliApiError) {
    failure = error.failure;
  } else {
    // Operational exceptions are logged server-side with sanitized context;
    // the client only receives the opaque internal error.
    console.error(
      `CLI dispatch failed (${context.resource ?? "?"}/${context.action ?? "?"}):`,
      error instanceof Error ? error.message : error,
    );
    failure = CliErrors.internalError();
  }
  const envelope = cliErrorBody(failure, requestId);
  if (context.resource && envelope.error.resource === undefined) {
    envelope.error.resource = context.resource;
  }
  if (context.action && envelope.error.action === undefined) {
    envelope.error.action = context.action;
  }
  return envelope as unknown as Record<string, unknown>;
}

/** Shared response headers for every CLI response, including errors. */
export function cliResponseHeaders(): Record<string, string> {
  return {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
}
