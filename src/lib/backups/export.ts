import "server-only";
import type { Db } from "mongodb";
import { stripSharing } from "@/lib/crop-history-sharing/state";

export const MAX_ARCHIVE_JSON = 128 * 1024 * 1024;

// Match credential fields, never search the contents of user records or blobs.
const secret =
  /^(?:.*(?:apiKey|encryptionKey|password|secret|accessToken|refreshToken|botToken|webhookUrl)|credentials?|token|tokenHash|noteShare|notificationWorker)$/i;
function redact(key: string, value: unknown) {
  return secret.test(key.replace(/[_-]/g, "")) ? undefined : value;
}

export async function serializeBackup(db: Db, pretty = false) {
  const [system, content, metrics] = await Promise.all([
    db.collection("system").find({}).toArray(),
    db
      .collection("content")
      .find({}, { projection: { noteShare: 0 } })
      .toArray(),
    db.collection("metrics").find({}).toArray(),
  ]);
  const exported_at = new Date().toISOString();
  const json = JSON.stringify(
    {
      version: "1.0",
      exported_at,
      data: { system: system.map(stripSharing), content, metrics },
    },
    redact,
    pretty ? 2 : undefined,
  );
  return {
    json,
    exported_at,
    records: system.length + content.length + metrics.length,
  };
}
