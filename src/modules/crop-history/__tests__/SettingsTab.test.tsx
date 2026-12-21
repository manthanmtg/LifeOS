import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CropConfig } from "../AdminView";
import { canNavigate } from "@/hooks/useUnsavedChanges";
import { SettingsTab } from "../SettingsTab";

afterEach(() => vi.restoreAllMocks());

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
    const section = screen.getByRole("region", { name: "Calculated fields" });
    expect(screen.queryByLabelText("Formula")).not.toBeInTheDocument();
    fireEvent.click(within(section).getByRole("button", { name: "Add field" }));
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
  const totals = screen.getByRole("radiogroup", {
    name: "Totals calculation for OT",
  });
  expect(within(totals).getByRole("radio", { name: "Sum" })).toBeChecked();
  fireEvent.click(within(totals).getByRole("radio", { name: "Average" }));
  expect(within(totals).getByRole("radio", { name: "Average" })).toBeChecked();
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
  expect(screen.getByRole("button", { name: "Save Crop Type" })).toBeEnabled();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Close crop editor" }));
  expect(screen.getByText("Hill")).toBeInTheDocument();
});

describe("crop field editing", () => {
  const crop: CropConfig = {
    id: "coffee",
    name: "Coffee",
    scheduleType: "yearly",
    sourceFields: [
      {
        id: "wt",
        name: "Weight",
        type: "number",
        totalsAggregation: "average",
      },
    ],
    summaryFields: [{ id: "rate", name: "Price", type: "number" }],
    constants: [{ id: "BAG", name: "Bag size", value: 120 }],
    calculatedFields: [
      {
        id: "bags",
        name: "Bag count",
        formula: "SUM(wt) / BAG",
        format: "number",
      },
      {
        id: "ot",
        name: "Outturn",
        formula: "bags * 2",
        format: "percentage",
        unit: "%",
      },
      {
        id: "income",
        name: "Income",
        formula: "bags * rate",
        format: "currency",
      },
    ],
    analyticsConfig: { yieldFieldId: "wt", revenueFieldId: "income" },
  };
  function open() {
    const updateSettings = vi.fn().mockResolvedValue(true);
    render(
      <SettingsTab
        settings={{ crops: [crop], sources: [] }}
        initialEditor={crop}
        saving={false}
        updateSettings={updateSettings}
      />,
    );
    return updateSettings;
  }
  const button = (name: string) => screen.getByRole("button", { name });
  const change = (name: string, value: string) =>
    fireEvent.change(screen.getByLabelText(name), { target: { value } });

  it("disables unchanged saves and stops prompting after a revert", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const save = open();
    const unload = () =>
      window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    expect(button("Save Crop Type")).toBeDisabled();
    expect(unload()).toBe(true);
    fireEvent.click(button("Edit field Outturn"));
    expect(button("Save field")).toBeDisabled();
    change("Display as", "number");
    change("Display as", "percentage");
    expect(button("Save field")).toBeDisabled();
    change("Formula", "bags");
    expect(button("Save field")).toBeEnabled();
    expect(unload()).toBe(false);
    fireEvent.click(button("Cancel"));
    expect(screen.getByLabelText("Formula")).toHaveValue("bags");
    expect(confirm).toHaveBeenCalledTimes(1);
    change("Formula", "bags * 2");
    expect(button("Save field")).toBeDisabled();
    fireEvent.click(button("Cancel"));
    fireEvent.click(button("Edit constant Bag size"));
    expect(button("Save constant")).toBeDisabled();
    change("Value", "120.0");
    expect(button("Save constant")).toBeDisabled();
    fireEvent.click(button("Cancel"));
    expect(confirm).toHaveBeenCalledTimes(1);
    change("Display format for Outturn", "currency");
    expect(button("Save Crop Type")).toBeEnabled();
    fireEvent.click(button("Close crop editor"));
    expect(button("Save Crop Type")).toBeEnabled();
    expect(canNavigate()).toBe(false);
    confirm.mockReturnValue(true);
    fireEvent.click(button("Cancel"));
    expect(screen.queryByLabelText("Crop Name")).toBeNull();
    expect(canNavigate()).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it("returns to clean after reverting settings and warns for unsubmitted additions", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    open();
    change("Schedule Type", "monthly");
    expect(button("Save Crop Type")).toBeEnabled();
    change("Schedule Type", "yearly");
    expect(button("Save Crop Type")).toBeDisabled();
    fireEvent.click(button("Add constant"));
    expect(canNavigate()).toBe(true);
    change("Constant name", "TEST");
    expect(canNavigate()).toBe(false);
    fireEvent.click(button("Close crop editor"));
    expect(screen.getByLabelText("Constant name")).toHaveValue("TEST");
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("keeps totals on numeric per-area fields and opens only the chosen add form", async () => {
    const save = open();
    const areas = within(
      screen.getByRole("region", { name: "Per-area fields" }),
    );
    const period = within(
      screen.getByRole("region", { name: "Period fields" }),
    );
    expect(period.queryByRole("radiogroup")).toBeNull();
    expect(areas.getByRole("radio", { name: "Average" })).toBeChecked();
    expect(screen.queryByLabelText("Field name")).toBeNull();
    fireEvent.click(areas.getByRole("button", { name: "Add field" }));
    expect(period.queryByLabelText("Field name")).toBeNull();
    change("Field name", "Grade");
    change("Field type", "text");
    fireEvent.click(areas.getByRole("button", { name: "Add field" }));
    expect(areas.getAllByRole("radiogroup")).toHaveLength(1);
    fireEvent.click(period.getByRole("button", { name: "Add field" }));
    change("Field name", "Bag weight");
    change("Unit", "kg");
    fireEvent.click(period.getByRole("button", { name: "Add field" }));
    fireEvent.click(button("Save Crop Type"));
    expect(await screen.findByText("Crop type updated")).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith({
      crops: [
        {
          ...crop,
          sourceFields: [
            ...crop.sourceFields,
            { id: "grade", name: "Grade", type: "text" },
          ],
          summaryFields: [
            ...crop.summaryFields,
            {
              id: "bag_weight",
              name: "Bag weight",
              type: "number",
              unit: "kg",
            },
          ],
        },
      ],
    });
  });

  it("shows direct constant references and edits the value without changing the ID", async () => {
    const save = open();
    const section = within(screen.getByRole("region", { name: "Constants" }));
    expect(section.getByText(/Used in Bag count/)).toBeInTheDocument();
    const editValue = () =>
      fireEvent.click(
        section.getByRole("button", { name: /Edit value for Bag size/ }),
      );
    editValue();
    expect(section.getByLabelText("Value")).toHaveFocus();
    change("Value", "80");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(section.getByRole("button", { name: "Cancel" }));
    editValue();
    expect(section.getByLabelText("Value")).toHaveValue(120);
    change("Value", "80.5");
    fireEvent.click(button("Save constant"));
    fireEvent.click(button("Add constant"));
    change("Constant name", "BA");
    change("Value", "12");
    fireEvent.click(section.getByRole("button", { name: "Add constant" }));
    expect(section.getByText("No formulas use this yet")).toBeInTheDocument();
    fireEvent.click(button("Save Crop Type"));
    expect(await screen.findByText("Crop type updated")).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith({
      crops: [
        {
          ...crop,
          constants: [
            { id: "BAG", name: "Bag size", value: 80.5 },
            { id: "BA", name: "BA", value: 12 },
          ],
        },
      ],
    });
  });

  it("switches badges without rescaling formulas or leaving a percent suffix on numbers", async () => {
    const save = open();
    change("Display format for Bag count", "percentage");
    change("Display format for Outturn", "number");
    change("Display format for Income", "number");
    change("Display format for Income", "currency");
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(button("Save Crop Type"));
    expect(await screen.findByText("Crop type updated")).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith({
      crops: [
        {
          ...crop,
          calculatedFields: [
            { ...crop.calculatedFields[0], format: "percentage" },
            { ...crop.calculatedFields[1], format: "number", unit: undefined },
            crop.calculatedFields[2],
          ],
        },
      ],
    });
  });

  it("edits all field kinds in place, keeping their IDs, references and order", async () => {
    const save = open();
    for (const [from, to] of [
      ["Weight", "Dry weight"],
      ["Price", "Local price"],
    ]) {
      fireEvent.click(button("Edit field " + from));
      change("Field name", to);
      fireEvent.click(button("Save field"));
    }
    fireEvent.click(button("Edit constant Bag size"));
    change("Constant name", "Small bag");
    change("Value", "0");
    fireEvent.click(button("Save constant"));
    fireEvent.click(button("Edit field Outturn"));
    expect(button("Bag count")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Income" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Outturn" })).toBeNull();
    change("Field name", "Total bags");
    change("Display as", "number");
    change("Unit", "bags");
    change("Formula", "bags * 3");
    fireEvent.click(button("Save field"));
    fireEvent.click(button("Save Crop Type"));
    expect(await screen.findByText("Crop type updated")).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith({
      crops: [
        {
          ...crop,
          sourceFields: [{ ...crop.sourceFields[0], name: "Dry weight" }],
          summaryFields: [{ ...crop.summaryFields[0], name: "Local price" }],
          constants: [{ id: "BAG", name: "Small bag", value: 0 }],
          calculatedFields: [
            crop.calculatedFields[0],
            {
              id: "ot",
              name: "Total bags",
              formula: "bags * 3",
              format: "number",
              unit: "bags",
            },
            crop.calculatedFields[2],
          ],
        },
      ],
    });
  });

  it("discards canceled drafts, blocks duplicate IDs, and collapses after adding", async () => {
    const save = open();
    const section = within(
      screen.getByRole("region", { name: "Calculated fields" }),
    );
    fireEvent.click(button("Edit field Bag count"));
    change("Formula", "42");
    expect(button("Save Crop Type")).toBeDisabled();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(button("Cancel"));
    expect(section.getByText("SUM(wt) / BAG")).toBeInTheDocument();
    fireEvent.click(section.getByRole("button", { name: "Add field" }));
    expect(screen.getByLabelText("Formula")).toHaveValue("");
    change("Formula", "income / bags");
    change("Field name", "Bags");
    expect(section.getByRole("button", { name: "Add field" })).toBeDisabled();
    change("Field name", "Per bag");
    fireEvent.click(section.getByRole("button", { name: "Add field" }));
    expect(screen.queryByLabelText("Formula")).toBeNull();
    fireEvent.click(button("Save Crop Type"));
    expect(await screen.findByText("Crop type updated")).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith({
      crops: [
        {
          ...crop,
          calculatedFields: [
            ...crop.calculatedFields,
            {
              id: "per_bag",
              name: "Per bag",
              formula: "income / bags",
              format: "number",
            },
          ],
        },
      ],
    });
  });
});
