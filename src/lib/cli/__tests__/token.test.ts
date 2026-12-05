/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  digestToken,
  issueCliToken,
  getCliTokenMetadata,
  revokeCliToken,
  verifyCliBearer,
  CliTokenError,
  CLI_TOKEN_PREFIX,
  CLI_TOKEN_SECRET_LENGTH,
} from "../token";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

import { getDb } from "@/lib/mongodb";

describe("cli token lifecycle", () => {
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

  it("issues the first token and stores only the digest", async () => {
    const issued = await issueCliToken({
      mode: "write",
      lifetimeDays: 90,
      expectedGeneration: null,
    });

    expect(issued.token.startsWith(CLI_TOKEN_PREFIX)).toBe(true);
    expect(issued.token.slice(CLI_TOKEN_PREFIX.length)).toHaveLength(
      CLI_TOKEN_SECRET_LENGTH,
    );
    expect(issued.metadata.state).toBe("active");
    expect(issued.metadata.mode).toBe("write");

    const stored = credentials.docs[0];
    expect(stored._id).toBe("admin");
    expect(stored.digest).toBe(digestToken(issued.token));
    expect(JSON.stringify(stored)).not.toContain(issued.token);
  });

  it("rejects a first issuance when an active credential already exists", async () => {
    await issueCliToken({ mode: "read", lifetimeDays: 30, expectedGeneration: null });
    const before = credentials.docs[0].generationId;

    await expect(
      issueCliToken({ mode: "write", lifetimeDays: 30, expectedGeneration: null }),
    ).rejects.toMatchObject({ conflict: true });
    expect(credentials.docs).toHaveLength(1);
    expect(credentials.docs[0].generationId).toBe(before);
  });

  it("rotates only with the observed generation and invalidates the old token", async () => {
    const first = await issueCliToken({
      mode: "read",
      lifetimeDays: 30,
      expectedGeneration: null,
    });

    await expect(
      issueCliToken({
        mode: "write",
        lifetimeDays: 30,
        expectedGeneration: "stale-generation",
      }),
    ).rejects.toMatchObject({ conflict: true });

    const second = await issueCliToken({
      mode: "write",
      lifetimeDays: 90,
      expectedGeneration: first.metadata.generationId,
    });
    expect(second.token).not.toBe(first.token);
    expect(second.metadata.generationId).not.toBe(first.metadata.generationId);

    expect(await verifyCliBearer(first.token)).toBeNull();
    expect(await verifyCliBearer(second.token)).toMatchObject({ mode: "write" });
  });

  it("treats malformed, unknown, revoked and expired tokens identically", async () => {
    expect(await verifyCliBearer(null)).toBeNull();
    expect(await verifyCliBearer("not-a-token")).toBeNull();
    expect(await verifyCliBearer(`${CLI_TOKEN_PREFIX}short`)).toBeNull();
    expect(await verifyCliBearer("eyJhbGciOiJIUzI1NiJ9.payload.sig")).toBeNull();

    const issued = await issueCliToken({
      mode: "read",
      lifetimeDays: 30,
      expectedGeneration: null,
    });
    expect(await verifyCliBearer(`${issued.token}x`)).toBeNull();
    expect(await verifyCliBearer(issued.token)).toMatchObject({ mode: "read" });

    // Expired: same null response.
    vi.setSystemTime(new Date("2026-06-15T00:00:00.000Z"));
    expect(await verifyCliBearer(issued.token)).toBeNull();
    const metadata = await getCliTokenMetadata();
    expect(metadata.state).toBe("expired");
  });

  it("never lets an old digest come back and rejects stale rotations", async () => {
    const first = await issueCliToken({
      mode: "write",
      lifetimeDays: 90,
      expectedGeneration: null,
    });
    const second = await issueCliToken({
      mode: "write",
      lifetimeDays: 90,
      expectedGeneration: first.metadata.generationId,
    });

    // The previous generation can no longer rotate anything.
    await expect(
      issueCliToken({
        mode: "write",
        lifetimeDays: 30,
        expectedGeneration: first.metadata.generationId,
      }),
    ).rejects.toMatchObject({ conflict: true });

    // The old digest is gone permanently: only the current token verifies.
    expect(await verifyCliBearer(first.token)).toBeNull();
    expect(await verifyCliBearer(second.token)).toMatchObject({ mode: "write" });

    // A revoked tombstone stays revoked until replaced by a new digest.
    await revokeCliToken(second.metadata.generationId as string);
    expect(credentials.docs[0].digest).toBeNull();
  });

  it("revokes by generation, keeps a tombstone and allows repeated revokes", async () => {
    const issued = await issueCliToken({
      mode: "write",
      lifetimeDays: 30,
      expectedGeneration: null,
    });

    const revoked = await revokeCliToken(issued.metadata.generationId as string);
    expect(revoked.state).toBe("revoked");
    expect(credentials.docs[0].digest).toBeNull();
    expect(await verifyCliBearer(issued.token)).toBeNull();

    // Repeated revoke of the same generation succeeds.
    const again = await revokeCliToken(issued.metadata.generationId as string);
    expect(again.state).toBe("revoked");
  });

  it("returns conflict when revoking a stale generation against an active credential", async () => {
    await issueCliToken({ mode: "read", lifetimeDays: 30, expectedGeneration: null });
    await expect(revokeCliToken("other-generation")).rejects.toMatchObject({
      conflict: true,
    });
  });

  it("throttles lastUsedAt to at most one update per five minutes", async () => {
    const issued = await issueCliToken({
      mode: "read",
      lifetimeDays: 30,
      expectedGeneration: null,
    });

    expect(await verifyCliBearer(issued.token)).not.toBeNull();
    const firstUsedAt = credentials.docs[0].lastUsedAt;
    expect(firstUsedAt).toBeTruthy();

    // Within five minutes: no further update.
    vi.advanceTimersByTime(60 * 1000);
    await verifyCliBearer(issued.token);
    expect(credentials.docs[0].lastUsedAt).toBe(firstUsedAt);

    // After five minutes: the generation-conditional update applies.
    vi.advanceTimersByTime(6 * 60 * 1000);
    await verifyCliBearer(issued.token);
    expect(credentials.docs[0].lastUsedAt).not.toBe(firstUsedAt);
  });

  it("reports absent metadata before first issuance", async () => {
    const metadata = await getCliTokenMetadata();
    expect(metadata).toMatchObject({ state: "absent", generationId: null });
  });

  it("rejects unsupported mode and lifetime values", async () => {
    await expect(
      issueCliToken({
        mode: "admin" as any,
        lifetimeDays: 30,
        expectedGeneration: null,
      }),
    ).rejects.toBeInstanceOf(CliTokenError);
    await expect(
      issueCliToken({
        mode: "read",
        lifetimeDays: 365 as any,
        expectedGeneration: null,
      }),
    ).rejects.toBeInstanceOf(CliTokenError);
  });
});
