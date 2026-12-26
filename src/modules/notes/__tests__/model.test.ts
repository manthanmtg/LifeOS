import { describe, expect, it } from "vitest";

import { NoteSchema } from "../model";

const validFileId = "550e8400-e29b-41d4-a716-446655440000";

function parseWithFilename(name: string) {
  return NoteSchema.safeParse({
    name: "Project notes",
    files: [{ id: validFileId, name, size: 128 }],
  });
}

describe("NoteSchema", () => {
  it("accepts safe attachment filenames and trims surrounding whitespace", () => {
    expect(parseWithFilename("meeting-notes-2026.pdf").success).toBe(true);
    const trimmed = parseWithFilename("  receipt 2026.png  ");
    expect(trimmed.success).toBe(true);
    expect(trimmed.data?.files[0].name).toBe("receipt 2026.png");
  });

  it("rejects empty, overly long, path-traversal, and control-character attachment filenames", () => {
    for (const unsafe of [
      "",
      "   ",
      ".",
      "..",
      " . ",
      " .. ",
      "../secret.pdf",
      "folder/file.pdf",
      "folder\\file.pdf",
      "file\u0000.pdf",
      "file\n.pdf",
      "file\u007F.pdf",
      "a".repeat(256),
    ]) {
      expect(parseWithFilename(unsafe).success).toBe(false);
    }
  });
});
