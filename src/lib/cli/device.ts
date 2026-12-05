/**
 * CLI device login: `lifeos auth login --device`.
 *
 * The CLI generates a private high-entropy deviceCode (stored here as a
 * SHA-256 digest — same invariant as PATs) plus a short human userCode.
 * The admin approves on `/admin/cli/device`; approval mints a named PAT
 * via the token manager and stores it AES-256-GCM encrypted until the CLI
 * polls it. Delivery is exactly once: the poll response carries the
 * plaintext and the doc is consumed. Everything expires lazily.
 */

import "server-only";

import {
  randomBytes,
  randomUUID,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { getDb } from "@/lib/mongodb";
import { createCliToken, type CliCredentialMetadata } from "@/lib/cli/token";
import {
  sealSecret,
  openSecret,
  SecretBoxError,
  type SecretBoxEnvelope,
} from "@/lib/secret-box";

export const CLI_DEVICE_COLLECTION = "cli_device_logins";
export const DEVICE_LOGIN_TTL_MS = 10 * 60 * 1000;

/** XXX-XXX over an unambiguous alphabet. */
const USER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type DeviceLoginState = "pending" | "approved" | "denied" | "consumed";

export interface DeviceLoginMetadata {
  state: DeviceLoginState;
  userCode: string;
  createdAt: string;
  expiresAt: string;
  approvedAt: string | null;
}

interface DeviceLoginDoc {
  _id: string;
  /** SHA-256 hex digest of the private deviceCode. */
  deviceDigest: string;
  userCode: string;
  state: DeviceLoginState;
  /** Encrypted PAT envelope, present only between approval and pickup. */
  tokenEnvelope: SecretBoxEnvelope | null;
  tokenMetadata: Omit<CliCredentialMetadata, "state"> | null;
  createdAt: string;
  expiresAt: string;
  approvedAt: string | null;
}

export class DeviceLoginError extends Error {
  readonly notFound: boolean;
  readonly conflict: boolean;
  readonly metadata: DeviceLoginMetadata | null;

  constructor(
    message: string,
    options: {
      notFound?: boolean;
      conflict?: boolean;
      metadata?: DeviceLoginMetadata | null;
    } = {},
  ) {
    super(message);
    this.name = "DeviceLoginError";
    this.notFound = options.notFound ?? false;
    this.conflict = options.conflict ?? false;
    this.metadata = options.metadata ?? null;
  }
}

function digestCode(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

function nowIso(): string {
  return new Date().toISOString();
}

export function generateUserCode(): string {
  const pick = () =>
    USER_CODE_ALPHABET[
      Math.floor(randomBytes(1)[0] % USER_CODE_ALPHABET.length)
    ];
  const letters = `${pick()}${pick()}${pick()}`;
  const digits = `${pick()}${pick()}${pick()}`;
  return `${letters}-${digits}`;
}

function deviceCodeFormatValid(code: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(code);
}

function userCodeFormatValid(code: string): boolean {
  return /^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(code);
}

function metadataFromDoc(doc: DeviceLoginDoc): DeviceLoginMetadata {
  return {
    state: doc.state,
    userCode: doc.userCode,
    createdAt: doc.createdAt,
    expiresAt: doc.expiresAt,
    approvedAt: doc.approvedAt,
  };
}

async function deviceCollection() {
  const db = await getDb();
  return db.collection<DeviceLoginDoc>(CLI_DEVICE_COLLECTION);
}

/** Idempotently ensure the userCode uniqueness index. */
export async function ensureDeviceLoginIndexes(): Promise<void> {
  const collection = await deviceCollection();
  await collection.createIndex(
    { userCode: 1 },
    { unique: true, name: "user_code_unique" },
  );
}

function expired(doc: DeviceLoginDoc): boolean {
  return new Date(doc.expiresAt).getTime() <= Date.now();
}

/**
 * Register a device login. The deviceCode is supplied by the CLI and kept
 * only as a digest. The userCode may collide; up to a few retries pick a
 * fresh one (the CLI treats the response's userCode as authoritative).
 */
export async function startDeviceLogin(options: {
  deviceCode: string;
  userCode?: string;
}): Promise<{ metadata: DeviceLoginMetadata; userCode: string }> {
  if (!deviceCodeFormatValid(options.deviceCode)) {
    throw new DeviceLoginError("deviceCode must be 43 base64url characters.");
  }
  let userCode =
    options.userCode && userCodeFormatValid(options.userCode)
      ? options.userCode
      : generateUserCode();

  const collection = await deviceCollection();
  await ensureDeviceLoginIndexes();
  await cleanupExpiredLogins(collection);

  const now = nowIso();
  const expiresAt = new Date(Date.now() + DEVICE_LOGIN_TTL_MS).toISOString();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await collection.insertOne({
        _id: randomUUID(),
        deviceDigest: digestCode(options.deviceCode),
        userCode,
        state: "pending",
        tokenEnvelope: null,
        tokenMetadata: null,
        createdAt: now,
        expiresAt,
        approvedAt: null,
      });
      return {
        metadata: {
          state: "pending",
          userCode,
          createdAt: now,
          expiresAt,
          approvedAt: null,
        },
        userCode,
      };
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code === 11000) {
        // userCode taken (or a stale unique index hit): try another.
        userCode = generateUserCode();
        continue;
      }
      throw error;
    }
  }
  throw new DeviceLoginError(
    "Could not allocate a free device code; try again.",
    { conflict: true },
  );
}

async function cleanupExpiredLogins(collection: {
  deleteMany?: (query: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> {
  if (typeof collection.deleteMany !== "function") {
    return; // mock collections in tests may not implement it
  }
  await collection
    .deleteMany({ expiresAt: { $lt: nowIso() } })
    .catch(() => undefined);
}

async function findActiveByDigest(
  collection: {
    findOne: (query: Record<string, unknown>) => Promise<DeviceLoginDoc | null>;
  },
  deviceCode: string,
): Promise<DeviceLoginDoc | null> {
  const provided = Buffer.from(digestCode(deviceCode), "utf8");
  const doc = await collection.findOne({
    deviceDigest: digestCode(deviceCode),
  });
  if (!doc) {
    return null;
  }
  const stored = Buffer.from(doc.deviceDigest, "utf8");
  if (provided.length !== stored.length || !timingSafeEqual(provided, stored)) {
    return null;
  }
  if (expired(doc)) {
    return null; // expired is indistinguishable from unknown to the caller
  }
  return doc;
}

/** Poll once. Returns the state and, exactly once, the minted token. */
export async function pollDeviceLogin(options: {
  deviceCode: string;
}): Promise<
  | { status: "pending" }
  | { status: "denied" }
  | { status: "approved"; token: string; metadata: DeviceLoginMetadata }
> {
  if (!deviceCodeFormatValid(options.deviceCode)) {
    throw new DeviceLoginError("deviceCode must be 43 base64url characters.");
  }
  const collection = await deviceCollection();
  const doc = await findActiveByDigest(collection, options.deviceCode);
  if (!doc) {
    return { status: "pending" };
  }
  if (doc.state === "denied") {
    return { status: "denied" };
  }
  if (doc.state === "pending" || !doc.tokenEnvelope) {
    return { status: "pending" };
  }
  if (doc.state === "consumed") {
    return { status: "pending" };
  }

  // Approved: deliver once, atomically consumed.
  const consumed = await collection.findOneAndUpdate(
    { _id: doc._id, state: "approved" },
    {
      $set: {
        state: "consumed",
        tokenEnvelope: null,
        tokenMetadata: null,
      },
    },
  );
  if (!consumed) {
    // Another poll won the delivery.
    return { status: "pending" };
  }
  return {
    status: "approved",
    token: openSecret(doc.tokenEnvelope),
    metadata: metadataFromDoc(doc),
  };
}

/**
 * Admin approval: validate the userCode, mint a named PAT and park it
 * encrypted until the CLI picks it up. Safe to call repeatedly while
 * pending; approving twice answers with the approved state.
 */
export async function approveDeviceLogin(options: {
  userCode: string;
  name: string;
  mode: "read" | "write";
  lifetimeDays: 30 | 90;
}): Promise<DeviceLoginMetadata> {
  if (!userCodeFormatValid(options.userCode)) {
    throw new DeviceLoginError("userCode must look like ABC-123.", {
      notFound: true,
    });
  }
  const collection = await deviceCollection();
  await ensureDeviceLoginIndexes();
  await cleanupExpiredLogins(collection);

  const doc = await collection.findOne({ userCode: options.userCode });
  if (!doc || expired(doc)) {
    throw new DeviceLoginError(
      "No pending device login with that code (it may have expired).",
      { notFound: true },
    );
  }
  if (doc.state === "denied") {
    throw new DeviceLoginError("This device login was denied.", {
      conflict: true,
      metadata: metadataFromDoc(doc),
    });
  }
  if (doc.state === "consumed") {
    throw new DeviceLoginError("This device login was already used.", {
      conflict: true,
      metadata: metadataFromDoc(doc),
    });
  }
  if (doc.state === "approved") {
    // Idempotent: the CLI has not picked it up yet.
    return metadataFromDoc(doc);
  }

  // Mint the named token (cap/duplicate-name conflicts surface to the page).
  const issued = await createCliToken({
    name: options.name,
    mode: options.mode,
    lifetimeDays: options.lifetimeDays,
  });

  const updated = await collection.findOneAndUpdate(
    { _id: doc._id, state: "pending" },
    {
      $set: {
        state: "approved",
        tokenEnvelope: sealSecret(issued.token),
        tokenMetadata: {
          tokenId: issued.metadata.tokenId,
          name: issued.metadata.name,
          generationId: issued.metadata.generationId,
          mode: issued.metadata.mode,
          createdAt: issued.metadata.createdAt,
          expiresAt: issued.metadata.expiresAt,
          revokedAt: issued.metadata.revokedAt,
          lastUsedAt: issued.metadata.lastUsedAt,
        },
        approvedAt: nowIso(),
      },
    },
  );
  if (!updated) {
    // A concurrent approval or denial raced us; the token we minted is
    // unused — revoke it so it does not linger as an active credential.
    const { revokeCliToken } = await import("@/lib/cli/token");
    await revokeCliToken(issued.metadata.tokenId as string).catch(
      () => undefined,
    );
    throw new DeviceLoginError(
      "The device login changed while approving. Retry.",
      { conflict: true },
    );
  }
  return metadataFromDoc(updated as DeviceLoginDoc);
}

/** Admin denial: the CLI's next poll sees denied and exits cleanly. */
export async function denyDeviceLogin(
  userCode: string,
): Promise<DeviceLoginMetadata> {
  if (!userCodeFormatValid(userCode)) {
    throw new DeviceLoginError("userCode must look like ABC-123.", {
      notFound: true,
    });
  }
  const collection = await deviceCollection();
  const doc = await collection.findOne({ userCode });
  if (!doc || expired(doc)) {
    throw new DeviceLoginError(
      "No pending device login with that code (it may have expired).",
      { notFound: true },
    );
  }
  if (doc.state === "pending") {
    const updated = await collection.findOneAndUpdate(
      { _id: doc._id, state: "pending" },
      { $set: { state: "denied", tokenEnvelope: null, tokenMetadata: null } },
    );
    if (!updated) {
      throw new DeviceLoginError("The device login changed. Retry.", {
        conflict: true,
      });
    }
    return metadataFromDoc(updated as DeviceLoginDoc);
  }
  return metadataFromDoc(doc);
}

/** Metadata lookup for the approval page (code as entered by the admin). */
export async function getDeviceLoginByUserCode(
  userCode: string,
): Promise<DeviceLoginMetadata | null> {
  if (!userCodeFormatValid(userCode)) {
    return null;
  }
  const collection = await deviceCollection();
  const doc = await collection.findOne({ userCode });
  if (!doc || expired(doc)) {
    return null;
  }
  return metadataFromDoc(doc);
}

export { DeviceLoginError as CliDeviceLoginError };
export type { SecretBoxError };
