/**
 * Record versions and keyset pagination for the CLI content adapters.
 *
 * - A record version is a canonical digest of payload, visibility and
 *   timestamps, so same-millisecond browser edits are detected.
 * - A list cursor is an opaque base64url JSON payload encoding the version,
 *   resource, last key and filter fingerprint; every decoded field is
 *   validated and the filter is rebuilt server-side.
 */

import { createHash } from "node:crypto";
import { ObjectId, type Db, type WithId, type Document } from "mongodb";
import type { ContentDocument } from "@/lib/types";
import { CliErrors } from "./errors";

export interface ContentRecord extends WithId<Document> {
  module_type: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
  payload: unknown;
}

/** Stable JSON stringification with sorted object keys. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
    .join(",")}}`;
}

/**
 * Deeply remove keys whose value is `undefined`. The Mongo driver writes
 * `undefined` as BSON null, so stripping before insert keeps the stored
 * document byte-identical to the object the version digest was computed
 * from — otherwise create→update round-trips spuriously conflict.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (item === undefined) continue;
      out[key] = stripUndefinedDeep(item);
    }
    return out as unknown as T;
  }
  return value;
}

/** Derive an opaque version token from the stored record state. */
export function recordVersion(record: {
  payload: unknown;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}): string {
  const canonical = stableStringify({
    payload: record.payload,
    is_public: record.is_public,
    created_at: record.created_at,
    updated_at: record.updated_at,
  });
  return `v1-${createHash("sha256").update(canonical).digest("hex").slice(0, 32)}`;
}

/** Version token format check before a comparison is attempted. */
export function versionFormatValid(version: unknown): version is string {
  return typeof version === "string" && /^v1-[0-9a-f]{32}$/.test(version);
}

/** Version token for a system subdocument (e.g. expenseSettings) used for CAS. */
export function subdocumentVersion(value: unknown): string {
  return `v1-${createHash("sha256")
    .update(stableStringify(value))
    .digest("hex")
    .slice(0, 32)}`;
}

/** 24-hex content id check shared by every adapter. */
export function contentIdValid(id: unknown): id is string {
  return typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
}

export interface CursorPayload {
  v: 1;
  r: string;
  k: string;
  f: string;
}

/** Filter fingerprint guards reuse of a cursor with different filters. */
export function filterFingerprint(filters: Record<string, string>): string {
  return createHash("sha256")
    .update(stableStringify(filters))
    .digest("hex")
    .slice(0, 16);
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeCursor(
  cursor: string,
  expectedResource: string,
  fingerprint: string,
): CursorPayload {
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw CliErrors.invalidInput("Malformed pagination cursor.");
  }
  const value = payload as Partial<CursorPayload> | null;
  if (
    !value ||
    value.v !== 1 ||
    typeof value.r !== "string" ||
    typeof value.k !== "string" ||
    typeof value.f !== "string" ||
    !contentIdValid(value.k)
  ) {
    throw CliErrors.invalidInput("Malformed pagination cursor.");
  }
  if (value.r !== expectedResource) {
    throw CliErrors.invalidInput(
      "Cursor belongs to a different resource. Restart listing without --cursor.",
    );
  }
  if (value.f !== fingerprint) {
    throw CliErrors.invalidInput(
      "Cursor was created with different filters. Restart listing without --cursor.",
    );
  }
  return value as CursorPayload;
}

/** Projection for content records returned through the CLI. */
export function projectRecord(record: ContentRecord) {
  return {
    id: String(record._id),
    version: recordVersion(record),
    is_public: record.is_public,
    created_at: record.created_at,
    updated_at: record.updated_at,
    payload: record.payload,
  };
}

/** Build the exact-match precondition filter for conditional mutations. */
export function conditionFilter(
  record: ContentRecord,
): Record<string, unknown> {
  return {
    _id: record._id,
    module_type: record.module_type,
    is_public: record.is_public,
    created_at: record.created_at,
    updated_at: record.updated_at,
    payload: record.payload,
  };
}

/** Validate a list limit parameter. */
export function parseLimit(
  raw: string | null | undefined,
  fallback = 50,
): number {
  if (raw === null || raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw CliErrors.invalidInput("limit must be an integer between 1 and 100.");
  }
  return value;
}

/** Fetch a page of content records using keyset pagination on (module_type, _id). */
export async function fetchContentPage(
  db: Db,
  options: {
    /** Resource name encoded into the cursor (not the Mongo type). */
    resource: string;
    moduleType: string;
    limit: number;
    cursor?: CursorPayload;
    fingerprint: string;
    extraFilter?: Record<string, unknown>;
  },
): Promise<{ records: ContentRecord[]; nextCursor: string | null }> {
  const filter: Record<string, unknown> = {
    module_type: options.moduleType,
    ...(options.extraFilter ?? {}),
  };

  if (options.cursor) {
    filter._id = { $lt: new ObjectId(options.cursor.k) };
  }

  const collection = db.collection<ContentRecord>("content");
  const records = (await collection
    .find(filter)
    .sort([["_id", -1 as const]])
    .limit(options.limit + 1)
    .toArray()) as ContentRecord[];

  const page = records.slice(0, options.limit);
  const hasMore = records.length > options.limit;
  const nextCursor =
    hasMore && page.length > 0
      ? encodeCursor({
          v: 1,
          r: options.resource,
          k: String(page[page.length - 1]._id),
          f: options.fingerprint,
        })
      : null;

  return { records: page, nextCursor };
}

export type { ContentDocument };
