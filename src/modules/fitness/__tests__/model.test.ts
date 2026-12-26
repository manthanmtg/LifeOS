import { describe, expect, it } from "vitest";
import { FitnessBcaSchema, FitnessWorkoutSchema } from "../model";
import { fitnessWeek, sortWeightHistory } from "../history";
import { sameFitnessDevice } from "../records";

describe("Fitness records", () => {
  it("preserves the values reported by the device", () => {
    const result = FitnessBcaSchema.parse({
      date: "2024-07-25",
      weight_kg: 76.2,
      ecw_ratio: 0.39,
      ecw_ratio_recheck: 0.381,
      weight_control_kg: -4.5,
      muscle_control_kg: 0,
      asmi: 0.28,
      asmi_unit: "kg/BW",
      segments: { right_arm: { lean_kg: 3.2, fat_kg: 1.4 } },
      impedance: [{ frequency_khz: 250, right_arm: 299 }],
      custom_metrics: [{ label: "Phase Angle", value: 5.3, unit: "°" }],
    });
    expect(result).toMatchObject({
      ecw_ratio: 0.39,
      ecw_ratio_recheck: 0.381,
      weight_control_kg: -4.5,
      muscle_control_kg: 0,
      asmi_unit: "kg/BW",
      segments: { right_arm: { lean_kg: 3.2, fat_kg: 1.4 } },
      impedance: [{ frequency_khz: 250, right_arm: 299 }],
      custom_metrics: [{ label: "Phase Angle", value: 5.3, unit: "°" }],
    });
  });

  it("rejects invalid dates, repeated impedance frequencies, and unknown fields", () => {
    expect(
      FitnessWorkoutSchema.safeParse({
        date: "2025-02-30",
        activity: "strength",
        title: "Leg day",
      }).success,
    ).toBe(false);
    expect(
      FitnessBcaSchema.safeParse({
        date: "2024-07-25",
        weight_kg: 76.2,
        bmi: 26.5,
        typo: 7,
      }).success,
    ).toBe(false);
    expect(
      FitnessBcaSchema.safeParse({
        date: "2024-07-25",
        weight_kg: 76.2,
        impedance: [{ frequency_khz: 50 }, { frequency_khz: 50 }],
      }).success,
    ).toBe(false);
  });

  it("rejects unsafe BCA attachment filenames and accepts safe ones", () => {
    const validData = Buffer.from("pdf").toString("base64");
    const parseWithFilename = (filename: string) =>
      FitnessBcaSchema.safeParse({
        date: "2024-07-25",
        weight_kg: 76.2,
        attachment: {
          filename,
          content_type: "application/pdf",
          data: validData,
        },
      });

    expect(parseWithFilename("inbody-scan-2024.pdf").success).toBe(true);
    expect(
      parseWithFilename("  report 2024.pdf  ").data?.attachment?.filename,
    ).toBe("report 2024.pdf");

    for (const unsafe of [
      ".",
      "..",
      " . ",
      " .. ",
      "../scan.pdf",
      "folder/scan.pdf",
      "folder\\scan.pdf",
      "scan\u0000.pdf",
      "scan\n.pdf",
      "scan\u007F.pdf",
      "   ",
    ]) {
      expect(parseWithFilename(unsafe).success).toBe(false);
    }
  });

  it("compares scan devices without treating capitalization as a difference", () => {
    expect(sameFitnessDevice("InBody 270", "inbody 270")).toBe(true);
    expect(sameFitnessDevice("InBody 270", "InBody 570")).toBe(false);
    expect(sameFitnessDevice(undefined, "InBody 270")).toBe(false);
    expect(sameFitnessDevice(undefined, undefined)).toBe(true);
  });

  it("calculates a Monday-to-Sunday week from a calendar date", () => {
    expect(fitnessWeek("2024-07-28")).toEqual({
      start: "2024-07-22",
      end: "2024-07-28",
    });
  });

  it("keeps distinct readings on the same day and orders dates newest first", () => {
    const records = sortWeightHistory([
      { id: "old", date: "2024-07-23", weight_kg: 77.5, source: "health" },
      { id: "scan", date: "2024-07-25", weight_kg: 76.2, source: "bca" },
      {
        id: "check",
        date: "2024-07-25",
        weight_kg: 76.6,
        source: "weigh_in",
        recorded_at: "2024-07-25T12:00:00Z",
      },
    ]);
    expect(records.map(({ id }) => id)).toEqual(["check", "scan", "old"]);
  });
});
