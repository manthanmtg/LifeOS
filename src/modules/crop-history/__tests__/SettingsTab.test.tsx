import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

it("saves Average for the chosen source field without changing field IDs", async () => {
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

  expect(await screen.findByText("Crop type updated")).toBeInTheDocument();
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

it("migrates records via the rename API when the crop id changes", async () => {
  const crop: CropConfig = {
    id: "pepper",
    name: "Areca",
    scheduleType: "yearly",
    sourceFields: [],
    summaryFields: [],
    calculatedFields: [],
  };
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ success: true, data: {} }), {
      status: 200,
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const updateSettings = vi.fn().mockResolvedValue(true);
  render(
    <SettingsTab
      settings={{ crops: [crop], sources: [] }}
      updateSettings={updateSettings}
      saving={false}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Edit Areca" }));
  fireEvent.change(screen.getByPlaceholderText("e.g. areca"), {
    target: { value: "areca" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Crop Type" }));

  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/crop-history/rename-crop",
      expect.objectContaining({ method: "POST" }),
    );
  });
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    crop_id: "pepper",
    new_crop_id: "areca",
    name: "Areca",
  });
  await waitFor(() => {
    expect(updateSettings).toHaveBeenCalledWith({
      crops: [{ ...crop, id: "areca" }],
    });
  });
  vi.unstubAllGlobals();
});

it("keeps the form open and skips settings when the rename API rejects", async () => {
  const crop: CropConfig = {
    id: "pepper",
    name: "Areca",
    scheduleType: "yearly",
    sourceFields: [],
    summaryFields: [],
    calculatedFields: [],
  };
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        success: false,
        error: 'A crop with crop_id "areca" already exists.',
      }),
      { status: 409 },
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  const updateSettings = vi.fn().mockResolvedValue(true);
  render(
    <SettingsTab
      settings={{ crops: [crop], sources: [] }}
      updateSettings={updateSettings}
      saving={false}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Edit Areca" }));
  fireEvent.change(screen.getByPlaceholderText("e.g. areca"), {
    target: { value: "areca" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Crop Type" }));

  expect(await screen.findByText(/already exists/i)).toBeInTheDocument();
  expect(updateSettings).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

it("keeps crop edits on a failed save and shows shared areas on return", async () => {
  const save = vi.fn().mockResolvedValue(false);
  render(
    <SettingsTab
      saving={false}
      updateSettings={save}
      settings={{
        sources: [{ id: "hill", name: "Hill" }],
        crops: [
          {
            id: "coffee",
            name: "Coffee",
            scheduleType: "yearly",
            sourceFields: [],
            summaryFields: [],
            calculatedFields: [
              {
                id: "count",
                name: "Count",
                format: "number",
                formula: "COUNT()",
              },
            ],
          },
        ],
      }}
    />,
  );
  fireEvent.click(screen.getByText(/1 formula & details/));
  expect(screen.getByText("COUNT()")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Edit Coffee" }));
  fireEvent.change(screen.getByLabelText("Schedule Type"), {
    target: { value: "monthly" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Crop Type" }));
  expect(
    await screen.findByText(/Could not save crop settings/),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Schedule Type")).toHaveValue("monthly");
  fireEvent.click(screen.getByRole("button", { name: "Close crop editor" }));
  expect(screen.getByText("Hill")).toBeInTheDocument();
});
