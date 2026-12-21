import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import CalculatorsAdminView from "../AdminView";
import { _resetSystemCache } from "@/hooks/useModuleSettings";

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
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(screen.getByText(/Calculators Module/i)).toBeDefined();
  });

  it("filters controls without changing the public preview or exposing global bulk actions", async () => {
    render(<CalculatorsAdminView />);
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
    expect(screen.getByRole("link", { name: /preview/i })).toHaveAttribute(
      "href",
      "#calculator-preview",
    );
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
    expect(screen.queryByText(/Calculators Module/i)).toBeNull();
  });
});
