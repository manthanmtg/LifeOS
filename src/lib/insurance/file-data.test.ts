import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { decodeInsuranceFile } from "./file-data";
import { maxBytes } from "./documents";

describe("decodeInsuranceFile", () => {
  it("decodes canonical base64 into the original bytes", () => {
    const bytes = Buffer.from([0, 1, 254, 255]);
    expect(decodeInsuranceFile(bytes.toString("base64"))).toEqual(bytes);
  });

  it("rejects non-string and empty input", () => {
    for (const input of [null, undefined, 0, {}, ""]) {
      expect(decodeInsuranceFile(input)).toBeNull();
    }
  });

  it("rejects malformed or noncanonical base64", () => {
    for (const input of ["!!!!", "YQ", "YQ==\n", "YQ===", "YR=="]) {
      expect(decodeInsuranceFile(input)).toBeNull();
    }
  });

  it("accepts a file at the decoded size limit", () => {
    const bytes = Buffer.alloc(maxBytes, 42);
    expect(decodeInsuranceFile(bytes.toString("base64"))?.equals(bytes)).toBe(
      true,
    );
  });

  it("rejects an oversized file even when its encoded length matches the limit", () => {
    const allowed = Buffer.alloc(maxBytes).toString("base64");
    const oversized = Buffer.alloc(maxBytes + 1).toString("base64");
    expect(oversized).toHaveLength(allowed.length);
    expect(decodeInsuranceFile(oversized)).toBeNull();
  });

  it("rejects input longer than the maximum encoded length", () => {
    expect(
      decodeInsuranceFile("A".repeat(Math.ceil(maxBytes / 3) * 4 + 4)),
    ).toBeNull();
  });
});
