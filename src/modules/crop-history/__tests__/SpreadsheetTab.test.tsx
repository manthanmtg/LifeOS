import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpreadsheetTab } from "../SpreadsheetTab";

vi.mock("framer-motion", async () => {
  const React = await vi.importActual<typeof import("react")>("react");

  const ReorderElement = ({
    as = "div",
    children,
    ...props
  }: {
    as?: React.ElementType;
    children?: React.ReactNode;
  } & Record<string, unknown>) => {
    const {
      axis,
      values,
      onReorder,
      value,
      dragListener,
      dragControls,
      ...domProps
    } = props;

    void axis;
    void values;
    void onReorder;
    void value;
    void dragListener;
    void dragControls;

    return React.createElement(as, domProps, children);
  };

  return {
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
    motion: new Proxy(
      {},
      {
        get:
          (_target, key) =>
          ({
            children,
            ...props
          }: { children?: React.ReactNode } & Record<string, unknown>) =>
            React.createElement(key as string, props, children),
      },
    ),
    Reorder: {
      Group: ReorderElement,
      Item: ReorderElement,
    },
  };
});

const crop = {
  id: "cotton",
  name: "Cotton",
  scheduleType: "yearly" as const,
  sourceFields: [],
  summaryFields: [
    {
      id: "avg_price",
      name: "Avg Price",
      type: "number" as const,
      unit: "₹/50kg bag",
    },
  ],
  calculatedFields: [],
};

const records = [
  {
    _id: "record-2025",
    payload: {
      crop_id: "cotton",
      schedule_period: "2025-26",
      source_data: {},
      summary_data: { avg_price: 3800 },
      notes: "",
    },
  },
  {
    _id: "record-2026",
    payload: {
      crop_id: "cotton",
      schedule_period: "2026-27",
      source_data: {},
      summary_data: { avg_price: 7800 },
      notes: "",
    },
  },
];

function renderSpreadsheet() {
  return render(
    <SpreadsheetTab
      activeCrop={crop}
      crops={[crop]}
      areas={[]}
      records={records}
      schedulePeriods={["2025-26", "2026-27"]}
      setActiveCropId={vi.fn()}
      onReorderPeriods={vi.fn()}
      onRefresh={vi.fn()}
    />,
  );
}

describe("SpreadsheetTab", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("saves only changed columns and keeps the others editable after a single save", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => Response.json({ data: [] }));
    vi.stubGlobal("fetch", fetchMock);
    renderSpreadsheet();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const all = screen.getByRole("button", { name: "Save All" });
    const [first, second] = screen.getAllByTitle("Save this period");
    const price = await screen.findByLabelText("Avg Price for 2025-26");
    expect(all).toBeDisabled();
    expect(first).toBeDisabled();
    fireEvent.change(price, { target: { value: "4000" } });
    expect(first).toBeEnabled();
    expect(second).toBeDisabled();
    fireEvent.change(price, { target: { value: "3800" } });
    expect(all).toBeDisabled();
    fireEvent.change(price, { target: { value: "4100" } });
    fireEvent.change(screen.getByLabelText("Avg Price for 2026-27"), {
      target: { value: "8100" },
    });
    fireEvent.click(first);
    await waitFor(() => expect(second).toBeEnabled());
    expect(all).toBeEnabled();
    expect(first).toBeDisabled();
    fireEvent.click(all);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchMock.mock.calls.slice(1).map((call) => call[0])).toEqual([
      "/api/content/record-2025",
      "/api/content/record-2026",
    ]);
    expect(all).toBeDisabled();
  });

  it("shows averages beside legacy sums and distinguishes blank entries from zero", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(Response.json({ data: {} }));
    vi.stubGlobal("fetch", fetchMock);
    const configuredCrop = {
      ...crop,
      sourceFields: [
        { id: "undried", name: "Undried", type: "number" as const },
        {
          id: "ot",
          name: "OT",
          type: "number" as const,
          totalsAggregation: "average" as const,
        },
      ],
    };
    const values: Record<string, Record<string, number>>[] = [
      { north: { ot: 40, undried: 100 }, south: { ot: 0, undried: 200 } },
      { north: { ot: 40, undried: 150 }, south: { undried: 150 } },
      { north: { undried: 200 }, south: { undried: 100 } },
    ];
    const periods = ["2025-26", "2026-27", "2027-28"];
    render(
      <SpreadsheetTab
        activeCrop={configuredCrop}
        crops={[configuredCrop]}
        areas={[
          { id: "north", name: "North" },
          { id: "south", name: "South" },
        ]}
        records={periods.map((period, index) => ({
          ...records[0],
          _id: period,
          payload: {
            ...records[0].payload,
            schedule_period: period,
            source_data: values[index],
          },
        }))}
        schedulePeriods={periods}
        setActiveCropId={vi.fn()}
        onReorderPeriods={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Lock 2025-26" }),
      ).toBeEnabled(),
    );
    const totals = within(screen.getByText("Totals").closest("tr")!);
    const [, first, second, third] = totals.getAllByRole("cell");
    expect(within(first).getByText("300")).toBeInTheDocument();
    expect(within(first).getByText("Avg. OT")).toBeInTheDocument();
    expect(within(first).getByText("20")).toBeInTheDocument();
    expect(within(second).getByText("40")).toBeInTheDocument();
    expect(within(second).getByText("+100.0%")).toBeInTheDocument();
    expect(within(third).getByText("—")).toBeInTheDocument();
    expect(within(third).queryByText(/%/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const northRow = within(screen.getByText("North").closest("tr")!);
    const inputs = within(northRow.getAllByRole("cell")[1]).getAllByRole(
      "spinbutton",
    );
    fireEvent.change(inputs[1], { target: { value: "" } });
    expect(within(first).getByText("0")).toBeInTheDocument();

    const periodHeading = within(
      screen.getByRole("columnheader", { name: /2025-26/ }),
    );
    fireEvent.click(periodHeading.getByTitle("Save this period"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const request = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(request.payload.source_data).toEqual({
      north: { undried: 100 },
      south: { ot: 0, undried: 200 },
    });
  });

  it("confirms both lock changes and keeps a locked period read-only", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(Response.json({ data: { locked: true } }))
      .mockResolvedValueOnce(Response.json({ data: { locked: false } }));
    vi.stubGlobal("fetch", fetchMock);
    renderSpreadsheet();

    const lock = await screen.findByRole("button", { name: "Lock 2025-26" });
    await waitFor(() => expect(lock).toBeEnabled());
    fireEvent.click(lock);
    const lockDialog = screen.getByRole("alertdialog");
    fireEvent.click(within(lockDialog).getByRole("button", { name: "Cancel" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(lock);
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Lock",
      }),
    );
    const unlock = await screen.findByRole("button", {
      name: "Unlock 2025-26",
    });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(
      screen.queryByRole("spinbutton", { name: "Avg Price for 2025-26" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("spinbutton", { name: "Avg Price for 2026-27" }),
    ).toBeEnabled();

    fireEvent.click(unlock);
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Unlock",
      }),
    );
    expect(
      await screen.findByRole("spinbutton", { name: "Avg Price for 2025-26" }),
    ).toBeEnabled();
  });

  it("keeps period columns content-sized and renders summary inputs in two tiers", async () => {
    const { container } = renderSpreadsheet();

    await waitFor(() => {
      expect(screen.getByText("3,800")).toBeInTheDocument();
    });

    const table = container.querySelector("table");
    expect(table).toHaveClass("w-max");
    expect(table).not.toHaveClass("w-full");

    const summaryRow = screen.getByText("Period Inputs").closest("tr");
    expect(summaryRow).not.toBeNull();

    const [, firstPeriodCell, secondPeriodCell] = Array.from(
      summaryRow!.querySelectorAll("td"),
    );

    for (const cell of [firstPeriodCell, secondPeriodCell]) {
      expect(within(cell).getByText("Avg Price")).toBeInTheDocument();
      expect(within(cell).getAllByText("₹/50kg bag")).toHaveLength(1);
      expect(cell.querySelector("[data-summary-field-meta]")).not.toBeNull();
      expect(cell.querySelector("[data-summary-field-value]")).not.toBeNull();
    }

    expect(within(firstPeriodCell).getByText("3,800")).toBeInTheDocument();
    expect(
      within(firstPeriodCell).queryByText("3,800 ₹/50kg bag"),
    ).not.toBeInTheDocument();

    expect(within(secondPeriodCell).getByText("7,800")).toBeInTheDocument();
    expect(
      within(secondPeriodCell).queryByText("7,800 ₹/50kg bag"),
    ).not.toBeInTheDocument();
    expect(within(secondPeriodCell).getByText("+105.3%")).toBeInTheDocument();
  });

  it("names summary edit inputs with their field and period", async () => {
    renderSpreadsheet();

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));

    expect(
      await screen.findByRole("spinbutton", {
        name: "Avg Price for 2025-26",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("spinbutton", { name: "Avg Price for 2026-27" }),
    ).toBeInTheDocument();
  });

  it("exposes accessible labels and toggle state for edit toolbar and column actions", async () => {
    renderSpreadsheet();

    const viewButton = screen.getByRole("button", { name: "View" });
    const editButton = screen.getByRole("button", { name: "Edit" });
    expect(viewButton).toHaveAttribute("aria-pressed", "true");
    expect(editButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(editButton);
    expect(viewButton).toHaveAttribute("aria-pressed", "false");
    expect(editButton).toHaveAttribute("aria-pressed", "true");

    expect(
      await screen.findByRole("button", { name: "Save 2025-26" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Delete 2025-26" }),
    ).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: /add period/i }));
    expect(
      screen.getByRole("textbox", { name: "New period name" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add period" }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel adding period" }),
    );
    expect(
      screen.queryByRole("textbox", { name: "New period name" }),
    ).not.toBeInTheDocument();
  });
});
