import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { validateInsuranceBackup } from "./backup";

const file = (key: string, data = "YWI=") => ({
  module_type: "insurance_file",
  payload: { key, data },
});
const policy = (documents: unknown[]) => ({
  module_type: "insurance_policy",
  payload: { documents },
});
const document = (id: string, size = 2) => ({ kind: "file", id, size });

describe("validateInsuranceBackup", () => {
  it("accepts an empty backup and ignores unrelated rows", () => {
    expect(validateInsuranceBackup([])).toBe(true);
    expect(validateInsuranceBackup([{ module_type: "other" }])).toBe(true);
  });

  it("accepts matching files regardless of row order", () => {
    expect(validateInsuranceBackup([policy([document("a")]), file("a")])).toBe(
      true,
    );
  });

  it("accepts policies without file documents", () => {
    expect(
      validateInsuranceBackup([
        policy([{ kind: "link" }]),
        { module_type: "insurance_policy", payload: {} },
      ]),
    ).toBe(true);
  });

  it("rejects duplicate file keys", () => {
    expect(
      validateInsuranceBackup([file("a"), file("a"), policy([document("a")])]),
    ).toBe(false);
  });

  it("rejects invalid file data", () => {
    expect(
      validateInsuranceBackup([file("a", "!!!!"), policy([document("a")])]),
    ).toBe(false);
  });

  it("rejects missing files and mismatched sizes", () => {
    expect(validateInsuranceBackup([policy([document("a")])])).toBe(false);
    expect(
      validateInsuranceBackup([file("a"), policy([document("a", 3)])]),
    ).toBe(false);
  });

  it("rejects orphan files and duplicate references", () => {
    expect(validateInsuranceBackup([file("a")])).toBe(false);
    expect(
      validateInsuranceBackup([
        file("a"),
        policy([document("a"), document("a")]),
      ]),
    ).toBe(false);
  });
});
