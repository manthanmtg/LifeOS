import { describe, expect, it } from "vitest";
import {
  contentIdValid,
  decodeCursor,
  encodeCursor,
  filterFingerprint,
  parseLimit,
  recordVersion,
  stableStringify,
  stripUndefinedDeep,
  versionFormatValid,
} from "../version";

describe("CLI version and pagination utilities", () => {
  it("canonicalizes nested object keys while preserving array order", () => {
    expect(stableStringify({ z: [{ b: 2, a: 1 }], a: null })).toBe(
      '{"a":null,"z":[{"a":1,"b":2}]}',
    );
    expect(stableStringify({ a: undefined, b: [undefined, 1] })).toBe(
      '{"b":[null,1]}',
    );
  });

  it("strips nested undefined object properties without mutating the input", () => {
    const input = {
      nested: { missing: undefined, value: null },
      items: [{ x: undefined, y: 1 }],
    };
    expect(stripUndefinedDeep(input)).toEqual({
      nested: { value: null },
      items: [{ y: 1 }],
    });
    expect(input.nested).toHaveProperty("missing");
  });

  it("produces stable record versions that change with record state", () => {
    const record = {
      payload: { b: 2, a: 1 },
      is_public: false,
      created_at: "a",
      updated_at: "b",
    };
    const version = recordVersion(record);
    expect(versionFormatValid(version)).toBe(true);
    expect(recordVersion({ ...record, payload: { a: 1, b: 2 } })).toBe(version);
    expect(recordVersion({ ...record, is_public: true })).not.toBe(version);
    expect(recordVersion({ ...record, payload: { a: 2, b: 2 } })).not.toBe(
      version,
    );
  });

  it("validates version tokens and content IDs strictly", () => {
    expect(versionFormatValid(`v1-${"a".repeat(32)}`)).toBe(true);
    expect(versionFormatValid(`v1-${"A".repeat(32)}`)).toBe(false);
    expect(versionFormatValid(null)).toBe(false);
    expect(contentIdValid("ABCDEF0123456789abcdef01")).toBe(true);
    expect(contentIdValid("g".repeat(24))).toBe(false);
    expect(contentIdValid("a".repeat(23))).toBe(false);
  });

  it("round-trips cursors and canonicalizes filter fingerprints", () => {
    const fingerprint = filterFingerprint({ status: "open", tag: "work" });
    expect(filterFingerprint({ tag: "work", status: "open" })).toBe(
      fingerprint,
    );
    expect(filterFingerprint({ status: "closed", tag: "work" })).not.toBe(
      fingerprint,
    );
    const payload = {
      v: 1 as const,
      r: "todo",
      k: "a".repeat(24),
      f: fingerprint,
    };
    expect(decodeCursor(encodeCursor(payload), "todo", fingerprint)).toEqual(
      payload,
    );
  });

  it("rejects malformed cursors and invalid keys", () => {
    expect(() => decodeCursor("not-json", "todo", "f")).toThrow(
      "Malformed pagination cursor",
    );
    const cursor = encodeCursor({ v: 1, r: "todo", k: "invalid", f: "f" });
    expect(() => decodeCursor(cursor, "todo", "f")).toThrow(
      "Malformed pagination cursor",
    );
  });

  it("rejects cursors reused with a different resource or filters", () => {
    const cursor = encodeCursor({ v: 1, r: "todo", k: "a".repeat(24), f: "f" });
    expect(() => decodeCursor(cursor, "expenses", "f")).toThrow(
      "different resource",
    );
    expect(() => decodeCursor(cursor, "todo", "other")).toThrow(
      "different filters",
    );
  });

  it("uses defaults and enforces pagination limit boundaries", () => {
    expect(parseLimit(undefined)).toBe(50);
    expect(parseLimit("", 10)).toBe(10);
    expect(parseLimit("1")).toBe(1);
    expect(parseLimit("100")).toBe(100);
    for (const invalid of ["0", "101", "1.5", "abc"]) {
      expect(() => parseLimit(invalid)).toThrow("limit must be an integer");
    }
  });
});
