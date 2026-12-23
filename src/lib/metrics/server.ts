import type { contentAction } from "./content-action";
import "server-only";

import type { Db } from "mongodb";
import { after } from "next/server";
import { moduleRegistry } from "@/registry";
import { getDb } from "@/lib/mongodb";
import { MetricEventSchema } from "@/lib/schemas";
import { METRIC_VERSION } from "./contract";

const contentOwners = new Map([
  ...Object.entries(moduleRegistry).map(
    ([slug, config]) => [config.contentType, slug] as const,
  ),
  ["expense_space_entry", "expense-spaces"],
  ["expense_space_document", "expense-spaces"],
  ["portfolio_resume", "portfolio"],
  ["fitness_bca", "fitness"],
  ["fitness_weigh_in", "fitness"],
  ["rain_entry", "rain-tracker"],
  ["bill_folder", "bills"],
  ["warranty_document", "warranty"],
  ["insurance_file", "insurance"],
  ["wishlist_item", "wishlist"],
] as const);
export function contentOwner(type: string) {
  return contentOwners.get(type);
}

interface CliOperation {
  source: "cli";
  module: string;
  resource: string;
  action: string;
  mode: "read" | "write";
  status: number;
  durationMs: number;
  errorCode?: string;
}
type Operation =
  | CliOperation
  | { source: "api"; module: string; action: string; resource: string };

// Construct from a closed set of fields. Never spread a request, token or result.
export async function recordOperation(operation: Operation, db?: Db) {
  try {
    const { source, module, resource, action } = operation;
    if (!Object.hasOwn(moduleRegistry, module) || module === "analytics")
      return;
    const metadata =
      source === "cli"
        ? {
            resource,
            action,
            mode: operation.mode,
            status: operation.status,
            duration_ms: Math.max(0, operation.durationMs),
            ...(operation.errorCode ? { error_code: operation.errorCode } : {}),
          }
        : { resource };
    const metric = MetricEventSchema.parse({
      module,
      action: source === "cli" ? `cli_${action.replaceAll("-", "_")}` : action,
      path: `/${source}/${resource}/${action}`,
      is_admin: true,
      metadata,
    });
    const database = db ?? (await getDb());
    await database.collection("metrics").insertOne(
      {
        ...metric,
        source,
        schema_version: METRIC_VERSION,
        timestamp: new Date().toISOString(),
      },
      { timeoutMS: 500 },
    );
  } catch {
    console.warn("Could not record module analytics");
  }
}

// Route handlers queue telemetry only once the write succeeds. No request data is retained.
export function recordMutation(
  module: string,
  action: string,
  resource = module,
) {
  try {
    after(() => recordOperation({ source: "api", module, resource, action }));
  } catch {
    // No Next request context (e.g. a direct handler call). Never retry a business write.
  }
}
export function recordContentMutation(
  type: string,
  action: ReturnType<typeof contentAction> | "delete",
) {
  const owner = contentOwner(type);
  if (owner) recordMutation(owner, action, type);
}

export function withModuleAnalytics<Args extends unknown[], R extends Response>(
  module: string,
  action: string,
  handler: (...args: Args) => Promise<R>,
) {
  return async (...args: Args): Promise<R> => {
    const response = await handler(...args);
    if (response.ok) recordMutation(module, action);
    return response;
  };
}
