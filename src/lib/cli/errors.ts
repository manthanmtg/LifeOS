/**
 * Failure contract for the LifeOS CLI API (v1).
 *
 * Maps stable error codes to HTTP status and the Python client exit table
 * documented in `cli_plan/server.md`. Never log or echo submitted secret or
 * private values through these helpers.
 */

import type { CliErrorCode, CliErrorEnvelope, CliErrorBody } from "./types";

export interface CliFailure {
  status: number;
  code: CliErrorCode;
  /** CLI process exit code for this failure. */
  exit: number;
  message: string;
  resource?: string;
  action?: string;
  hint?: string;
  details?: unknown;
}

/** HTTP status and CLI exit for every stable code. */
export const CLI_FAILURE_TABLE: Record<
  CliErrorCode,
  { status: number; exit: number }
> = {
  INVALID_INPUT: { status: 400, exit: 2 },
  INPUT_TOO_LARGE: { status: 413, exit: 2 },
  VALIDATION_FAILED: { status: 422, exit: 2 },
  INVALID_TOKEN: { status: 401, exit: 3 },
  INSUFFICIENT_SCOPE: { status: 403, exit: 4 },
  MODULE_DISABLED: { status: 403, exit: 4 },
  RESOURCE_UNKNOWN: { status: 404, exit: 2 },
  ACTION_UNKNOWN: { status: 404, exit: 2 },
  RECORD_NOT_FOUND: { status: 404, exit: 5 },
  CONFLICT: { status: 409, exit: 6 },
  MODULE_NOT_ELIGIBLE: { status: 422, exit: 7 },
  ACTION_NOT_ELIGIBLE: { status: 422, exit: 7 },
  ACTION_PLANNED: { status: 501, exit: 7 },
  CLI_DISABLED: { status: 404, exit: 8 },
  INCOMPATIBLE_VERSION: { status: 426, exit: 8 },
  RATE_LIMITED: { status: 429, exit: 9 },
  SERVICE_UNAVAILABLE: { status: 503, exit: 9 },
  INTERNAL_ERROR: { status: 500, exit: 9 },
};

export class CliApiError extends Error {
  readonly failure: CliFailure;

  constructor(failure: CliFailure) {
    super(failure.message);
    this.name = "CliApiError";
    this.failure = failure;
  }
}

/** Build a typed failure. */
export function cliFailure(
  code: CliErrorCode,
  message: string,
  options: Partial<
    Omit<CliFailure, "status" | "code" | "exit" | "message">
  > = {},
): CliFailure {
  const { status, exit } = CLI_FAILURE_TABLE[code];
  return {
    code,
    status,
    exit,
    message,
    resource: options.resource,
    action: options.action,
    hint: options.hint,
    details: options.details,
  };
}

/** Convenience constructors returning throwable CliApiError instances. */
export const CliErrors = {
  invalidInput: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("INVALID_INPUT", message, options)),
  inputTooLarge: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("INPUT_TOO_LARGE", message, options)),
  validationFailed: (
    message: string,
    details: unknown,
    options: Partial<CliFailure> = {},
  ) =>
    new CliApiError(
      cliFailure("VALIDATION_FAILED", message, { ...options, details }),
    ),
  invalidToken: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("INVALID_TOKEN", message, options)),
  insufficientScope: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("INSUFFICIENT_SCOPE", message, options)),
  moduleDisabled: (module: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(
      cliFailure(
        "MODULE_DISABLED",
        `Module "${module}" is disabled in Settings.`,
        {
          resource: options.resource,
          hint: options.hint ?? "Enable the module in Settings -> Modules.",
        },
      ),
    ),
  resourceUnknown: (resource: string, suggestions: string[]) =>
    new CliApiError(
      cliFailure("RESOURCE_UNKNOWN", `Unknown resource "${resource}".`, {
        resource,
        hint:
          suggestions.length > 0
            ? `Closest names: ${suggestions.join(", ")}. Run \`lifeos modules\` for discovery.`
            : "Run `lifeos modules` for discovery.",
      }),
    ),
  actionUnknown: (resource: string, action: string, suggestions: string[]) =>
    new CliApiError(
      cliFailure(
        "ACTION_UNKNOWN",
        `Unknown action "${action}" for "${resource}".`,
        {
          resource,
          action,
          hint:
            suggestions.length > 0
              ? `Closest actions: ${suggestions.join(", ")}. Run \`lifeos describe ${resource}\`.`
              : `Run \`lifeos describe ${resource}\`.`,
        },
      ),
    ),
  recordNotFound: (
    resource: string,
    message = "Record not found.",
    options: Partial<CliFailure> = {},
  ) =>
    new CliApiError(
      cliFailure("RECORD_NOT_FOUND", message, { resource, ...options }),
    ),
  conflict: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("CONFLICT", message, options)),
  actionNotEligible: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("ACTION_NOT_ELIGIBLE", message, options)),
  actionPlanned: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("ACTION_PLANNED", message, options)),
  cliDisabled: () =>
    new CliApiError(
      cliFailure(
        "CLI_DISABLED",
        "The CLI feature is disabled on this server.",
        {
          hint: "Set LIFEOS_CLI_ENABLED=false to disable it; remove the variable (or set it to any other value) to re-enable.",
        },
      ),
    ),
  incompatibleVersion: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("INCOMPATIBLE_VERSION", message, options)),
  serviceUnavailable: (message: string, options: Partial<CliFailure> = {}) =>
    new CliApiError(cliFailure("SERVICE_UNAVAILABLE", message, options)),
  internalError: (
    message = "Internal server error.",
    options: Partial<CliFailure> = {},
  ) => new CliApiError(cliFailure("INTERNAL_ERROR", message, options)),
};

export interface CliMeta {
  apiVersion: 1;
  requestId: string;
  nextCursor?: string | null;
}

/** Success envelope factory. */
export function cliSuccessBody<T>(
  data: T,
  requestId: string,
  nextCursor?: string | null,
): { success: true; data: T; meta: CliMeta } {
  const meta: CliMeta = { apiVersion: 1, requestId };
  if (nextCursor !== undefined) {
    meta.nextCursor = nextCursor;
  }
  return { success: true, data, meta };
}

/** Error envelope factory. Accepts a failure or a thrown CliApiError. */
export function cliErrorBody(
  failure: CliFailure | CliApiError,
  requestId: string,
): CliErrorEnvelope {
  const resolved: CliFailure =
    failure instanceof CliApiError ? failure.failure : failure;
  const error: CliErrorBody = {
    code: resolved.code,
    message: resolved.message,
  };
  if (resolved.resource !== undefined) error.resource = resolved.resource;
  if (resolved.action !== undefined) error.action = resolved.action;
  if (resolved.hint !== undefined) error.hint = resolved.hint;
  if (resolved.details !== undefined) error.details = resolved.details;
  return {
    success: false,
    error,
    meta: { apiVersion: 1, requestId },
  };
}

/** Convert a Zod error into sanitized field-path details (no values). */
export function zodDetails(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>;
}): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join(".") || "input",
    message: issue.message,
  }));
}

/** Suggest the closest names from a candidate list (edit-distance aware). */
export function closestNames(input: string, candidates: string[]): string[] {
  const needle = input.toLowerCase();
  const distance = (a: string, b: string): number => {
    const rows = Array.from({ length: a.length + 1 }, (_, i) => [
      i,
      ...new Array<number>(b.length).fill(0),
    ]);
    for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
    for (let i = 1; i <= a.length; i += 1) {
      for (let j = 1; j <= b.length; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        rows[i][j] = Math.min(
          rows[i - 1][j] + 1,
          rows[i][j - 1] + 1,
          rows[i - 1][j - 1] + cost,
        );
      }
    }
    return rows[a.length][b.length];
  };
  const scored = candidates
    .map((candidate) => {
      const haystack = candidate.toLowerCase();
      let score: number;
      if (haystack === needle) score = 100;
      else if (haystack.startsWith(needle) || needle.startsWith(haystack))
        score = 90;
      else {
        const max = Math.max(haystack.length, needle.length);
        score = Math.round(((max - distance(needle, haystack)) / max) * 100);
      }
      return { candidate, score };
    })
    .filter((entry) => entry.score >= 50)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((entry) => entry.candidate);
}
