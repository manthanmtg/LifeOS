import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import type { EncryptedCredential } from "./contracts";
import { NotificationError } from "./errors";
import type { SystemConfig } from "@/lib/types";
import {
  openSecret,
  sealSecret,
  type SecretBoxEnvelope,
} from "@/lib/secret-box";

const KEY_ENV = "NOTIFICATION_ENCRYPTION_KEY";
type EncryptionKeySource = "environment" | "database";

/**
 * Notification credential crypto, re-implemented over the shared secret
 * box (`src/lib/secret-box.ts`) so the key chain and the AES envelope
 * logic have exactly one implementation.
 */

function decodeEncryptionKey(raw: string, keyName: string): Buffer {
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32 || key.toString("base64") !== raw) {
    throw new NotificationError(
      "notification_encryption_key_invalid",
      `${keyName} must be a base64-encoded 32-byte key`,
    );
  }

  return key;
}

function readEncryptionKey(
  systemConfig?: Pick<SystemConfig, "notificationEncryptionKey"> | null,
): { key: Buffer; source: EncryptionKeySource } {
  const envKey = process.env[KEY_ENV];
  if (envKey) {
    try {
      return {
        key: decodeEncryptionKey(envKey, KEY_ENV),
        source: "environment",
      };
    } catch (error) {
      if (!systemConfig?.notificationEncryptionKey) throw error;
    }
  }

  if (systemConfig?.notificationEncryptionKey) {
    return {
      key: decodeEncryptionKey(
        systemConfig.notificationEncryptionKey,
        "notificationEncryptionKey",
      ),
      source: "database",
    };
  }

  throw new NotificationError(
    "notification_encryption_key_missing",
    `${KEY_ENV} is required to use notification channels`,
  );
}

export function generateNotificationEncryptionKey(): string {
  return randomBytes(32).toString("base64");
}

export function getNotificationEncryptionStatus(
  systemConfig?: Pick<SystemConfig, "notificationEncryptionKey"> | null,
): {
  ready: boolean;
  source: EncryptionKeySource | null;
} {
  try {
    readEncryptionKey(systemConfig);
    // The shared box resolves the same chain; source attribution is kept
    // for existing callers.
    const source: EncryptionKeySource = process.env[KEY_ENV]
      ? "environment"
      : systemConfig?.notificationEncryptionKey
        ? "database"
        : "environment";
    return { ready: true, source };
  } catch {
    return { ready: false, source: null };
  }
}

export function isNotificationEncryptionReady(
  systemConfig?: Pick<SystemConfig, "notificationEncryptionKey"> | null,
): boolean {
  return getNotificationEncryptionStatus(systemConfig).ready;
}

export function encryptCredential(
  plaintext: string,
  systemConfig?: Pick<SystemConfig, "notificationEncryptionKey"> | null,
): EncryptedCredential {
  try {
    return sealSecret(
      plaintext,
      systemConfig?.notificationEncryptionKey ?? null,
    ) as unknown as EncryptedCredential;
  } catch (error) {
    if (error instanceof NotificationError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("must be a base64-encoded 32-byte key")) {
      throw new NotificationError(
        "notification_encryption_key_invalid",
        message,
      );
    }
    if (message.includes("No encryption key is configured")) {
      throw new NotificationError(
        "notification_encryption_key_missing",
        message,
      );
    }
    throw error;
  }
}

export function decryptCredential(
  envelope: EncryptedCredential,
  systemConfig?: Pick<SystemConfig, "notificationEncryptionKey"> | null,
): string {
  try {
    return openSecret(
      envelope as unknown as SecretBoxEnvelope,
      systemConfig?.notificationEncryptionKey ?? null,
    );
  } catch (error) {
    if (error instanceof NotificationError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("Unsupported secret box envelope")) {
      throw new NotificationError(
        "notification_credential_envelope_unsupported",
        "Unsupported notification credential envelope",
      );
    }
    throw new NotificationError(
      "notification_credential_decrypt_failed",
      "Failed to decrypt notification credential",
    );
  }
}
