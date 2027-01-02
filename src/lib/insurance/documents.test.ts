import { describe, expect, it } from "vitest";
import {
  InsuranceFileSchema,
  categoryNames,
  documentReads,
  documentWrites,
  documentsOf,
  isDocumentWrite,
  libraryFields,
  libraryIssue,
  maxBytes,
  permanentCategories,
  uploadPartBytes,
  uploadPartChars,
  type PolicyDocument,
} from "./documents";

const docId = "11111111-1111-4111-8111-111111111111";
const otherDocId = "22222222-2222-4222-8222-222222222222";
const fileKey = "33333333-3333-4333-8333-333333333333";

function makeLinkDoc(overrides: Partial<PolicyDocument> = {}): PolicyDocument {
  return {
    id: docId,
    name: "Policy schedule",
    category: permanentCategories[0],
    kind: "link",
    url: "https://example.com/policy.pdf",
    ...overrides,
  } as PolicyDocument;
}

describe("insurance documents", () => {
  it("keeps upload part sizing aligned on a 3-byte base64 boundary", () => {
    expect(uploadPartBytes % 3).toBe(0);
    expect(uploadPartChars).toBe((uploadPartBytes / 3) * 4);
  });

  it("merges permanent and custom categories without mutating defaults", () => {
    expect(categoryNames({})).toEqual([...permanentCategories]);
    expect(categoryNames({ documentCategories: ["Claims", "Tax"] })).toEqual([
      ...permanentCategories,
      "Claims",
      "Tax",
    ]);
  });

  it("prepends a legacy link entry only when a legacy document URL is present", () => {
    const existing = makeLinkDoc();
    expect(documentsOf({})).toEqual([]);
    expect(documentsOf({ documents: [existing] })).toEqual([existing]);
    expect(
      documentsOf({
        document: "https://example.com/legacy.pdf",
        documents: [existing],
      }),
    ).toEqual([
      {
        id: "legacy",
        name: "Policy document",
        category: permanentCategories[0],
        kind: "link",
        url: "https://example.com/legacy.pdf",
      },
      existing,
    ]);
  });

  it("accepts a valid library and rejects duplicate category names case-insensitively", () => {
    expect(
      libraryIssue({
        documentCategories: ["Claims"],
        documents: [makeLinkDoc({ category: "Claims" })],
      }),
    ).toBeUndefined();

    expect(
      libraryIssue({
        documentCategories: ["policy documents"],
      }),
    ).toBe("Choose a unique category name.");

    expect(
      libraryIssue({
        documentCategories: ["Claims", "claims"],
      }),
    ).toBe("Choose a unique category name.");
  });

  it("enforces the 500-document cap including the synthetic legacy document", () => {
    const docs = Array.from({ length: 500 }, (_, i) =>
      makeLinkDoc({
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      }),
    );
    expect(libraryIssue({ documents: docs })).toBeUndefined();
    expect(
      libraryIssue({
        document: "https://example.com/legacy.pdf",
        documents: docs,
      }),
    ).toBe("A policy can have up to 500 documents.");
  });

  it("rejects documents referencing unknown categories or duplicate IDs", () => {
    expect(
      libraryIssue({
        documents: [makeLinkDoc({ category: "Unknown" })],
      }),
    ).toBe("Choose a category on this policy.");

    expect(
      libraryIssue({
        documents: [makeLinkDoc(), makeLinkDoc({ name: "Duplicate" })],
      }),
    ).toBe("Duplicate document ID.");

    expect(
      libraryIssue({
        document: "https://example.com/legacy.pdf",
        documents: [makeLinkDoc({ id: "legacy" })],
      }),
    ).toBe("Duplicate document ID.");
  });

  it("identifies only own document write action names", () => {
    for (const action of Object.keys(documentWrites)) {
      expect(isDocumentWrite(action)).toBe(true);
    }
    for (const invalid of [
      "toString",
      "constructor",
      "__proto__",
      "download-document",
      "",
      null,
      undefined,
      42,
    ]) {
      expect(isDocumentWrite(invalid)).toBe(false);
    }
  });

  it("validates add-link URLs and rejects non-https protocols and control characters", () => {
    expect(
      documentWrites["add-link"].safeParse({
        name: "  Schedule  ",
        url: "https://example.com/schedule.pdf",
      }).success,
    ).toBe(true);

    expect(
      documentWrites["add-link"].safeParse({
        name: "Schedule",
        url: "http://example.com/schedule.pdf",
      }).success,
    ).toBe(false);

    expect(
      documentWrites["add-link"].safeParse({
        name: "Bad\nName",
        url: "https://example.com/schedule.pdf",
      }).success,
    ).toBe(false);

    expect(
      documentWrites["add-link"].safeParse({
        name: "Schedule",
        url: "https://example.com/schedule.pdf",
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("validates upload-document filenames and chunk boundaries", () => {
    const valid = {
      filename: "policy.pdf",
      data: "AAAA",
      chunk: {
        offset: 0,
        total: uploadPartBytes + 1,
      },
    };
    expect(documentWrites["upload-document"].safeParse(valid).success).toBe(
      true,
    );

    expect(
      documentWrites["upload-document"].safeParse({
        ...valid,
        chunk: { offset: uploadPartBytes, total: maxBytes, uploadId: fileKey },
      }).success,
    ).toBe(true);

    for (const badFilename of ["", ".", "..", "dir/file.pdf", "a\\b.pdf"]) {
      expect(
        documentWrites["upload-document"].safeParse({
          filename: badFilename,
          data: "AAAA",
        }).success,
      ).toBe(false);
    }

    for (const badChunk of [
      { offset: 1, total: uploadPartBytes + 1 },
      { offset: 0, total: uploadPartBytes },
      { offset: 0, total: maxBytes + 1 },
      { offset: 0, total: uploadPartBytes + 1, uploadId: "not-a-uuid" },
    ]) {
      expect(
        documentWrites["upload-document"].safeParse({
          ...valid,
          chunk: badChunk,
        }).success,
      ).toBe(false);
    }

    expect(
      documentWrites["upload-document"].safeParse({
        ...valid,
        content_type: "  application/pdf  ",
      }),
    ).toMatchObject({
      success: true,
      data: { content_type: "application/pdf" },
    });

    for (const badContentType of [
      "",
      "   ",
      "not-a-mime-type",
      "image/png; invalid",
      `application/${"a".repeat(140)}`,
    ]) {
      expect(
        documentWrites["upload-document"].safeParse({
          ...valid,
          content_type: badContentType,
        }).success,
      ).toBe(false);
    }
  });

  it("validates document read actions and accepts legacy or UUID document IDs", () => {
    expect(documentReads["document-categories"].safeParse({}).success).toBe(
      true,
    );
    expect(
      documentReads["document-categories"].safeParse({ extra: 1 }).success,
    ).toBe(false);
    expect(
      documentReads.documents.safeParse({ category: "Claims", search: "  ok " })
        .success,
    ).toBe(true);
    expect(
      documentReads["download-document"].safeParse({ documentId: "legacy" })
        .success,
    ).toBe(true);
    expect(
      documentReads["view-document"].safeParse({ documentId: otherDocId })
        .success,
    ).toBe(true);
    expect(
      documentReads["view-document"].safeParse({ documentId: "bad-id" })
        .success,
    ).toBe(false);
  });

  it("validates InsuranceFileSchema keys, encoded length limits, and strictness", () => {
    const maxEncodedLength = Math.ceil(maxBytes / 3) * 4;
    expect(
      InsuranceFileSchema.safeParse({ key: fileKey, data: "AAAA" }).success,
    ).toBe(true);
    expect(
      InsuranceFileSchema.safeParse({
        key: fileKey,
        data: "A".repeat(maxEncodedLength),
      }).success,
    ).toBe(true);
    expect(
      InsuranceFileSchema.safeParse({ key: fileKey, data: "AA" }).success,
    ).toBe(false);
    expect(
      InsuranceFileSchema.safeParse({
        key: fileKey,
        data: "A".repeat(maxEncodedLength + 1),
      }).success,
    ).toBe(false);
    expect(
      InsuranceFileSchema.safeParse({
        key: fileKey,
        data: "AAAA",
        extra: "nope",
      }).success,
    ).toBe(false);
  });

  it("applies empty array defaults in libraryFields and rejects unsupported content types", () => {
    expect(libraryFields.documentCategories.parse(undefined)).toEqual([]);
    expect(libraryFields.documents.parse(undefined)).toEqual([]);
    expect(
      libraryFields.documents.safeParse([
        {
          id: docId,
          name: "Script",
          category: permanentCategories[0],
          kind: "file",
          filename: "run.sh",
          size: 10,
          contentType: "text/x-shellscript",
        },
      ]).success,
    ).toBe(false);
  });
});
