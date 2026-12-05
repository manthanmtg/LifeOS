/**
 * Personal access token (PAT) lifecycle for the LifeOS CLI.
 *
 * One Mongo document per token in the `cli_credentials` collection. The
 * plaintext token is returned exactly once at issuance; only a SHA-256
 * digest is retained. Verification matches by digest through a unique
 * sparse index and compares in constant time — the token's random entropy
 * means no password hashing or reversible encryption is required.
 *
 * The legacy singleton (`_id: "admin"`, no name) is migrated lazily and
 * race-safely into a token named "default"; its digest keeps working
 * unchanged. Storage deliberately lives outside system/content/metrics so
 * ordinary application backups and discovery never see token material.
 */

import "server-only";

import { randomUUID, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/mongodb";

export const CLI_CREDENTIALS_COLLECTION = "cli_credentials";
export const CLI_CREDENTIAL_ID = "admin";
export const CLI_TOKEN_PREFIX = "lifeos_pat_";
/** 32 random bytes encoded as base64url (43 characters, no padding). */
export const CLI_TOKEN_SECRET_LENGTH = 43;
export const CLI_TOKEN_MAX_COUNT = 10;
export const CLI_TOKEN_NAME_MAX_LENGTH = 64;

export type CliCredentialMode = "read" | "write";
export type CliCredentialState = "active" | "expired" | "revoked" | "absent";

export interface CliCredentialMetadata {
  /** Stable per-token id (the document _id). */
  tokenId: string | null;
  /** Human-chosen unique name; "default" for the migrated legacy token. */
  name: string | null;
  state: CliCredentialState;
  /**
   * Wire-compatibility alias of tokenId. Older clients and rollout logs
   * read the generation; it is per token since the token-manager release.
   */
  generationId: string | null;
  mode: CliCredentialMode | null;
  createdAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

interface CliTokenDoc {
  _id: string;
  name: string;
  nameKey: string;
  /** SHA-256 hex digest of the full prefixed token; null when revoked. */
  digest: string | null;
  mode: CliCredentialMode;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

export interface IssuedCliToken {
  metadata: CliCredentialMetadata;
  /** One-time plaintext token. Never stored, logged, or echoed again. */
  token: string;
}

export interface VerifiedCliToken {
  generationId: string;
  tokenName: string;
  mode: CliCredentialMode;
  expiresAt: string;
}

export class CliTokenError extends Error {
  readonly conflict: boolean;
  readonly notFound: boolean;
  readonly metadata: CliCredentialMetadata | null;

  constructor(
    message: string,
    options: {
      conflict?: boolean;
      notFound?: boolean;
      metadata?: CliCredentialMetadata | null;
    } = {},
  ) {
    super(message);
    this.name = "CliTokenError";
    this.conflict = options.conflict ?? false;
    this.notFound = options.notFound ?? false;
    this.metadata = options.metadata ?? null;
  }
}

const LIFETIMES = new Set([30, 90]);

function nowIso(): string {
  return new Date().toISOString();
}

export function digestToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function tokenFormatValid(token: string): boolean {
  if (!token.startsWith(CLI_TOKEN_PREFIX)) return false;
  const secret = token.slice(CLI_TOKEN_PREFIX.length);
  return (
    secret.length === CLI_TOKEN_SECRET_LENGTH && /^[A-Za-z0-9_-]+$/.test(secret)
  );
}

function stateOf(doc: CliTokenDoc): CliCredentialState {
  if (doc.digest === null) return "revoked";
  if (new Date(doc.expiresAt).getTime() <= Date.now()) return "expired";
  return "active";
}

function metadataFromDoc(doc: CliTokenDoc): CliCredentialMetadata {
  return {
    tokenId: doc._id,
    name: doc.name,
    state: stateOf(doc),
    generationId: doc._id,
    mode: doc.mode,
    createdAt: doc.createdAt,
    expiresAt: doc.expiresAt,
    revokedAt: doc.revokedAt,
    lastUsedAt: doc.lastUsedAt,
  };
}

const STATE_ORDER: Record<string, number> = {
  active: 0,
  expired: 1,
  revoked: 2,
};

function metadataSortKey(metadata: CliCredentialMetadata): number {
  return STATE_ORDER[metadata.state] ?? 3;
}

async function credentialsCollection() {
  const db = await getDb();
  return db.collection<CliTokenDoc>(CLI_CREDENTIALS_COLLECTION);
}

/** Idempotently ensure storage indexes. Safe to call on every request. */
export async function ensureCliTokenIndexes(): Promise<void> {
  const collection = await credentialsCollection();
  // Lookup by digest is the only hot verification path; nameKey backs the
  // case-insensitive uniqueness rule.
  await collection.createIndex(
    { digest: 1 },
    { unique: true, sparse: true, name: "digest_unique" },
  );
  await collection.createIndex(
    { nameKey: 1 },
    { unique: true, sparse: true, name: "name_unique" },
  );
}

/**
 * Annotate the legacy singleton as a token named "default". Conditional on
 * the missing name, so concurrent callers race to a single idempotent write
 * and the digest never changes.
 */
async function migrateLegacyCredential(collection: {
  updateOne: (query: Record<string, unknown>, update: { $set: Record<string, unknown> }) => Promise<unknown>;
}): Promise<void> {
  await collection
    .updateOne(
      { _id: CLI_CREDENTIAL_ID, name: { $exists: false } },
      { $set: { name: "default", nameKey: "default", revokedAt: null } },
    )
    .catch(() => undefined);
}

function normalizeName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > CLI_TOKEN_NAME_MAX_LENGTH) {
    return null;
  }
  // Control characters could forge confusing UI output; refuse them.
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return null;
  return trimmed;
}

function nameKeyOf(name: string): string {
  return name.toLowerCase();
}

async function tokenCount(collection: {
  find: (query?: Record<string, unknown>) => { toArray: () => Promise<unknown[]> };
}): Promise<number> {
  const all = await collection.find({}).toArray();
  return all.length;
}

/** All tokens for the Settings panel, active first. Never digests/plaintext. */
export async function listCliTokenMetadata(): Promise<CliCredentialMetadata[]> {
  const collection = await credentialsCollection();
  await ensureCliTokenIndexes();
  await migrateLegacyCredential(collection);
  const docs = await collection.find({}).toArray();
  const metadata = (docs as CliTokenDoc[]).map(metadataFromDoc);
  return metadata.sort((left, right) => {
    const stateDelta = metadataSortKey(left) - metadataSortKey(right);
    if (stateDelta !== 0) return stateDelta;
    return (right.createdAt ?? "").localeCompare(left.createdAt ?? "");
  });
}

/** Metadata for one token, or null when the id is unknown. */
export async function getCliTokenMetadataById(
  tokenId: string,
): Promise<CliCredentialMetadata | null> {
  if (typeof tokenId !== "string" || tokenId.length === 0) {
    throw new CliTokenError("tokenId is required.");
  }
  const collection = await credentialsCollection();
  const doc = await collection.findOne({ _id: tokenId });
  return doc ? metadataFromDoc(doc as CliTokenDoc) : null;
}

/**
 * Create a new named token. Returns the plaintext token exactly once.
 * Conflicts: a case-insensitive duplicate name or the token cap.
 */
export async function createCliToken(options: {
  name: string;
  mode: CliCredentialMode;
  lifetimeDays: 30 | 90;
}): Promise<IssuedCliToken> {
  const name = normalizeName(options.name);
  if (name === null) {
    throw new CliTokenError(
      `name must be 1-${CLI_TOKEN_NAME_MAX_LENGTH} characters (no control characters).`,
    );
  }
  if (options.mode !== "read" && options.mode !== "write") {
    throw new CliTokenError("Mode must be 'read' or 'write'.");
  }
  if (!LIFETIMES.has(options.lifetimeDays)) {
    throw new CliTokenError("lifetimeDays must be 30 or 90.");
  }

  const collection = await credentialsCollection();
  await ensureCliTokenIndexes();
  await migrateLegacyCredential(collection);

  if ((await tokenCount(collection)) >= CLI_TOKEN_MAX_COUNT) {
    throw new CliTokenError(
      `Token limit reached (${CLI_TOKEN_MAX_COUNT}). Delete a token first.`,
      { conflict: true },
    );
  }

  const nameKey = nameKeyOf(name);
  if (await collection.findOne({ nameKey })) {
    throw new CliTokenError(`A token named "${name}" already exists.`, {
      conflict: true,
    });
  }

  const secret = randomBytes(32).toString("base64url");
  const token = `${CLI_TOKEN_PREFIX}${secret}`;
  const now = new Date();
  const doc: CliTokenDoc = {
    _id: randomUUID(),
    name,
    nameKey,
    digest: digestToken(token),
    mode: options.mode,
    createdAt: now.toISOString(),
    expiresAt: new Date(
      now.getTime() + options.lifetimeDays * 24 * 60 * 60 * 1000,
    ).toISOString(),
    revokedAt: null,
    lastUsedAt: null,
  };

  try {
    await collection.insertOne(doc);
  } catch (error) {
    const code = (error as { code?: number }).code;
    if (code === 11000) {
      // Real Mongo enforces both indexes; a concurrent create with the same
      // name (or a migrated default) lands here.
      throw new CliTokenError(`A token named "${name}" already exists.`, {
        conflict: true,
      });
    }
    throw error;
  }
  return { metadata: metadataFromDoc(doc), token };
}

/**
 * Replace one token's secret in place: same name and mode, fresh expiry.
 * Only active tokens rotate; a stale tokenId conflicts like the old
 * generation-conditional rotation.
 */
export async function rotateCliToken(options: {
  tokenId: string;
  lifetimeDays: 30 | 90;
}): Promise<IssuedCliToken> {
  if (typeof options.tokenId !== "string" || options.tokenId.length === 0) {
    throw new CliTokenError("tokenId is required.");
  }
  if (!LIFETIMES.has(options.lifetimeDays)) {
    throw new CliTokenError("lifetimeDays must be 30 or 90.");
  }

  const collection = await credentialsCollection();
  await migrateLegacyCredential(collection);
  const secret = randomBytes(32).toString("base64url");
  const token = `${CLI_TOKEN_PREFIX}${secret}`;
  const now = new Date();
  const nowIsoText = now.toISOString();

  const updated = await collection.findOneAndUpdate(
    {
      _id: options.tokenId,
      digest: { $ne: null },
      // Only an active (unexpired) token rotates; ISO strings compare.
      expiresAt: { $gt: nowIsoText },
    },
    {
      $set: {
        digest: digestToken(token),
        createdAt: now.toISOString(),
        expiresAt: new Date(
          now.getTime() + options.lifetimeDays * 24 * 60 * 60 * 1000,
        ).toISOString(),
        lastUsedAt: null,
      },
    },
  );
  if (!updated) {
    const existing = await collection.findOne({ _id: options.tokenId });
    if (!existing) {
      throw new CliTokenError("Unknown token.", { notFound: true });
    }
    if (stateOf(existing as CliTokenDoc) === "expired") {
      throw new CliTokenError(
        "This token has expired; create a new one instead of rotating it.",
        { conflict: true, metadata: metadataFromDoc(existing as CliTokenDoc) },
      );
    }
    throw new CliTokenError(
      "Only an active token can be rotated.",
      { conflict: true, metadata: metadataFromDoc(existing as CliTokenDoc) },
    );
  }
  return { metadata: metadataFromDoc(updated as CliTokenDoc), token };
}

/**
 * Revoke a token by id: the digest dies, the row stays for audit.
 * Repeated revokes succeed; an unknown id is an error.
 */
export async function revokeCliToken(tokenId: string): Promise<CliCredentialMetadata> {
  if (typeof tokenId !== "string" || tokenId.length === 0) {
    throw new CliTokenError("tokenId is required.");
  }
  const collection = await credentialsCollection();
  await migrateLegacyCredential(collection);

  const updated = await collection.findOneAndUpdate(
    { _id: tokenId, digest: { $ne: null } },
    { $set: { digest: null, revokedAt: nowIso() } },
  );
  if (updated) {
    return metadataFromDoc(updated as CliTokenDoc);
  }

  const existing = await collection.findOne({ _id: tokenId });
  if (!existing) {
    throw new CliTokenError("Unknown token.", { notFound: true });
  }
  // Already revoked or expired: idempotent no-op.
  return metadataFromDoc(existing as CliTokenDoc);
}

/**
 * Delete a token's row entirely. Active tokens must be revoked first so a
 * click can never silently kill a working credential.
 */
export async function deleteCliToken(tokenId: string): Promise<void> {
  if (typeof tokenId !== "string" || tokenId.length === 0) {
    throw new CliTokenError("tokenId is required.");
  }
  const collection = await credentialsCollection();

  const existing = await collection.findOne({ _id: tokenId });
  if (!existing) {
    throw new CliTokenError("Unknown token.", { notFound: true });
  }
  if (stateOf(existing as CliTokenDoc) === "active") {
    throw new CliTokenError(
      "This token is still active. Revoke it before deleting.",
      { conflict: true, metadata: metadataFromDoc(existing as CliTokenDoc) },
    );
  }
  await collection.findOneAndDelete({ _id: tokenId });
}

/**
 * Verify a bearer token. Returns null for malformed, unknown, revoked,
 * expired or mismatching tokens — treated identically. Reads from the
 * primary so revocation affects subsequent authorization checks.
 */
export async function verifyCliBearer(
  token: string | null | undefined,
): Promise<VerifiedCliToken | null> {
  if (!token || !tokenFormatValid(token)) {
    return null;
  }

  const collection = await credentialsCollection();
  const doc = (await collection.findOne({ digest: digestToken(token) })) as
    | CliTokenDoc
    | null;
  if (!doc || doc.digest === null) {
    return null;
  }
  if (new Date(doc.expiresAt).getTime() <= Date.now()) {
    return null;
  }

  const provided = Buffer.from(digestToken(token), "utf8");
  const stored = Buffer.from(doc.digest, "utf8");
  if (provided.length !== stored.length || !timingSafeEqual(provided, stored)) {
    return null;
  }

  // Throttled lastUsedAt: at most once every five minutes, conditional on
  // the token id so rotation invalidates pending usage updates.
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  await collection
    .updateOne(
      {
        _id: doc._id,
        $or: [
          { lastUsedAt: { $lt: fiveMinutesAgo } },
          { lastUsedAt: null },
        ],
      },
      { $set: { lastUsedAt: nowIso() } },
    )
    .catch(() => undefined);

  return {
    generationId: doc._id,
    tokenName: doc.name ?? "default",
    mode: doc.mode,
    expiresAt: doc.expiresAt,
  };
}
