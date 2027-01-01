import { describe, expect, it } from "vitest";
import {
  insuranceActions,
  insuranceInputs,
  listInput,
} from "../insurance-actions";

describe("insurance CLI action contracts", () => {
  it("accepts an empty list filter and valid filters", () => {
    expect(listInput.safeParse({}).success).toBe(true);
    expect(
      listInput.safeParse({
        status: "Active",
        notify: "true",
        asOf: "2026-01-01",
      }).success,
    ).toBe(true);
  });

  it("rejects invalid and unknown list filters", () => {
    expect(listInput.safeParse({ status: "Unknown" }).success).toBe(false);
    expect(listInput.safeParse({ notify: true }).success).toBe(false);
    expect(listInput.safeParse({ unexpected: 1 }).success).toBe(false);
  });

  it("enforces pagination bounds and nonempty cursors", () => {
    for (const limit of [0, 101, 1.5]) {
      expect(insuranceInputs.schedule.safeParse({ limit }).success).toBe(false);
    }
    expect(
      insuranceInputs.schedule.safeParse({ limit: 1, cursor: "next" }).success,
    ).toBe(true);
    expect(insuranceInputs.schedule.safeParse({ limit: 100 }).success).toBe(
      true,
    );
    expect(insuranceInputs.schedule.safeParse({ cursor: "" }).success).toBe(
      false,
    );
  });

  it("validates date and kind filters", () => {
    expect(
      insuranceInputs.schedule.safeParse({
        from: "2026-01-01",
        to: "2026-12-31",
        kind: "Premium",
      }).success,
    ).toBe(true);
    expect(
      insuranceInputs.schedule.safeParse({ from: "not-a-date" }).success,
    ).toBe(false);
    expect(insuranceInputs.schedule.safeParse({ kind: "Other" }).success).toBe(
      false,
    );
  });

  it("requires a nonnegative integer index for indexed writes", () => {
    for (const index of [-1, 0.5, "0"]) {
      expect(
        insuranceInputs["delete-payment"].safeParse({ index }).success,
      ).toBe(false);
    }
    expect(
      insuranceInputs["delete-payment"].safeParse({ index: 0 }).success,
    ).toBe(true);
    expect(insuranceInputs["delete-payment"].safeParse({}).success).toBe(false);
  });

  it("defaults reminder destination event and rejects unknown events", () => {
    expect(insuranceInputs.destinations.parse({})).toEqual({
      event: "premium",
    });
    expect(
      insuranceInputs.destinations.safeParse({ event: "unknown" }).success,
    ).toBe(false);
  });

  it("requires version and confirmation for destructive writes", () => {
    const action = insuranceActions.find(
      (entry) => entry.name === "delete-payment",
    );
    expect(action).toMatchObject({
      mode: "write",
      requiresId: true,
      requiresVersion: true,
      requiresConfirmation: true,
    });
  });

  it("marks document reads as requiring a policy id without a version", () => {
    const action = insuranceActions.find((entry) => entry.name === "documents");
    expect(action).toMatchObject({
      mode: "read",
      requiresId: true,
      outputKind: "list",
    });
    expect(action?.requiresVersion).toBeUndefined();
  });
});
