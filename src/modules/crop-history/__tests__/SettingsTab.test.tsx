import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CropConfig } from "../AdminView";
import { SettingsTab } from "../SettingsTab";

describe("SettingsTab", () => {
  it("shows the close parenthesis operator as a plain glyph", () => {
    render(
      <SettingsTab
        settings={{ crops: [], sources: [] }}
        updateSettings={vi.fn().mockResolvedValue(undefined)}
        saving={false}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /create new crop type/i }),
    );
    fireEvent.change(
      screen.getByPlaceholderText(
        /pick a function below, or type your formula/i,
      ),
      { target: { value: "SUM(weight" } },
    );

    const closeParen = screen.getByTitle("Close bracket");
    expect(closeParen).toHaveTextContent(")");
    expect(closeParen).not.toHaveTextContent("&quot;");
  });
});

it("saves Average for the chosen source field without changing field IDs", () => {
  const crop: CropConfig = {
    id: "cotton",
    name: "Cotton",
    scheduleType: "yearly",
    sourceFields: [
      { id: "undried", name: "Undried", type: "number" },
      { id: "out_turn", name: "OT", type: "number" },
    ],
    summaryFields: [],
    calculatedFields: [],
  };
  const updateSettings = vi.fn().mockResolvedValue(true);
  render(
    <SettingsTab
      settings={{ crops: [crop], sources: [] }}
      updateSettings={updateSettings}
      saving={false}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Edit Cotton" }));
  const totals = screen.getByRole("combobox", {
    name: "Totals calculation for OT",
  });
  expect(totals).toHaveValue("sum");
  fireEvent.change(totals, { target: { value: "average" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Crop Type" }));

  expect(updateSettings).toHaveBeenCalledWith({
    crops: [
      {
        ...crop,
        sourceFields: [
          crop.sourceFields[0],
          { ...crop.sourceFields[1], totalsAggregation: "average" },
        ],
      },
    ],
  });
});
