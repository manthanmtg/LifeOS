import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { routerMocks, navigationState } from "@/test/mocks/navigation";
import GlobalModuleSearch from "@/components/shell/GlobalModuleSearch";

describe("GlobalModuleSearch", () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({
      json: async () => ({ data: {} }),
    } as Response);
    navigationState.pathname = "/admin";
  });

  it("renders fuzzy-matched modules and clears the query", async () => {
    render(<GlobalModuleSearch />);

    const input = screen.getByLabelText(/search modules/i);

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith("/api/system"),
    );

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "fin" } });

    expect(
      screen.getByRole("option", { name: /Calculators/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("fin", { exact: false }).length).toBeGreaterThan(
      0,
    );

    fireEvent.click(screen.getByRole("button", { name: /clear search/i }));

    expect(input).toHaveValue("");
  });

  it("dismisses results on Escape and reopens them when typing", () => {
    render(<GlobalModuleSearch />);
    const input = screen.getByRole("combobox", { name: /search modules/i });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "todo" } });
    expect(input).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("todo");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "tasks" } });
    expect(input).toHaveAttribute("aria-expanded", "true");
  });

  it("closes results after the search field loses focus", async () => {
    render(<GlobalModuleSearch />);
    const input = screen.getByRole("combobox", { name: /search modules/i });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "todo" } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument(),
    );
    expect(input).toHaveValue("todo");
  });

  it("routes to the selected module on enter", async () => {
    render(<GlobalModuleSearch />);

    const input = screen.getByLabelText(/search modules/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "todo" } });
    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });

    expect(routerMocks.push).toHaveBeenCalledWith("/admin/todo");
  });

  it("selects the Tasks dashboard alias and navigates to Todo on Enter", async () => {
    render(<GlobalModuleSearch />);

    const input = screen.getByRole("combobox", { name: /search modules/i });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "Tasks" } });

    const selected = screen.getByRole("option", { selected: true });
    expect(selected).toHaveAttribute("href", "/admin/todo");
    expect(input).toHaveAttribute("aria-activedescendant", selected.id);
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    expect(routerMocks.push).toHaveBeenCalledWith("/admin/todo");
  });

  it("preserves the Precipitation search", async () => {
    render(<GlobalModuleSearch />);
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    const input = screen.getByRole("combobox", { name: /search modules/i });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "Precipitation" } });
    expect(screen.getByRole("option", { selected: true })).toHaveAttribute(
      "href",
      "/admin/rain-tracker",
    );
  });

  it("hides disabled modules from results", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce({
      json: async () => ({
        data: {
          moduleRegistry: {
            expenses: { enabled: false, isPublic: false },
          },
        },
      }),
    } as Response);

    render(<GlobalModuleSearch />);

    const input = screen.getByLabelText(/search modules/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "expenses" } });

    await waitFor(() => {
      expect(
        screen.queryByRole("link", { name: /^Expenses/i }),
      ).not.toBeInTheDocument();
    });
  });
});
