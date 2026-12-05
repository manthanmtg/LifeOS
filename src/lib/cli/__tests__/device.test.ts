/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  startDeviceLogin,
  pollDeviceLogin,
  approveDeviceLogin,
  denyDeviceLogin,
  generateUserCode,
  getDeviceLoginByUserCode,
  DeviceLoginError,
} from "../device";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

import { getDb } from "@/lib/mongodb";

const DEVICE_CODE = "A".repeat(43);
const DEVICE_CODE_2 = "B".repeat(43);

function seedValidTokenMocks() {
  // createCliToken (token manager) needs the cli_credentials collection.
  return new MockCollection();
}

describe("cli device login lifecycle", () => {
  let deviceLogins: MockCollection;
  let credentials: MockCollection;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-01T12:00:00.000Z"));
    vi.clearAllMocks();
    vi.stubEnv(
      "LIFEOS_SECRET_KEY",
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", // 32 zero bytes, base64
    );
    deviceLogins = new MockCollection();
    credentials = seedValidTokenMocks();
    vi.mocked(getDb).mockResolvedValue(
      mockDb({
        cli_device_logins: deviceLogins,
        cli_credentials: credentials,
      }) as any,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("starts a pending login and stores only the deviceCode digest", async () => {
    const started = await startDeviceLogin({ deviceCode: DEVICE_CODE });

    expect(started.metadata.state).toBe("pending");
    expect(started.metadata.userCode).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
    const stored = deviceLogins.docs[0];
    expect(stored.deviceDigest).toBeTruthy();
    expect(JSON.stringify(stored)).not.toContain(DEVICE_CODE);
  });

  it("polls pending until approved, then delivers exactly once", async () => {
    const started = await startDeviceLogin({ deviceCode: DEVICE_CODE });

    expect(await pollDeviceLogin({ deviceCode: DEVICE_CODE })).toEqual({
      status: "pending",
    });

    await approveDeviceLogin({
      userCode: started.metadata.userCode,
      name: "cloud-box",
      mode: "read",
      lifetimeDays: 90,
    });

    expect(
      await getDeviceLoginByUserCode(started.metadata.userCode),
    ).toMatchObject({
      state: "approved",
    });

    const delivered = await pollDeviceLogin({ deviceCode: DEVICE_CODE });
    expect(delivered.status).toBe("approved");
    if (delivered.status === "approved") {
      // The token is a real PAT and the doc records the minted metadata.
      expect(delivered.token.startsWith("lifeos_pat_")).toBe(true);
      expect(delivered.metadata.state).toBe("approved");
    }

    // Exactly once: a second poll no longer carries the token.
    const again = await pollDeviceLogin({ deviceCode: DEVICE_CODE });
    expect(again.status).toBe("pending");
    const stored = deviceLogins.docs[0];
    expect(stored.state).toBe("consumed");
    expect(stored.tokenEnvelope).toBeNull();
  });

  it("the minted token actually verifies against the token manager", async () => {
    const started = await startDeviceLogin({ deviceCode: DEVICE_CODE });
    await approveDeviceLogin({
      userCode: started.metadata.userCode,
      name: "cloud-box",
      mode: "write",
      lifetimeDays: 90,
    });
    const delivered = await pollDeviceLogin({ deviceCode: DEVICE_CODE });
    if (delivered.status !== "approved") {
      throw new Error("expected approval");
    }
    const { verifyCliBearer } = await import("../token");
    expect(await verifyCliBearer(delivered.token)).toMatchObject({
      mode: "write",
      tokenName: "cloud-box",
    });
  });

  it("denial propagates to the poll without creating a token", async () => {
    const started = await startDeviceLogin({ deviceCode: DEVICE_CODE });
    await denyDeviceLogin(started.metadata.userCode);

    expect(await pollDeviceLogin({ deviceCode: DEVICE_CODE })).toEqual({
      status: "denied",
    });
    expect(credentials.docs).toHaveLength(0);
    // Denial is a stable state, not an error.
    const metadata = await getDeviceLoginByUserCode(started.metadata.userCode);
    expect(metadata?.state).toBe("denied");
  });

  it("approval mints a named token via the token manager (cap applies)", async () => {
    const started = await startDeviceLogin({ deviceCode: DEVICE_CODE });
    // Fill the cap first.
    for (let index = 0; index < 10; index += 1) {
      const { createCliToken } = await import("../token");
      await createCliToken({
        name: `slot-${index}`,
        mode: "read",
        lifetimeDays: 30,
      });
    }
    await expect(
      approveDeviceLogin({
        userCode: started.metadata.userCode,
        name: "cloud-box",
        mode: "read",
        lifetimeDays: 90,
      }),
    ).rejects.toMatchObject({ conflict: true });
    // Still pending: the CLI can be approved once a slot frees up.
    expect((await pollDeviceLogin({ deviceCode: DEVICE_CODE })).status).toBe(
      "pending",
    );
  });

  it("rejects malformed device codes and unknown user codes", async () => {
    await expect(
      pollDeviceLogin({ deviceCode: "short" }),
    ).rejects.toBeInstanceOf(DeviceLoginError);
    await expect(
      approveDeviceLogin({
        userCode: "ZZZ-999",
        name: "x",
        mode: "read",
        lifetimeDays: 30,
      }),
    ).rejects.toMatchObject({ notFound: true });
  });

  it("expired logins vanish from the admin view and poll as pending", async () => {
    const started = await startDeviceLogin({ deviceCode: DEVICE_CODE });
    vi.setSystemTime(new Date("2026-04-01T12:20:00.000Z")); // past the TTL
    expect(
      await getDeviceLoginByUserCode(started.metadata.userCode),
    ).toBeNull();
    // An expired device poll is indistinguishable from pending (no leak).
    expect(await pollDeviceLogin({ deviceCode: DEVICE_CODE })).toEqual({
      status: "pending",
    });
  });

  it("a deviceCode digest never matches a different code", async () => {
    await startDeviceLogin({ deviceCode: DEVICE_CODE });
    expect(await pollDeviceLogin({ deviceCode: DEVICE_CODE_2 })).toEqual({
      status: "pending",
    });
  });

  it("generates unambiguous human codes", () => {
    for (let index = 0; index < 50; index += 1) {
      expect(generateUserCode()).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
    }
  });
});
