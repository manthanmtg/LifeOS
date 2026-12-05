import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM secret box for values that must rest encrypted in Mongo
 * (device-login tokens, notification credentials).
 *
 * Key chain: LIFEOS_SECRET_KEY env, then NOTIFICATION_ENCRYPTION_KEY env,
 * then the system-config notification key. All three hold the same kind
 * of base64-encoded 32-byte key; the chain only widens availability.
 */

export interface SecretBoxEnvelope {
  version: 1;
  algorithm: "aes-256-gcm";
  iv: string;
  auth_tag: string;
  ciphertext: string;
}

export class SecretBoxError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "SecretBoxError";
    this.code = code;
  }
}

const KEY_SOURCES: { env: string; label: string }[] = [
  { env: "LIFEOS_SECRET_KEY", label: "LIFEOS_SECRET_KEY" },
  { env: "NOTIFICATION_ENCRYPTION_KEY", label: "NOTIFICATION_ENCRYPTION_KEY" },
];

function decodeKey(raw: string, keyName: string): Buffer {
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32 || key.toString("base64") !== raw) {
    throw new SecretBoxError(
      "secret_box_key_invalid",
      `${keyName} must be a base64-encoded 32-byte key`,
    );
  }
  return key;
}

function readKey(configKey?: string | null): Buffer {
  for (const source of KEY_SOURCES) {
    const value = process.env[source.env];
    if (value) {
      try {
        return decodeKey(value, source.label);
      } catch (error) {
        if (!configKey) throw error;
      }
    }
  }
  if (configKey) {
    return decodeKey(configKey, "notificationEncryptionKey");
  }
  throw new SecretBoxError(
    "secret_box_key_missing",
    "No encryption key is configured (LIFEOS_SECRET_KEY or NOTIFICATION_ENCRYPTION_KEY).",
  );
}

export function generateSecretBoxKey(): string {
  return randomBytes(32).toString("base64");
}

export function secretBoxReady(configKey?: string | null): boolean {
  try {
    readKey(configKey);
    return true;
  } catch {
    return false;
  }
}

export function sealSecret(
  plaintext: string,
  configKey?: string | null,
): SecretBoxEnvelope {
  const key = readKey(configKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return {
    version: 1,
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    auth_tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function openSecret(
  envelope: SecretBoxEnvelope,
  configKey?: string | null,
): string {
  if (envelope.version !== 1 || envelope.algorithm !== "aes-256-gcm") {
    throw new SecretBoxError(
      "secret_box_envelope_unsupported",
      "Unsupported secret box envelope",
    );
  }
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      readKey(configKey),
      Buffer.from(envelope.iv, "base64"),
    );
    decipher.setAuthTag(Buffer.from(envelope.auth_tag, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new SecretBoxError(
      "secret_box_decrypt_failed",
      "Failed to decrypt the secret",
    );
  }
}
