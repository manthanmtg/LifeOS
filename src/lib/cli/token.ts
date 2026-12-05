/**
 * Personal access token (PAT) lifecycle for the LifeOS CLI.
 *
 * Singleton credential stored in the Mongo `cli_credentials` collection with
 * the fixed `_id: "admin"`. The plaintext token is returned exactly once at
 * issuance; only a SHA-256 digest is retained. Verification is constant-time
 * over equal-length digests — the token's random entropy means no password
 * hashing or reversible encryption is required.
 *
 * Storage deliberately lives outside system/content/metrics so ordinary
 * application backups and discovery never see token material.
 */

import "server-only";

import { randomUUID, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/mongodb";

export const CLI_CREDENTIALS_COLLECTION = "cli_credentials";
export const CLI_CREDENTIAL_ID = "admin";
export const CLI_TOKEN_PREFIX = "lifeos_pat_";
/** 32 random bytes encoded as base64url (43 characters, no padding). */
export const CLI_TOKEN_SECRET_LENGTH = 43;

export type CliCredentialMode = "read" | "write";
export type CliCredentialState = "active" | "expired" | "revoked" | "absent";

export interface CliCredentialMetadata {
  state: CliCredentialState;
  generationId: string | null;
  mode: CliTokenModeForState;
  createdAt: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
}

type CliTokenModeForState = CliCredentialMode | null;

interface CliCredentialDoc {
  _id: typeof CLI_CREDENTIAL_ID;
  generationId: string;
  /** SHA-256 hex digest of the full prefixed token; null when revoked. */
  digest: string | null;
  mode: CliCredentialMode;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
}

export interface IssuedCliToken {
  metadata: CliCredentialMetadata;
  /** One-time plaintext token. Never stored, logged, or echoed again. */
  token: string;
}

export interface VerifiedCliToken {
  generationId: string;
  mode: CliCredentialMode;
}

export class CliTokenError extends Error {
  readonly conflict: boolean;
  readonly metadata: CliCredentialMetadata | null;

  constructor(
    message: string,
    options: { conflict?: boolean; metadata?: CliCredentialMetadata | null } = {},
  ) {
    super(message);
    this.name = "CliTokenError";
    this.conflict = options.conflict ?? false;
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

function metadataFromDoc(doc: CliCredentialDoc | null): CliCredentialMetadata {
  if (!doc) {
    return {
      state: "absent",
      generationId: null,
      mode: null,
      createdAt: null,
      expiresAt: null,
      lastUsedAt: null,
    };
  }
  let state: CliCredentialState;
  if (doc.digest === null) {
    state = "revoked";
  } else if (new Date(doc.expiresAt).getTime() <= Date.now()) {
    state = "expired";
  } else {
    state = "active";
  }
  return {
    state,
    generationId: doc.generationId,
    mode: doc.mode,
    createdAt: doc.createdAt,
    expiresAt: doc.expiresAt,
    lastUsedAt: doc.lastUsedAt,
  };
}

async function credentialsCollection() {
  const db = await getDb();
  return db.collection<CliCredentialDoc>(CLI_CREDENTIALS_COLLECTION);
}

/** Idempotently ensure storage indexes. Safe to call on every request. */
export async function ensureCliTokenIndexes(): Promise<void> {
  const collection = await credentialsCollection();
  // Lookup by digest is the only hot verification path.
  await collection.createIndex(
    { digest: 1 },
    { unique: true, sparse: true, name: "digest_unique" },
  );
}

/** Metadata for the Settings panel. Never includes digest or plaintext. */
export async function getCliTokenMetadata(): Promise<CliCredentialMetadata> {
  const collection = await credentialsCollection();
  const doc = await collection.findOne({ _id: CLI_CREDENTIAL_ID });
  return metadataFromDoc(doc);
}

/**
 * Issue a new token (first issuance with `expectedGeneration: null`) or
 * replace the current one with a generation-conditional update. Returns the
 * plaintext token exactly once.
 */
export async function issueCliToken(options: {
  mode: CliCredentialMode;
  lifetimeDays: 30 | 90;
  /** null for first issuance, otherwise the last observed generation ID. */
  expectedGeneration: string | null;
}): Promise<IssuedCliToken> {
  const { mode, lifetimeDays, expectedGeneration } = options;
  if (mode !== "read" && mode !== "write") {
    throw new CliTokenError("Mode must be 'read' or 'write'.");
  }
  if (!LIFETIMES.has(lifetimeDays)) {
    throw new CliTokenError("lifetimeDays must be 30 or 90.");
  }

  const collection = await credentialsCollection();
  await ensureCliTokenIndexes();

  const secret = randomBytes(32).toString("base64url");
  const token = `${CLI_TOKEN_PREFIX}${secret}`;
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + lifetimeDays * 24 * 60 * 60 * 1000,
  ).toISOString();
  const doc: CliCredentialDoc = {
    _id: CLI_CREDENTIAL_ID,
    generationId: randomUUID(),
    digest: digestToken(token),
    mode,
    createdAt: now.toISOString(),
    expiresAt,
    lastUsedAt: null,
  };

  if (expectedGeneration === null) {
    // First issuance: insert at the fixed ID; duplicate key means an active
    // credential already exists and the caller must observe its generation.
    try {
      await collection.insertOne(doc);
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code === 11000) {
        const current = await getCliTokenMetadata();
        throw new CliTokenError(
          "A credential already exists. Pass expectedGeneration to rotate it.",
          { conflict: true, metadata: current },
        );
      }
      throw error;
    }
    return { metadata: metadataFromDoc(doc), token };
  }

  // Replacement: atomically condition on the expected generation so a stale
  // tab cannot resurrect or clobber a newer credential.
  const updated = await collection.findOneAndUpdate(
    { _id: CLI_CREDENTIAL_ID, generationId: expectedGeneration },
    {
      $set: {
        generationId: doc.generationId,
        digest: doc.digest,
        mode: doc.mode,
        createdAt: doc.createdAt,
        expiresAt: doc.expiresAt,
        lastUsedAt: null,
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) {
    const current = await getCliTokenMetadata();
    throw new CliTokenError(
      "The credential changed since it was last observed. Reload and retry.",
      { conflict: true, metadata: current },
    );
  }
  return { metadata: metadataFromDoc(updated), token };
}

/**
 * Revoke the credential by generation. A repeated revoke of the same
 * generation succeeds; a stale generation against an active credential
 * returns a conflict.
 */
export async function revokeCliToken(
  expectedGeneration: string,
): Promise<CliCredentialMetadata> {
  if (typeof expectedGeneration !== "string" || expectedGeneration.length === 0) {
    throw new CliTokenError("expectedGeneration is required.");
  }
  const collection = await credentialsCollection();

  const doc = await collection.findOne({ _id: CLI_CREDENTIAL_ID });
  if (!doc) {
    // Nothing was ever issued (or storage is fresh): already revoked.
    return metadataFromDoc(null);
  }

  if (doc.generationId !== expectedGeneration) {
    if (doc.digest !== null && new Date(doc.expiresAt).getTime() > Date.now()) {
      const current = await getCliTokenMetadata();
      throw new CliTokenError(
        "The credential changed since it was last observed. Reload and retry.",
        { conflict: true, metadata: current },
      );
    }
    // Revoked or expired with a different generation: nothing active left.
    return metadataFromDoc(doc);
  }

  const updated = await collection.findOneAndUpdate(
    { _id: CLI_CREDENTIAL_ID, generationId: expectedGeneration },
    { $set: { digest: null } },
    { returnDocument: "after" },
  );
  if (!updated) {
    // Concurrent rotation between the read and the update: stale generation.
    const current = await getCliTokenMetadata();
    throw new CliTokenError(
      "The credential changed since it was last observed. Reload and retry.",
      { conflict: true, metadata: current },
    );
  }
  return metadataFromDoc(updated);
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
  const doc = await collection.findOne({ _id: CLI_CREDENTIAL_ID });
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
  // the generation so rotation invalidates pending usage updates.
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  await collection
    .updateOne(
      {
        _id: CLI_CREDENTIAL_ID,
        generationId: doc.generationId,
        $or: [
          { lastUsedAt: { $lt: fiveMinutesAgo } },
          { lastUsedAt: null },
        ],
      },
      { $set: { lastUsedAt: nowIso() } },
    )
    .catch(() => undefined);

  return { generationId: doc.generationId, mode: doc.mode };
}
