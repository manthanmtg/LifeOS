import "server-only";
import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import type { z } from "zod";
import { CliErrors } from "@/lib/cli/errors";
import { subdocumentVersion } from "@/lib/cli/version";
import { uploadPartBytes, type documentWrites } from "./documents";

type PendingUpload = {
  _id: string;
  binding: string;
  nextOffset: number;
  expiresAt: Date;
  parts: string[];
};

// Temporary transfers are separate from content, exports and policy versions.
// Each atomic write must match the previous acknowledgement. Only one request
// can consume the last part and proceed to the normal policy compare-and-swap.
export async function acceptUploadPart(
  db: Db,
  policyId: string,
  version: string,
  input: z.infer<(typeof documentWrites)["upload-document"]>,
) {
  const { chunk, data, ...metadata } = input;
  if (!chunk) throw CliErrors.invalidInput("Missing upload information.");
  const { offset, total, uploadId } = chunk;
  const length = Math.min(uploadPartBytes, total - offset);
  if (
    length <= 0 ||
    data.length !== Math.ceil(length / 3) * 4 ||
    !!offset !== !!uploadId
  )
    throw CliErrors.invalidInput("Invalid document part size or offset.");
  const bytes = Buffer.from(data, "base64");
  if (bytes.length !== length || bytes.toString("base64") !== data)
    throw CliErrors.invalidInput("Invalid document part encoding.");
  const collection = db.collection<PendingUpload>("insurance_uploads");
  const binding = subdocumentVersion({ policyId, version, total, metadata });
  const nextOffset = offset + length;
  const now = new Date();
  if (!uploadId) {
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const id = randomUUID();
    await collection.insertOne({
      _id: id,
      binding,
      nextOffset,
      expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
      parts: [data],
    });
    return { uploadId: id, nextOffset };
  }
  const filter = {
    _id: uploadId,
    binding,
    nextOffset: offset,
    expiresAt: { $gt: now },
  };
  const expired = () =>
    CliErrors.conflict(
      "Upload expired or parts arrived out of order. Start the upload again.",
    );
  if (nextOffset < total) {
    const result = await collection.updateOne(filter, {
      $set: { nextOffset, ["parts." + offset / uploadPartBytes]: data },
    });
    if (!result.matchedCount) throw expired();
    return { uploadId, nextOffset };
  }
  const pending = await collection.findOneAndDelete(filter);
  if (!pending || pending.parts.length !== offset / uploadPartBytes)
    throw expired();
  return { data: pending.parts.join("") + data };
}
