import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { _resetSystemCache } from "@/hooks/useModuleSettings";
import { SpreadsheetTab } from "../SpreadsheetTab";
import type { CropConfig } from "../AdminView";

// Keep dialog elements mounted across input changes and lock-status updates.
vi.unmock("framer-motion");

const crop: CropConfig = {
  id: "coffee",
  name: "Coffee",
  scheduleType: "yearly",
  sourceFields: [
    { id: "kg", name: "Undried", type: "number", unit: "kg" },
    { id: "ot", name: "OT", type: "number", totalsAggregation: "average" },
  ],
  summaryFields: [{ id: "price", name: "Avg Price", type: "number" }],
  calculatedFields: [],
};
const period = "2026-27";
const payload = {
  crop_id: crop.id,
  schedule_period: period,
  source_data: { a: { kg: 4266, ot: 26.8 }, other: { kg: 0.1 } },
  summary_data: { price: 8500 },
  notes: "Keep these notes",
};
const record = { _id: "coffee-id", version: "v1-example", payload };

function setup({
  reader = false,
  locked = false,
  status = 200,
  duplicate = false,
} = {}) {
  const put = vi
    .fn<(url: string, options: RequestInit) => Promise<Response>>()
    .mockResolvedValue(Response.json({}, { status }));
  const onRefresh = vi.fn().mockResolvedValue([record]);
  const openPeriod = vi.fn();
  vi.stubGlobal("fetch", async (url: string, options?: RequestInit) => {
    if (options?.method === "PUT") return put(url, options);
    if (url.includes("period-locks"))
      return Response.json({ data: locked ? [period] : [] });
    return Response.json({ data: {} });
  });
  render(
    <SpreadsheetTab
      activeCrop={crop}
      crops={[crop]}
      areas={[
        { id: "a", name: "North" },
        { id: "b", name: "South" },
        { id: "other", name: "West" },
      ]}
      records={duplicate ? [record, { ...record, _id: "duplicate" }] : [record]}
      schedulePeriods={[period]}
      setActiveCropId={vi.fn()}
      onReorderPeriods={vi.fn()}
      onRefresh={onRefresh}
      navigation={{
        period: reader ? period : null,
        openPeriod,
        closePeriod: vi.fn(),
      }}
    />,
  );
  return { put, onRefresh, openPeriod };
}
afterEach(() => {
  _resetSystemCache();
  vi.unstubAllGlobals();
});
describe("Harvest quick edits", () => {
  it("previews and adds from the list without opening the reader or overwriting other fields", async () => {
    const { put, onRefresh, openPeriod } = setup();
    const plus = await screen.findByRole("button", {
      name: /Add to Undried · North/,
    });
    fireEvent.click(plus);
    const input = screen.getByLabelText("Weight to add");
    const save = screen.getByRole("button", { name: "Add weight" });
    expect(input).toHaveFocus();
    for (const value of ["", "0", "-2", "abc"]) {
      fireEvent.change(input, { target: { value } });
      expect(save).toBeDisabled();
    }
    fireEvent.change(input, { target: { value: "125" } });
    expect(screen.getByRole("dialog")).toHaveTextContent("4,391");
    fireEvent.click(save);
    await waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
    const [url, req] = put.mock.calls[0];
    expect(url).toBe("/api/content/coffee-id");
    expect(req.headers).toMatchObject({ "If-Match": record.version });
    expect(JSON.parse(String(req.body)).payload).toEqual({
      ...payload,
      source_data: { ...payload.source_data, a: { kg: 4391, ot: 26.8 } },
    });
    expect(openPeriod).not.toHaveBeenCalled();
    expect(plus).toHaveFocus();
  });
  it("prefills and replaces an average with zero inside the reader, leaving full editing separate", async () => {
    const { put } = setup({ reader: true });
    const reader = within(await screen.findByRole("dialog", { name: period }));
    fireEvent.click(
      await reader.findByRole("button", { name: /Edit OT · North/ }),
    );
    const dialog = within(screen.getByRole("dialog", { name: "Edit OT" }));
    const input = dialog.getByLabelText("New OT value");
    expect(input).toHaveValue("26.8");
    const save = dialog.getByRole("button", { name: "Save changes" });
    expect(save).toBeDisabled();
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit OT" })).toBeNull(),
    );
    expect(
      JSON.parse(String(put.mock.calls[0][1].body)).payload.source_data.a,
    ).toEqual({ kg: 4266, ot: 0 });
    fireEvent.click(reader.getByRole("button", { name: "Edit period" }));
    expect(
      screen.queryByRole("button", { name: /Add to Undried|Edit OT/ }),
    ).toBeNull();
    expect(reader.getByRole("button", { name: "Save period" })).toBeDisabled();
  });
  it("starts blank sums at zero and cancels without saving", async () => {
    const { put } = setup();
    fireEvent.click(
      await screen.findByRole("button", { name: /Add to Undried · South/ }),
    );
    fireEvent.change(screen.getByLabelText("Weight to add"), {
      target: { value: "12.5" },
    });
    expect(
      within(screen.getByRole("dialog")).getAllByText("12.5"),
    ).toHaveLength(2);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });
  it("refreshes once on a conflict without replaying a decimal addition", async () => {
    const { put, onRefresh } = setup({ status: 409 });
    fireEvent.click(
      await screen.findByRole("button", { name: /Add to Undried · West/ }),
    );
    fireEvent.change(screen.getByLabelText("Weight to add"), {
      target: { value: "0.2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add weight" }));
    await screen.findByText(/This period changed/);
    expect(put).toHaveBeenCalledOnce();
    expect(
      JSON.parse(String(put.mock.calls[0][1].body)).payload.source_data.other
        .kg,
    ).toBe(0.3);
    expect(onRefresh).toHaveBeenCalledOnce();
  });
  it.each([{ locked: true }, { duplicate: true }])(
    "keeps unsafe rows read-only for quick edits %o",
    async (options) => {
      setup({ ...options, reader: true });
      await screen.findByText(
        options.locked ? "Locked · read only" : "Duplicate",
      );
      await screen.findByRole("button", { name: "Open period " + period });
      expect(
        screen.queryByRole("button", { name: /Add to Undried|Edit OT/ }),
      ).toBeNull();
    },
  );
});
