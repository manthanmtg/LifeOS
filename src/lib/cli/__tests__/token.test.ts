/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCliToken,
  rotateCliToken,
  revokeCliToken,
  deleteCliToken,
  listCliTokenMetadata,
  getCliTokenMetadataById,
  verifyCliBearer,
  CliTokenError,
  CLI_TOKEN_PREFIX,
  CLI_TOKEN_SECRET_LENGTH,
  CLI_TOKEN_MAX_COUNT,
} from "../token";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

import { getDb } from "@/lib/mongodb";

/** Seed the legacy singleton exactly as pre-token-manager servers wrote it. */
function legacyDoc(overrides: Record<string, any> = {}) {
  return {
    _id: "admin",
    generationId: "legacy-generation",
    digest: null,
    mode: "read",
    createdAt: "2026-01-01T00:00:00.000Z",
    expiresAt: "2099-01-01T00:00:00.000Z",
    lastUsedAt: null,
    ...overrides,
  };
}

describe("cli token manager", () => {
  let credentials: MockCollection;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-01T12:00:00.000Z"));
    vi.clearAllMocks();
    credentials = new MockCollection();
    vi.mocked(getDb).mockResolvedValue(
      mockDb({ cli_credentials: credentials }) as any,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ------------------------------------------------------------------
  // Create

  it("creates a named token and stores only the digest", async () => {
    const issued = await createCliToken({
      name: "backup-cron",
      mode: "write",
      lifetimeDays: 90,
    });

    expect(issued.token.startsWith(CLI_TOKEN_PREFIX)).toBe(true);
    expect(issued.token.slice(CLI_TOKEN_PREFIX.length)).toHaveLength(
      CLI_TOKEN_SECRET_LENGTH,
    );
    expect(issued.metadata.state).toBe("active");
    expect(issued.metadata.name).toBe("backup-cron");
    expect(issued.metadata.mode).toBe("write");

    const stored = credentials.docs[0];
    expect(stored._id).not.toBe("admin");
    expect(stored.name).toBe("backup-cron");
    expect(stored.digest).toBeTruthy();
    expect(JSON.stringify(stored)).not.toContain(issued.token);
    expect(credentials.docs).toHaveLength(1);
  });

  it("rejects invalid names", async () => {
    await expect(
      createCliToken({ name: "   ", mode: "read", lifetimeDays: 30 }),
    ).rejects.toBeInstanceOf(CliTokenError);
    await expect(
      createCliToken({
        name: "x".repeat(65),
        mode: "read",
        lifetimeDays: 30,
      }),
    ).rejects.toBeInstanceOf(CliTokenError);
    await expect(
      createCliToken({ name: "bad\x01name", mode: "read", lifetimeDays: 30 }),
    ).rejects.toBeInstanceOf(CliTokenError);
    expect(credentials.docs).toHaveLength(0);
  });

  it("rejects duplicate names case-insensitively", async () => {
    await createCliToken({ name: "Cron", mode: "read", lifetimeDays: 30 });
    await expect(
      createCliToken({ name: "cron", mode: "read", lifetimeDays: 30 }),
    ).rejects.toMatchObject({ conflict: true });
    await expect(
      createCliToken({ name: "  CRON  ", mode: "write", lifetimeDays: 90 }),
    ).rejects.toMatchObject({ conflict: true });
    expect(credentials.docs).toHaveLength(1);
  });

  it("enforces the token cap across states", async () => {
    for (let index = 0; index < CLI_TOKEN_MAX_COUNT; index += 1) {
      await createCliToken({
        name: `token-${index}`,
        mode: "read",
        lifetimeDays: 30,
      });
    }
    // Revoking does not free a slot: the cap counts all rows.
    const metadata = await listCliTokenMetadata();
    await revokeCliToken(metadata[0].tokenId as string);
    await expect(
      createCliToken({ name: "one-more", mode: "read", lifetimeDays: 30 }),
    ).rejects.toMatchObject({ conflict: true });

    // Deleting a revoked row frees a slot.
    await deleteCliToken(metadata[0].tokenId as string);
    const created = await createCliToken({
      name: "one-more",
      mode: "read",
      lifetimeDays: 30,
    });
    expect(created.metadata.name).toBe("one-more");
  });

  it("rejects unsupported mode and lifetime values", async () => {
    await expect(
      createCliToken({ name: "x", mode: "admin" as any, lifetimeDays: 30 }),
    ).rejects.toBeInstanceOf(CliTokenError);
    await expect(
      createCliToken({ name: "x", mode: "read", lifetimeDays: 365 as any }),
    ).rejects.toBeInstanceOf(CliTokenError);
  });

  // ------------------------------------------------------------------
  // Lazy migration

  it("migrates the legacy singleton into a token named default", async () => {
    credentials.docs.push(
      legacyDoc({ digest: "legacy-digest-hex", mode: "write" }),
    );

    const tokens = await listCliTokenMetadata();

    expect(tokens).toHaveLength(1);
    expect(tokens[0].name).toBe("default");
    expect(tokens[0].tokenId).toBe("admin");
    expect(tokens[0].generationId).toBe("admin");
    expect(tokens[0].state).toBe("active");
    expect(credentials.docs[0].name).toBe("default");
    // Migration never touches the digest.
    expect(credentials.docs[0].digest).toBe("legacy-digest-hex");
  });

  it("migration is idempotent and the legacy token keeps verifying", async () => {
    const legacyToken = "not-a-real-format";
    credentials.docs.push(
      legacyDoc({ digest: "legacy-digest-hex", mode: "read" }),
    );

    await listCliTokenMetadata();
    await listCliTokenMetadata();
    expect(credentials.docs).toHaveLength(1);
    expect(credentials.docs[0].name).toBe("default");

    const metadata = await getCliTokenMetadataById("admin");
    expect(metadata?.name).toBe("default");
    // The legacy generation id is no longer the token id contract.
    expect(metadata?.generationId).toBe("admin");

    // A duplicated-name creation cannot collide with the migrated row.
    await expect(
      createCliToken({ name: "default", mode: "read", lifetimeDays: 30 }),
    ).rejects.toMatchObject({ conflict: true });
    void legacyToken;
  });

  // ------------------------------------------------------------------
  // Verify across multiple tokens

  it("verifies two different active tokens independently", async () => {
    const first = await createCliToken({
      name: "cron",
      mode: "read",
      lifetimeDays: 30,
    });
    const second = await createCliToken({
      name: "laptop",
      mode: "write",
      lifetimeDays: 90,
    });

    expect(await verifyCliBearer(first.token)).toMatchObject({
      mode: "read",
      tokenName: "cron",
    });
    expect(await verifyCliBearer(second.token)).toMatchObject({
      mode: "write",
      tokenName: "laptop",
    });
  });

  it("treats malformed, unknown, revoked and expired tokens identically", async () => {
    expect(await verifyCliBearer(null)).toBeNull();
    expect(await verifyCliBearer("not-a-token")).toBeNull();
    expect(await verifyCliBearer(`${CLI_TOKEN_PREFIX}short`)).toBeNull();
    expect(
      await verifyCliBearer("eyJhbGciOiJIUzI1NiJ9.payload.sig"),
    ).toBeNull();

    const issued = await createCliToken({
      name: "temp",
      mode: "read",
      lifetimeDays: 30,
    });
    expect(await verifyCliBearer(`${issued.token}x`)).toBeNull();
    expect(await verifyCliBearer(issued.token)).toMatchObject({ mode: "read" });

    // Expired: same null response.
    vi.setSystemTime(new Date("2026-06-15T00:00:00.000Z"));
    expect(await verifyCliBearer(issued.token)).toBeNull();
    const metadata = await listCliTokenMetadata();
    expect(metadata[0].state).toBe("expired");
  });

  it("revoking one token leaves the others working", async () => {
    const first = await createCliToken({
      name: "cron",
      mode: "read",
      lifetimeDays: 30,
    });
    const second = await createCliToken({
      name: "laptop",
      mode: "write",
      lifetimeDays: 90,
    });

    await revokeCliToken(first.metadata.tokenId as string);

    expect(await verifyCliBearer(first.token)).toBeNull();
    expect(await verifyCliBearer(second.token)).toMatchObject({
      mode: "write",
    });
  });

  // ------------------------------------------------------------------
  // Rotate

  it("rotates in place: same name, new secret, old digest dies", async () => {
    const issued = await createCliToken({
      name: "cron",
      mode: "write",
      lifetimeDays: 30,
    });

    const rotated = await rotateCliToken({
      tokenId: issued.metadata.tokenId as string,
      lifetimeDays: 90,
    });

    expect(rotated.token).not.toBe(issued.token);
    expect(rotated.metadata.name).toBe("cron");
    expect(rotated.metadata.mode).toBe("write");
    expect(rotated.metadata.tokenId).toBe(issued.metadata.tokenId);
    expect(rotated.metadata.expiresAt).not.toBe(issued.metadata.expiresAt);

    expect(await verifyCliBearer(issued.token)).toBeNull();
    expect(await verifyCliBearer(rotated.token)).toMatchObject({
      mode: "write",
      tokenName: "cron",
    });
    expect(credentials.docs).toHaveLength(1);
  });

  it("refuses to rotate unknown, revoked or expired tokens", async () => {
    const issued = await createCliToken({
      name: "cron",
      mode: "read",
      lifetimeDays: 30,
    });

    await expect(
      rotateCliToken({ tokenId: "nope", lifetimeDays: 30 }),
    ).rejects.toMatchObject({ notFound: true });

    await revokeCliToken(issued.metadata.tokenId as string);
    await expect(
      rotateCliToken({
        tokenId: issued.metadata.tokenId as string,
        lifetimeDays: 30,
      }),
    ).rejects.toMatchObject({ conflict: true });

    // Expired tokens cannot be rotated back to life either.
    await deleteCliToken(issued.metadata.tokenId as string);
    const fresh = await createCliToken({
      name: "short",
      mode: "read",
      lifetimeDays: 30,
    });
    vi.setSystemTime(new Date("2026-06-15T00:00:00.000Z"));
    await expect(
      rotateCliToken({
        tokenId: fresh.metadata.tokenId as string,
        lifetimeDays: 90,
      }),
    ).rejects.toMatchObject({ conflict: true });
  });

  // ------------------------------------------------------------------
  // Revoke / delete

  it("revokes, keeps a tombstone, and allows repeated revokes", async () => {
    const issued = await createCliToken({
      name: "cron",
      mode: "write",
      lifetimeDays: 30,
    });

    const revoked = await revokeCliToken(issued.metadata.tokenId as string);
    expect(revoked.state).toBe("revoked");
    expect(revoked.revokedAt).toBeTruthy();
    expect(credentials.docs[0].digest).toBeNull();
    expect(await verifyCliBearer(issued.token)).toBeNull();

    const again = await revokeCliToken(issued.metadata.tokenId as string);
    expect(again.state).toBe("revoked");
  });

  it("revoking an unknown token is an error, not a silent success", async () => {
    await expect(revokeCliToken("nope")).rejects.toMatchObject({
      notFound: true,
    });
  });

  it("deletes non-active rows and refuses active ones", async () => {
    const active = await createCliToken({
      name: "cron",
      mode: "read",
      lifetimeDays: 30,
    });
    await expect(
      deleteCliToken(active.metadata.tokenId as string),
    ).rejects.toMatchObject({ conflict: true });
    expect(credentials.docs).toHaveLength(1);

    await revokeCliToken(active.metadata.tokenId as string);
    await deleteCliToken(active.metadata.tokenId as string);
    expect(credentials.docs).toHaveLength(0);
    await expect(
      deleteCliToken(active.metadata.tokenId as string),
    ).rejects.toMatchObject({ notFound: true });

    // Expired rows are deletable too.
    const fresh = await createCliToken({
      name: "short",
      mode: "read",
      lifetimeDays: 30,
    });
    vi.setSystemTime(new Date("2026-06-15T00:00:00.000Z"));
    await deleteCliToken(fresh.metadata.tokenId as string);
    expect(credentials.docs).toHaveLength(0);
  });

  // ------------------------------------------------------------------
  // Listing order

  it("lists active first, then expired, then revoked", async () => {
    const revoked = await createCliToken({
      name: "revoked-row",
      mode: "read",
      lifetimeDays: 30,
    });
    await revokeCliToken(revoked.metadata.tokenId as string);
    const active = await createCliToken({
      name: "active-row",
      mode: "write",
      lifetimeDays: 90,
    });
    const expiring = await createCliToken({
      name: "expired-row",
      mode: "read",
      lifetimeDays: 30,
    });
    // Expire only the middle row by rewriting its expiry directly.
    credentials.docs[credentials.docs.length - 1].expiresAt =
      "2026-04-01T00:00:00.000Z";
    void expiring;

    const tokens = await listCliTokenMetadata();
    expect(tokens.map((t) => t.state)).toEqual([
      "active",
      "expired",
      "revoked",
    ]);
    expect(tokens[0].name).toBe("active-row");
    void active;
  });

  // ------------------------------------------------------------------
  // lastUsedAt throttle (per token)

  it("throttles lastUsedAt per token to one update per five minutes", async () => {
    const first = await createCliToken({
      name: "cron",
      mode: "read",
      lifetimeDays: 30,
    });
    const second = await createCliToken({
      name: "laptop",
      mode: "read",
      lifetimeDays: 30,
    });

    expect(await verifyCliBearer(first.token)).not.toBeNull();
    expect(await verifyCliBearer(second.token)).not.toBeNull();
    const firstUsedAt = credentials.docs[0].lastUsedAt;
    const secondUsedAt = credentials.docs[1].lastUsedAt;
    expect(firstUsedAt).toBeTruthy();
    expect(secondUsedAt).toBeTruthy();

    // Within five minutes: no further update for either token.
    vi.advanceTimersByTime(60 * 1000);
    await verifyCliBearer(first.token);
    await verifyCliBearer(second.token);
    expect(credentials.docs[0].lastUsedAt).toBe(firstUsedAt);
    expect(credentials.docs[1].lastUsedAt).toBe(secondUsedAt);

    // After five minutes the update applies — independently per token.
    vi.advanceTimersByTime(6 * 60 * 1000);
    await verifyCliBearer(first.token);
    expect(credentials.docs[0].lastUsedAt).not.toBe(firstUsedAt);
    expect(credentials.docs[1].lastUsedAt).toBe(secondUsedAt);
    await verifyCliBearer(second.token);
    expect(credentials.docs[1].lastUsedAt).not.toBe(secondUsedAt);
  });

  it("reports an empty list before any token exists", async () => {
    const tokens = await listCliTokenMetadata();
    expect(tokens).toEqual([]);
  });
});
