import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AnalyticsTab } from "../AnalyticsTab";
import type { CropConfig, CropRecord } from "../AdminView";

vi.mock("recharts", () => {
  const Component = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  );
  return {
    Area: Component,
    CartesianGrid: Component,
    ComposedChart: ({ children }: { children?: React.ReactNode }) => (
      <svg>{children}</svg>
    ),
    Line: Component,
    LineChart: Component,
    ReferenceLine: Component,
    ResponsiveContainer: Component,
    Tooltip: Component,
    XAxis: Component,
    YAxis: Component,
  };
});
const crop: CropConfig = {
  id: "coffee",
  name: "Coffee",
  scheduleType: "yearly",
  sourceFields: [{ id: "weight", name: "Weight", type: "number", unit: "kg" }],
  summaryFields: [{ id: "price", name: "Price", type: "number" }],
  calculatedFields: [
    {
      id: "income",
      name: "Income",
      formula: "SUM(weight) * price",
      format: "currency",
    },
  ],
};
const record = (
  label: string,
  a: number,
  b: number,
  price?: number,
): CropRecord => ({
  _id: label,
  created_at: "",
  payload: {
    crop_id: "coffee",
    schedule_period: label,
    source_data: { a: { weight: a }, b: { weight: b } },
    summary_data: price === undefined ? {} : { price },
    notes: label === "2025" ? "Dry year" : "",
  },
});
const props = {
  crops: [crop],
  activeCrop: crop,
  records: [record("2025", 100, 50, 2), record("2026", 80, 20)],
  schedulePeriods: ["2025", "2026"],
  areas: [
    { id: "a", name: "North" },
    { id: "b", name: "South" },
  ],
  setActiveCropId: vi.fn(),
  settingsError: null,
  recordsError: null,
  retry: vi.fn(),
  openSettings: vi.fn(),
  openSpreadsheet: vi.fn(),
};
describe("Analytics workspace", () => {
  it("compares saved periods, exposes exact data and supports area history and reset", async () => {
    render(<AnalyticsTab {...props} />);
    expect(screen.getByText("Recorded Weight (Total)")).toBeDefined();
    expect(screen.getAllByText(/100 kg/).length).toBeGreaterThan(0);
    expect(screen.getByText(/−50 kg.*vs 2025/)).toBeDefined();
    expect(screen.getByText("Unavailable")).toBeDefined();
    fireEvent.change(screen.getByLabelText("Compare with"), {
      target: { value: "" },
    });
    expect(screen.queryByRole("columnheader", { name: "Change" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Area history" }));
    expect(screen.getByLabelText("Area")).toBeDefined();
    const sections = screen.getAllByText("View chart data");
    fireEvent.click(sections[1]);
    const table = await screen.findByRole("table", {
      name: "Weight chart values",
    });
    expect(within(table).getByText("80 kg")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByRole("columnheader", { name: "Change" })).toBeDefined();
  });
  it("shows a retry on record failure", () => {
    render(<AnalyticsTab {...props} recordsError="Could not load" />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(props.retry).toHaveBeenCalled();
  });
});

it("pages long trends and area rankings without changing the review period", async () => {
  const areas = Array.from({ length: 9 }, (_, i) => ({
    id: `a${i}`,
    name: `Field ${i}`,
  }));
  const records = Array.from({ length: 13 }, (_, i) => ({
    _id: String(i),
    created_at: "",
    payload: {
      crop_id: "coffee",
      schedule_period: `Season ${String(i).padStart(2, "0")}`,
      source_data: Object.fromEntries(
        areas.map((a, n) => [a.id, { weight: i + n }]),
      ),
      summary_data: { price: 2 },
    },
  }));
  render(
    <AnalyticsTab
      {...props}
      areas={areas}
      records={records}
      schedulePeriods={records.map((r) => r.payload.schedule_period)}
    />,
  );
  fireEvent.change(screen.getByLabelText("Range"), { target: { value: "0" } });
  expect((screen.getByLabelText("Period") as HTMLSelectElement).value).toBe(
    "Season 12",
  );
  fireEvent.click(screen.getByRole("button", { name: "Earlier" }));
  fireEvent.click(screen.getByText("View chart data"));
  expect(
    await screen.findByText("Season 00", { selector: "th" }),
  ).toBeDefined();
  expect((screen.getByLabelText("Period") as HTMLSelectElement).value).toBe(
    "Season 12",
  );
  fireEvent.click(screen.getByRole("button", { name: "Later areas" }));
  expect(screen.getByText("9–9 of 9")).toBeDefined();
});

it("keeps the selected period and baseline when switching units", () => {
  render(<AnalyticsTab {...props} />);
  fireEvent.change(screen.getByLabelText("Metric"), {
    target: { value: "summary:price" },
  });
  expect((screen.getByLabelText("Period") as HTMLSelectElement).value).toBe(
    "2026",
  );
  expect(
    (screen.getByLabelText("Compare with") as HTMLSelectElement).value,
  ).toBe("2025");
  expect(
    screen.getByRole("heading", { name: "Price over time" }),
  ).toBeDefined();
});

it("returns to the automatic baseline after an explicit baseline becomes invalid", () => {
  const records = [record("2024", 90, 10), ...props.records];
  render(
    <AnalyticsTab
      {...props}
      records={records}
      schedulePeriods={["2024", "2025", "2026"]}
    />,
  );
  fireEvent.change(screen.getByLabelText("Compare with"), {
    target: { value: "2024" },
  });
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "2024" },
  });
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "2026" },
  });
  expect(
    (screen.getByLabelText("Compare with") as HTMLSelectElement).value,
  ).toBe("2025");
});

it("shows a clear empty area state without paging controls", () => {
  render(<AnalyticsTab {...props} areas={[]} />);
  expect(screen.getByText("No areas configured for this crop.")).toBeDefined();
  expect(screen.queryByRole("button", { name: "Later areas" })).toBeNull();
});

it("forgets an explicit baseline removed by a record refresh", () => {
  const first = record("2024", 90, 10);
  const later = [record("2025", 100, 50), record("2026", 80, 20)];
  const { rerender } = render(
    <AnalyticsTab
      {...props}
      records={[first, ...later]}
      schedulePeriods={["2024", "2025", "2026"]}
    />,
  );
  fireEvent.change(screen.getByLabelText("Compare with"), {
    target: { value: "2024" },
  });
  rerender(
    <AnalyticsTab
      {...props}
      records={later}
      schedulePeriods={["2025", "2026"]}
    />,
  );
  rerender(
    <AnalyticsTab
      {...props}
      records={[first, ...later]}
      schedulePeriods={["2024", "2025", "2026"]}
    />,
  );
  expect(
    (screen.getByLabelText("Compare with") as HTMLSelectElement).value,
  ).toBe("2025");
});

it("only offers reset when a control differs from its default", () => {
  render(<AnalyticsTab {...props} />);
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "2026" },
  });
  fireEvent.change(screen.getByLabelText("Compare with"), {
    target: { value: "2025" },
  });
  fireEvent.change(screen.getByLabelText("Metric"), {
    target: { value: "source:weight" },
  });
  expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
});

it("returns the trend to the new review period when the selected record disappears", () => {
  const records = Array.from({ length: 26 }, (_, i) =>
    record(`Season ${String(i).padStart(2, "0")}`, i + 1, 2, 3),
  );
  const labels = records.map((r) => r.payload.schedule_period);
  const { rerender } = render(
    <AnalyticsTab {...props} records={records} schedulePeriods={labels} />,
  );
  fireEvent.change(screen.getByLabelText("Range"), { target: { value: "0" } });
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "Season 01" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Later" }));
  expect(screen.getByText("Page 2 of 3")).toBeDefined();
  rerender(
    <AnalyticsTab
      {...props}
      records={records.filter((r) => r.payload.schedule_period !== "Season 01")}
      schedulePeriods={labels.filter((p) => p !== "Season 01")}
    />,
  );
  expect((screen.getByLabelText("Period") as HTMLSelectElement).value).toBe(
    "Season 25",
  );
  expect(screen.getByText("Page 3 of 3")).toBeDefined();
});

it("forgets a metric and area removed by a settings refresh", () => {
  const { rerender } = render(<AnalyticsTab {...props} />);
  fireEvent.change(screen.getByLabelText("Metric"), {
    target: { value: "summary:price" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Area history" }));
  fireEvent.change(screen.getByLabelText("Area"), { target: { value: "b" } });
  const reduced = { ...crop, summaryFields: [] };
  rerender(
    <AnalyticsTab {...props} activeCrop={reduced} areas={[props.areas[0]]} />,
  );
  rerender(<AnalyticsTab {...props} />);
  expect((screen.getByLabelText("Metric") as HTMLSelectElement).value).toBe(
    "source:weight",
  );
  expect((screen.getByLabelText("Area") as HTMLSelectElement).value).toBe("a");
});

it("keeps signed area bars finite for extreme recorded values", () => {
  const latest = record("2026", 1e308, -1e308);
  const { container } = render(
    <AnalyticsTab {...props} records={[latest]} schedulePeriods={["2026"]} />,
  );
  const bars = [
    ...container.querySelectorAll('[aria-hidden="true"] span[style]'),
  ];
  expect(bars.length).toBeGreaterThan(0);
  expect(bars.every((bar) => !bar.getAttribute("style")?.includes("NaN"))).toBe(
    true,
  );
  expect(bars.some((bar) => bar.getAttribute("style")?.includes("50%"))).toBe(
    true,
  );
});

it("keeps partial coverage separate from the headline value", () => {
  const latest: CropRecord = {
    _id: "2026",
    created_at: "",
    payload: {
      crop_id: "coffee",
      schedule_period: "2026",
      source_data: { a: { weight: 2159 } },
      summary_data: { price: 70 },
    },
  };
  render(<AnalyticsTab {...props} records={[props.records[0], latest]} />);
  const card = screen.getByRole("heading", { name: "Recorded Weight (Total)" })
    .parentElement?.parentElement?.parentElement;
  expect(card).toBeDefined();
  expect(within(card as HTMLElement).getByText("2,159 kg")).toBeDefined();
  expect(
    within(card as HTMLElement).getByText("1 of 2 areas recorded"),
  ).toBeDefined();
});

it("drills into an area from the yield breakdown and keeps the review season", () => {
  render(<AnalyticsTab {...props} />);
  fireEvent.click(screen.getByTitle("View history for South"));
  expect(screen.getByLabelText("Area")).toHaveValue("b");
  expect(screen.getByLabelText("Period")).toHaveValue("2026");
  fireEvent.click(screen.getByRole("button", { name: "Income" }));
  expect(screen.getByLabelText("Metric")).toHaveValue("calculated:income");
  fireEvent.click(screen.getByRole("button", { name: "Areas" }));
  expect(screen.getByText("2026 · 20 kg")).toBeVisible();
});

it("resets to the season carried over from the harvest summary", () => {
  render(<AnalyticsTab {...props} initialSeason="2025" />);
  expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "2026" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
  expect(screen.getByLabelText("Period")).toHaveValue("2025");
});
