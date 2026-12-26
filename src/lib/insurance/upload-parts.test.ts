import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { CliApiError } from "@/lib/cli/errors";
import { uploadPartBytes } from "./documents";
import { acceptUploadPart } from "./upload-parts";

type StoredUpload = {
  _id: string;
  binding: string;
  nextOffset: number;
  expiresAt: Date;
  parts: string[];
};

function createMockDb() {
  const store = new Map<string, StoredUpload>();
  const createIndex = vi.fn().mockResolvedValue("expiresAt_1");
  const insertOne = vi.fn(async (doc: StoredUpload) => {
    store.set(doc._id, { ...doc, parts: [...doc.parts] });
    return { insertedId: doc._id };
  });
  const matches = (
    doc: StoredUpload | undefined,
    filter: {
      _id: string;
      binding: string;
      nextOffset: number;
      expiresAt: { $gt: Date };
    },
  ) =>
    Boolean(
      doc &&
      doc.binding === filter.binding &&
      doc.nextOffset === filter.nextOffset &&
      doc.expiresAt.getTime() > filter.expiresAt.$gt.getTime(),
    );
  const updateOne = vi.fn(
    async (
      filter: {
        _id: string;
        binding: string;
        nextOffset: number;
        expiresAt: { $gt: Date };
      },
      update: { $set: Record<string, unknown> },
    ) => {
      const doc = store.get(filter._id);
      if (!matches(doc, filter) || !doc) return { matchedCount: 0 };
      const parts = [...doc.parts];
      for (const [key, value] of Object.entries(update.$set)) {
        if (key.startsWith("parts.")) {
          parts[Number(key.slice("parts.".length))] = value as string;
        }
      }
      store.set(filter._id, {
        ...doc,
        nextOffset: update.$set.nextOffset as number,
        parts,
      });
      return { matchedCount: 1 };
    },
  );
  const findOneAndDelete = vi.fn(
    async (filter: {
      _id: string;
      binding: string;
      nextOffset: number;
      expiresAt: { $gt: Date };
    }) => {
      const doc = store.get(filter._id);
      if (!matches(doc, filter) || !doc) return null;
      store.delete(filter._id);
      return doc;
    },
  );
  const collection = {
    createIndex,
    insertOne,
    updateOne,
    findOneAndDelete,
  };
  const db = {
    collection: vi.fn((name: string) => {
      expect(name).toBe("insurance_uploads");
      return collection;
    }),
  } as unknown as Db;

  return { db, store, createIndex, insertOne, updateOne, findOneAndDelete };
}

function makePart(fill: number, length = uploadPartBytes) {
  return Buffer.alloc(length, fill).toString("base64");
}

function expectCliError(error: unknown, code: string, message: string) {
  expect(error).toBeInstanceOf(CliApiError);
  expect((error as CliApiError).failure.code).toBe(code);
  expect((error as CliApiError).failure.message).toBe(message);
}

describe("acceptUploadPart", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const policyId = "policy-123";
  const version = "v1";
  const baseInput = {
    filename: "policy.pdf",
    name: "Health Policy",
    category: "Policy documents",
    content_type: "application/pdf",
  };

  it("rejects missing chunk metadata", async () => {
    const { db } = createMockDb();
    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: makePart(1, 12),
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(err, "INVALID_INPUT", "Missing upload information.");
      return true;
    });
  });

  it("rejects offsets at or beyond the total byte length", async () => {
    const { db } = createMockDb();
    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: makePart(1, 12),
        chunk: {
          offset: uploadPartBytes,
          total: uploadPartBytes,
          uploadId: "00000000-0000-4000-8000-000000000001",
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "INVALID_INPUT",
        "Invalid document part size or offset.",
      );
      return true;
    });
  });

  it("rejects mismatched encoded character length", async () => {
    const { db } = createMockDb();
    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: "AAAA",
        chunk: {
          offset: 0,
          total: uploadPartBytes + 10,
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "INVALID_INPUT",
        "Invalid document part size or offset.",
      );
      return true;
    });
  });

  it("rejects offset 0 with uploadId and positive offset without uploadId", async () => {
    const { db } = createMockDb();
    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: makePart(1),
        chunk: {
          offset: 0,
          total: uploadPartBytes + 10,
          uploadId: "00000000-0000-4000-8000-000000000001",
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "INVALID_INPUT",
        "Invalid document part size or offset.",
      );
      return true;
    });

    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: makePart(2, 10),
        chunk: {
          offset: uploadPartBytes,
          total: uploadPartBytes + 10,
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "INVALID_INPUT",
        "Invalid document part size or offset.",
      );
      return true;
    });
  });

  it("rejects non-canonical base64 padding bits", async () => {
    const { db } = createMockDb();
    // 1 byte encodes canonically as "AQ=="; "AR==" decodes to the same byte but is non-canonical.
    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: "AR==",
        chunk: {
          offset: uploadPartBytes,
          total: uploadPartBytes + 1,
          uploadId: "00000000-0000-4000-8000-000000000001",
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(err, "INVALID_INPUT", "Invalid document part encoding.");
      return true;
    });
  });

  it("rejects non-base64 characters matching the expected length", async () => {
    const { db } = createMockDb();
    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: "****",
        chunk: {
          offset: uploadPartBytes,
          total: uploadPartBytes + 3,
          uploadId: "00000000-0000-4000-8000-000000000001",
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(err, "INVALID_INPUT", "Invalid document part encoding.");
      return true;
    });
  });

  it("stores the first part with a 15-minute TTL index and returns uploadId and nextOffset", async () => {
    vi.useFakeTimers();
    const start = new Date("2026-12-26T00:00:00.000Z");
    vi.setSystemTime(start);
    const { db, store, createIndex } = createMockDb();
    const part1 = makePart(0x41);

    const res = await acceptUploadPart(db, policyId, version, {
      ...baseInput,
      data: part1,
      chunk: { offset: 0, total: uploadPartBytes + 5 },
    });

    expect(createIndex).toHaveBeenCalledWith(
      { expiresAt: 1 },
      { expireAfterSeconds: 0 },
    );
    expect(res.uploadId).toBeTruthy();
    expect(res.nextOffset).toBe(uploadPartBytes);
    const saved = store.get(res.uploadId!);
    expect(saved?.parts).toEqual([part1]);
    expect(saved?.expiresAt.getTime()).toBe(start.getTime() + 15 * 60 * 1000);
  });

  it("reassembles a 3-part upload and deletes the temporary record", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T00:00:00.000Z"));
    const { db, store } = createMockDb();
    const tailLen = 17;
    const total = uploadPartBytes * 2 + tailLen;
    const part1 = makePart(0x01);
    const part2 = makePart(0x02);
    const part3 = makePart(0x03, tailLen);

    const first = await acceptUploadPart(db, policyId, version, {
      ...baseInput,
      data: part1,
      chunk: { offset: 0, total },
    });
    const second = await acceptUploadPart(db, policyId, version, {
      ...baseInput,
      data: part2,
      chunk: { offset: uploadPartBytes, total, uploadId: first.uploadId },
    });
    expect(second).toEqual({
      uploadId: first.uploadId,
      nextOffset: uploadPartBytes * 2,
    });

    const final = await acceptUploadPart(db, policyId, version, {
      ...baseInput,
      data: part3,
      chunk: { offset: uploadPartBytes * 2, total, uploadId: first.uploadId },
    });
    expect(final).toEqual({ data: part1 + part2 + part3 });
    expect(store.size).toBe(0);
  });

  it("rejects out-of-order middle and final parts without mutating state", async () => {
    const { db, store } = createMockDb();
    const total = uploadPartBytes * 3 + 10;
    const first = await acceptUploadPart(db, policyId, version, {
      ...baseInput,
      data: makePart(1),
      chunk: { offset: 0, total },
    });

    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: makePart(3),
        chunk: { offset: uploadPartBytes * 2, total, uploadId: first.uploadId },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "CONFLICT",
        "Upload expired or parts arrived out of order. Start the upload again.",
      );
      return true;
    });
    expect(store.get(first.uploadId!)?.nextOffset).toBe(uploadPartBytes);

    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: makePart(4, 10),
        chunk: { offset: uploadPartBytes * 3, total, uploadId: first.uploadId },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "CONFLICT",
        "Upload expired or parts arrived out of order. Start the upload again.",
      );
      return true;
    });
    expect(store.get(first.uploadId!)?.nextOffset).toBe(uploadPartBytes);
  });

  it("rejects subsequent parts when binding inputs change", async () => {
    const { db, store } = createMockDb();
    const total = uploadPartBytes + 10;
    const first = await acceptUploadPart(db, policyId, version, {
      ...baseInput,
      data: makePart(1),
      chunk: { offset: 0, total },
    });

    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        filename: "different.pdf",
        data: makePart(2, 10),
        chunk: { offset: uploadPartBytes, total, uploadId: first.uploadId },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "CONFLICT",
        "Upload expired or parts arrived out of order. Start the upload again.",
      );
      return true;
    });
    expect(store.has(first.uploadId!)).toBe(true);
  });

  it("rejects subsequent parts after the 15-minute expiry window", async () => {
    vi.useFakeTimers();
    const start = new Date("2026-12-26T00:00:00.000Z");
    vi.setSystemTime(start);
    const { db } = createMockDb();
    const total = uploadPartBytes + 10;
    const first = await acceptUploadPart(db, policyId, version, {
      ...baseInput,
      data: makePart(1),
      chunk: { offset: 0, total },
    });

    vi.setSystemTime(new Date(start.getTime() + 15 * 60 * 1000));
    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: makePart(2, 10),
        chunk: { offset: uploadPartBytes, total, uploadId: first.uploadId },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "CONFLICT",
        "Upload expired or parts arrived out of order. Start the upload again.",
      );
      return true;
    });
  });

  it("rejects a final part when stored part count does not match the offset", async () => {
    const { db, store } = createMockDb();
    const total = uploadPartBytes * 2 + 10;
    const first = await acceptUploadPart(db, policyId, version, {
      ...baseInput,
      data: makePart(1),
      chunk: { offset: 0, total },
    });
    // Simulate a corrupted pending document whose parts array is shorter than nextOffset implies.
    const saved = store.get(first.uploadId!)!;
    store.set(first.uploadId!, { ...saved, nextOffset: uploadPartBytes * 2 });

    await expect(
      acceptUploadPart(db, policyId, version, {
        ...baseInput,
        data: makePart(3, 10),
        chunk: { offset: uploadPartBytes * 2, total, uploadId: first.uploadId },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expectCliError(
        err,
        "CONFLICT",
        "Upload expired or parts arrived out of order. Start the upload again.",
      );
      return true;
    });
  });
});
