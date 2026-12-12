/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  generateSecretBoxKey,
  openSecret,
  sealSecret,
  SecretBoxError,
  secretBoxReady,
  type SecretBoxEnvelope,
} from "../secret-box";

describe("secret-box", () => {
  const originalLifeosKey = process.env.LIFEOS_SECRET_KEY;
  const originalNotificationKey = process.env.NOTIFICATION_ENCRYPTION_KEY;

  beforeEach(() => {
    delete process.env.LIFEOS_SECRET_KEY;
    delete process.env.NOTIFICATION_ENCRYPTION_KEY;
  });

  afterEach(() => {
    if (originalLifeosKey === undefined) {
      delete process.env.LIFEOS_SECRET_KEY;
    } else {
      process.env.LIFEOS_SECRET_KEY = originalLifeosKey;
    }

    if (originalNotificationKey === undefined) {
      delete process.env.NOTIFICATION_ENCRYPTION_KEY;
    } else {
      process.env.NOTIFICATION_ENCRYPTION_KEY = originalNotificationKey;
    }
  });

  it("generates distinct valid 32-byte base64 keys", () => {
    const first = generateSecretBoxKey();
    const second = generateSecretBoxKey();

    expect(first).not.toBe(second);
    const decoded = Buffer.from(first, "base64");
    expect(decoded.length).toBe(32);
    expect(decoded.toString("base64")).toBe(first);
  });

  it("reports readiness across env and config fallback keys", () => {
    const validKey = generateSecretBoxKey();

    expect(secretBoxReady()).toBe(false);
    expect(secretBoxReady(validKey)).toBe(true);

    process.env.NOTIFICATION_ENCRYPTION_KEY = validKey;
    expect(secretBoxReady()).toBe(true);

    delete process.env.NOTIFICATION_ENCRYPTION_KEY;
    process.env.LIFEOS_SECRET_KEY = "not-a-valid-key";
    expect(secretBoxReady()).toBe(false);
    expect(secretBoxReady(validKey)).toBe(true);

    process.env.LIFEOS_SECRET_KEY = validKey;
    expect(secretBoxReady()).toBe(true);
  });

  it("seals and opens plaintext including empty and unicode strings", () => {
    process.env.LIFEOS_SECRET_KEY = generateSecretBoxKey();

    for (const plaintext of ["", "top-secret-token", "héllo 🔐 世界"]) {
      const envelope = sealSecret(plaintext);
      expect(envelope.version).toBe(1);
      expect(envelope.algorithm).toBe("aes-256-gcm");
      expect(openSecret(envelope)).toBe(plaintext);
    }
  });

  it("uses a fresh random IV on every seal", () => {
    const key = generateSecretBoxKey();
    const first = sealSecret("same-secret", key);
    const second = sealSecret("same-secret", key);

    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(openSecret(first, key)).toBe("same-secret");
    expect(openSecret(second, key)).toBe("same-secret");
  });

  it("follows key precedence: LIFEOS_SECRET_KEY > NOTIFICATION_ENCRYPTION_KEY > configKey", () => {
    const lifeosKey = generateSecretBoxKey();
    const notificationKey = generateSecretBoxKey();
    const configKey = generateSecretBoxKey();

    process.env.LIFEOS_SECRET_KEY = lifeosKey;
    process.env.NOTIFICATION_ENCRYPTION_KEY = notificationKey;

    const sealedWithLifeos = sealSecret("hello", configKey);
    delete process.env.LIFEOS_SECRET_KEY;
    delete process.env.NOTIFICATION_ENCRYPTION_KEY;

    expect(openSecret(sealedWithLifeos, lifeosKey)).toBe("hello");
    expect(() => openSecret(sealedWithLifeos, notificationKey)).toThrowError(
      SecretBoxError,
    );

    process.env.NOTIFICATION_ENCRYPTION_KEY = notificationKey;
    const sealedWithNotification = sealSecret("world", configKey);
    delete process.env.NOTIFICATION_ENCRYPTION_KEY;

    expect(openSecret(sealedWithNotification, notificationKey)).toBe("world");
    expect(() => openSecret(sealedWithNotification, configKey)).toThrowError(
      SecretBoxError,
    );
  });

  it("falls through an invalid env key when a valid fallback key is available", () => {
    const fallbackKey = generateSecretBoxKey();
    process.env.LIFEOS_SECRET_KEY = "invalid";

    const envelope = sealSecret("fallback-secret", fallbackKey);
    expect(openSecret(envelope, fallbackKey)).toBe("fallback-secret");
  });

  it("throws secret_box_key_missing when no key is configured", () => {
    expect(() => sealSecret("secret")).toThrowError(
      expect.objectContaining({
        name: "SecretBoxError",
        code: "secret_box_key_missing",
      }),
    );
  });

  it("throws secret_box_key_invalid for wrong-length or non-canonical keys", () => {
    const shortKey = Buffer.alloc(16).toString("base64");
    expect(() => sealSecret("secret", shortKey)).toThrowError(
      expect.objectContaining({
        code: "secret_box_key_invalid",
        message: expect.stringContaining("notificationEncryptionKey"),
      }),
    );

    // Non-canonical base64 (trailing '=' stripped) for 32 bytes won't round-trip identically
    const canonical = generateSecretBoxKey();
    const unpadded = canonical.replace(/=+$/, "");
    process.env.LIFEOS_SECRET_KEY = `${unpadded}!`;
    expect(() => sealSecret("secret")).toThrowError(
      expect.objectContaining({
        code: "secret_box_key_invalid",
        message: expect.stringContaining("LIFEOS_SECRET_KEY"),
      }),
    );
  });

  it("throws secret_box_envelope_unsupported for unknown version or algorithm", () => {
    const key = generateSecretBoxKey();
    const envelope = sealSecret("secret", key);

    expect(() =>
      openSecret(
        { ...envelope, version: 2 } as unknown as SecretBoxEnvelope,
        key,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "secret_box_envelope_unsupported",
      }),
    );

    expect(() =>
      openSecret(
        {
          ...envelope,
          algorithm: "aes-128-gcm",
        } as unknown as SecretBoxEnvelope,
        key,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "secret_box_envelope_unsupported",
      }),
    );
  });

  it("throws secret_box_decrypt_failed on tampered ciphertext, auth tag, iv, or wrong key", () => {
    const key = generateSecretBoxKey();
    const wrongKey = generateSecretBoxKey();
    const envelope = sealSecret("sensitive-payload", key);

    const flipFirstByte = (b64: string) => {
      const buf = Buffer.from(b64, "base64");
      buf[0] = buf[0] ^ 0xff;
      return buf.toString("base64");
    };

    for (const badEnvelope of [
      { ...envelope, ciphertext: flipFirstByte(envelope.ciphertext) },
      { ...envelope, auth_tag: flipFirstByte(envelope.auth_tag) },
      { ...envelope, iv: flipFirstByte(envelope.iv) },
    ]) {
      expect(() => openSecret(badEnvelope, key)).toThrowError(
        expect.objectContaining({
          code: "secret_box_decrypt_failed",
        }),
      );
    }

    expect(() => openSecret(envelope, wrongKey)).toThrowError(
      expect.objectContaining({
        code: "secret_box_decrypt_failed",
      }),
    );
  });
});
