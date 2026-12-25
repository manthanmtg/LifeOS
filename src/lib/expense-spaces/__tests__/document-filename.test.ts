import { describe, expect, it } from "vitest";
import {
  splitDocumentFilename,
  validateDocumentFilename,
} from "../document-filename";

describe("splitDocumentFilename", () => {
  it("keeps the final extension separate while preserving earlier dots", () => {
    expect(splitDocumentFilename("renovation.quote.pdf")).toEqual({
      basename: "renovation.quote",
      extension: ".pdf",
    });
  });

  it("does not treat dotfiles or trailing dots as extensions", () => {
    expect(splitDocumentFilename(".env")).toEqual({
      basename: ".env",
      extension: "",
    });
    expect(splitDocumentFilename("notes.")).toEqual({
      basename: "notes.",
      extension: "",
    });
  });
});

describe("validateDocumentFilename", () => {
  it("accepts a normal filename with surrounding whitespace", () => {
    expect(validateDocumentFilename("  receipt.pdf  ")).toBeNull();
  });

  it("rejects an empty filename", () => {
    expect(validateDocumentFilename("")).toBe("Filename is required");
  });

  it("rejects whitespace-only filenames", () => {
    expect(validateDocumentFilename("  \t  ")).toBe("Filename is required");
  });

  it("accepts 255 characters after trimming", () => {
    expect(validateDocumentFilename(` ${"a".repeat(255)} `)).toBeNull();
  });

  it("rejects names longer than 255 characters after trimming", () => {
    expect(validateDocumentFilename("a".repeat(256))).toBe(
      "Filename must be at most 255 characters",
    );
  });

  it.each([".", ".."])("rejects reserved relative filename %j", (filename) => {
    expect(validateDocumentFilename(filename)).toBe(
      "Filename cannot be '.' or '..'",
    );
  });

  it.each([
    "folder/file",
    "folder\\file",
    "file\u0000name",
    "file\u001fname",
    "file\u007fname",
  ])("rejects path separators and control characters in %j", (filename) => {
    expect(validateDocumentFilename(filename)).toBe(
      "Filename cannot contain path separators or control characters",
    );
  });
});
