import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import CalculatorsAdminView from "../AdminView";
import { _resetSystemCache } from "@/hooks/useModuleSettings";

vi.unmock("framer-motion");

async function manage() {
  fireEvent.click(
    await screen.findByRole("button", { name: "Manage visibility" }),
  );
  const dialog = screen.getByRole("dialog");
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

describe("CalculatorsAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    _resetSystemCache();
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url.includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
  });

  it("renders the Calculators view", async () => {
    render(<CalculatorsAdminView />);
    expect(
      await screen.findByRole("heading", { name: "Calculators", level: 1 }),
    ).toBeVisible();
    expect(screen.getByText("28 of 28 visible")).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("filters controls without changing the public preview or exposing global bulk actions", async () => {
    render(<CalculatorsAdminView />);
    await manage();
    const picker = await screen.findByRole("combobox", {
      name: "Filter settings by category",
    });
    fireEvent.change(picker, { target: { value: "debt" } });
    expect(screen.queryByRole("button", { name: "Enable all" })).toBeNull();
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search calculator settings" }),
      { target: { value: "does-not-exist" } },
    );
    expect(screen.getByText("No matching calculators.")).toBeVisible();
    expect(
      screen.getByRole("button", { name: /open sip calculator/i }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("saves category and tool changes together without losing selections in a hidden category", async () => {
    render(<CalculatorsAdminView />);
    const panel = await manage();
    fireEvent.click(panel.getByRole("switch", { name: "SIP Calculator" }));
    fireEvent.click(
      panel.getByRole("switch", { name: "Loans & Debt category" }),
    );
    expect(panel.getByText("23 of 28 calculators visible")).toBeVisible();
    expect(panel.getByRole("switch", { name: "EMI Calculator" })).toBeChecked();
    expect(global.fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(panel.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("23 of 28 visible")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Open EMI Calculator" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Open SIP Calculator" }),
    ).toBeNull();
    expect(
      JSON.parse(vi.mocked(global.fetch).mock.calls[1][1]?.body as string),
    ).toMatchObject({
      calculatorsSettings: {
        enabledCategories: { debt: false },
        enabledCalculators: { sip: false, emi: true },
      },
    });
  });

  it("preserves the saved catalog if a bulk edit fails and is cancelled", async () => {
    render(<CalculatorsAdminView />);
    const panel = await manage();
    fireEvent.click(panel.getByText("Bulk actions"));
    const controls = within(panel.getByRole("group", { name: "Calculators" }));
    fireEvent.click(controls.getByRole("button", { name: "Disable all" }));
    expect(panel.getByText("0 of 28 calculators visible")).toBeVisible();
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(null, { status: 500 }),
    );
    fireEvent.click(panel.getByRole("button", { name: "Save changes" }));
    expect(await panel.findByRole("alert")).toHaveTextContent("Couldn’t save");
    fireEvent.click(panel.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("28 of 28 visible")).toBeVisible();
    expect(
      (await manage()).getByRole("switch", { name: "SIP Calculator" }),
    ).toBeChecked();
  });

  it("shows a skeleton while calculator settings load", () => {
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return new Promise(() => {});
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(<CalculatorsAdminView />);

    expect(screen.getByLabelText("Loading calculator settings")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Calculators" })).toBeNull();
  });

  it("labels the visibility dialog and category sections from their headings", async () => {
    render(<CalculatorsAdminView />);
    const panel = await manage();

    expect(
      screen.getByRole("dialog", { name: "Catalog visibility" }),
    ).toBeVisible();
    expect(panel.getByRole("region", { name: "Loans & Debt" })).toBeVisible();
    expect(
      panel.getByRole("button", { name: "Close visibility settings" }),
    ).toHaveClass("focus-visible:ring-accent");
    expect(panel.getByRole("switch", { name: "SIP Calculator" })).toHaveClass(
      "focus-visible:ring-accent",
    );
  });

  it("disables save when edits return to the initial visibility state", async () => {
    render(<CalculatorsAdminView />);
    const panel = await manage();
    const saveButton = panel.getByRole("button", { name: "Save changes" });
    const sipToggle = panel.getByRole("switch", { name: "SIP Calculator" });

    expect(saveButton).toBeDisabled();
    fireEvent.click(sipToggle);
    expect(saveButton).toBeEnabled();
    fireEvent.click(sipToggle);
    expect(saveButton).toBeDisabled();

    fireEvent.click(panel.getByText("Bulk actions"));
    const controls = within(panel.getByRole("group", { name: "Calculators" }));
    fireEvent.click(controls.getByRole("button", { name: "Enable all" }));
    expect(saveButton).toBeDisabled();
  });

  it("clears dialog search and category filters from the empty state", async () => {
    render(<CalculatorsAdminView />);
    const panel = await manage();

    const picker = panel.getByRole("combobox", {
      name: "Filter settings by category",
    });
    const search = panel.getByRole("searchbox", {
      name: "Search calculator settings",
    });

    fireEvent.change(picker, { target: { value: "debt" } });
    fireEvent.change(search, { target: { value: "does-not-exist" } });
    expect(panel.getByText("No matching calculators.")).toBeVisible();

    fireEvent.click(panel.getByRole("button", { name: "Clear filters" }));

    expect(picker).toHaveValue("all");
    expect(search).toHaveValue("");
    expect(panel.getByText("Bulk actions")).toBeVisible();
    expect(panel.getByRole("region", { name: "Loans & Debt" })).toBeVisible();
  });
});
