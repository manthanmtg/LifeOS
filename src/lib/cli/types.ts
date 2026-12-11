/**
 * Wire protocol DTOs for the LifeOS CLI API (v1).
 *
 * These types describe the catalog descriptors, success/error envelopes and
 * the failure contract shared by the server routes, the Vitest suite and the
 * Python client (see `cli_plan/`).
 */

/** Delivery state of a catalog action. */
export type CliActionState = "available" | "planned" | "ineligible";

/** Token access mode. `write` also implies read access. */
export type CliTokenMode = "read" | "write";

/** HTTP method used by an action. */
export type CliActionMethod = "GET" | "POST";

/** Kind of data an action returns. */
export type CliOutputKind = "list" | "record" | "value" | "file" | "none";

/** Grammar family the client uses to invoke the action. */
export type CliVerb = "list" | "get" | "create" | "update" | "delete" | "run";

/** A declared list filter (query parameter) accepted by an action. */
export interface CliFilterDescriptor {
  /** Filter key as sent by the client, e.g. `category`. */
  name: string;
  /** What the filter selects. */
  description: string;
  /** Expected textual shape of the value. */
  type: "string" | "date" | "number" | "enum";
  /** Allowed values for enum filters. */
  values?: string[];
}

/** A single example request/response pair shown by `describe`. */
export interface CliExample {
  title: string;
  /** CLI grammar form, e.g. `lifeos list expenses --from 2026-12-01`. */
  command: string;
  /** Example request body for POST actions. */
  request?: unknown;
  /** Example success payload. */
  response?: unknown;
}

/** A JSON Schema document. */
export type CliJsonSchema = Record<string, unknown>;

/** Descriptor for one action exposed by a resource. */
export interface CliActionDescriptor {
  /** Action key used in `/api/cli/v1/resources/{resource}/{action}`. */
  name: string;
  /** Grammar family. */
  verb: CliVerb;
  /** `read` actions need a read-capable token; `write` needs write. */
  mode: CliTokenMode;
  /** HTTP method for the wire call. */
  method: CliActionMethod;
  /** Requires a record identifier. */
  requiresId?: boolean;
  /** Requires a parent record identifier (child resources). */
  requiresParentId?: boolean;
  /** Requires the observed version token for conditional mutation. */
  requiresVersion?: boolean;
  /** Prompts for confirmation or requires --yes in headless mode. */
  requiresConfirmation?: boolean;
  /** JSON Schema of `input` for POST bodies / typed flags. */
  inputSchema?: CliJsonSchema;
  /** Declared query filters for list actions. */
  filters?: CliFilterDescriptor[];
  /** Shape of the returned `data`. */
  outputKind: CliOutputKind;
  /** Columns shown by human-readable tables. */
  tableColumns?: string[];
  /** Delivery state. */
  state: CliActionState;
  /** Required reason for `planned` / `ineligible` actions. */
  reason?: string;
  /** Delivery wave for planned actions. */
  wave?: string;
  /** Where to perform the operation in the browser. */
  uiHint?: string;
  /** Modules that must also be enabled (dependency). */
  requiredModules?: string[];
  /** Documented examples. */
  examples?: CliExample[];
}

/** Descriptor for a CLI resource. */
export interface CliResourceDescriptor {
  /** Stable resource name (registry slug, or `parent.child`). */
  name: string;
  /** Owning module slug. */
  owner: string;
  /** Human summary. */
  summary: string;
  /** Mongo `module_type` for content-backed resources. */
  contentType?: string;
  actions: CliActionDescriptor[];
}

/** Descriptor for a module entry in the capabilities document. */
export interface CliModuleDescriptor {
  slug: string;
  status: CliActionState;
  reason?: string;
}

/** A surface that is intentionally outside module-data access. */
export interface CliExcludedSurface {
  name: string;
  summary: string;
  reason: string;
  /** Browser workflow to use instead. */
  uiHint: string;
}

/** Successful wire envelope. */
export interface CliSuccessEnvelope<T = unknown> {
  success: true;
  data: T;
  meta: {
    apiVersion: 1;
    requestId: string;
    nextCursor?: string | null;
  };
}

/** Error body inside a failed envelope. */
export interface CliErrorBody {
  code: string;
  message: string;
  resource?: string;
  action?: string;
  hint?: string;
  /** Field-level validation details; secrets are never included. */
  details?: unknown;
}

/** Failed wire envelope. */
export interface CliErrorEnvelope {
  success: false;
  error: CliErrorBody;
  meta: {
    apiVersion: 1;
    requestId: string;
  };
}

/** Stable error codes of the v1 contract. */
export const CLI_ERROR_CODES = [
  "INVALID_INPUT",
  "INPUT_TOO_LARGE",
  "VALIDATION_FAILED",
  "INVALID_TOKEN",
  "INSUFFICIENT_SCOPE",
  "MODULE_DISABLED",
  "RESOURCE_UNKNOWN",
  "ACTION_UNKNOWN",
  "RECORD_NOT_FOUND",
  "CONFLICT",
  "MODULE_NOT_ELIGIBLE",
  "ACTION_NOT_ELIGIBLE",
  "ACTION_PLANNED",
  "CLI_DISABLED",
  "INCOMPATIBLE_VERSION",
  "RATE_LIMITED",
  "SERVICE_UNAVAILABLE",
  "INTERNAL_ERROR",
] as const;

export type CliErrorCode = (typeof CLI_ERROR_CODES)[number];
