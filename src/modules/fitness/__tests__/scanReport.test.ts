// @vitest-environment node
import { describe, it, expect } from "vitest";
import fixture from "../../../../tests/fixtures/cli-v1/fitness.bca.json";
import { createScanPdf } from "../scanPdf";
import { impedanceRows, scanSections } from "../scanReport";

const scan = { ...fixture, attachment: undefined };

describe("BCA report", () => {
  it("keeps reported precision, signed and zero values, units and repeated metrics", () => {
    const rows = scanSections({
      ...scan,
      asmi_unit: "kg/BW",
      custom_metrics: [...scan.custom_metrics, ...scan.custom_metrics],
    }).flatMap(([, fields]) => fields);
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    expect(byKey.size).toBe(rows.length);
    expect(byKey.get("asmi")).toBe("7.5 kg/BW");
    expect(byKey.get("weight_control_kg")).toBe("-2 kg");
    expect(byKey.get("muscle_control_kg")).toBe("0 kg");
    expect(byKey.get("ecw_ratio")).toBe("0.38");
    expect(byKey.get("ecw_ratio_recheck")).toBe("0.381");
    expect(rows.filter((r) => r.label === "Hydration")).toHaveLength(2);
  });
  it("orders frequencies without changing the saved scan or treating gaps as zero", () => {
    const input = {
      ...scan,
      impedance: [
        { frequency_khz: 250, left_leg: 0 },
        { frequency_khz: 5, trunk: 12 },
      ],
    };
    expect(impedanceRows(input)).toEqual([
      ["5", "—", "—", "12", "—", "—"],
      ["250", "—", "—", "—", "—", "0"],
    ]);
    expect(input.impedance[0].frequency_khz).toBe(250);
  });
  it("builds a one-page PDF with or without measurements and paginates long scans", () => {
    const basic = createScanPdf({ date: scan.date, weight_kg: scan.weight_kg });
    expect(basic.output()).toMatch(/^%PDF-/);
    expect(createScanPdf(scan).getNumberOfPages()).toBe(1);
    const large = createScanPdf({
      ...scan,
      impedance: Array.from({ length: 30 }, (_, i) => ({
        frequency_khz: i + 1,
        trunk: i,
      })),
      custom_metrics: Array.from({ length: 60 }, (_, i) => ({
        label: "Metric " + i,
        value: i,
      })),
      notes: "Example ".repeat(250),
    });
    expect(large.getNumberOfPages()).toBeGreaterThan(1);
  });
});
