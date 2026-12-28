import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import MaintenanceAdminView from "../AdminView";

// Keep the dialog mounted across save attempts so native form state is realistic.
vi.unmock("framer-motion");

describe("MaintenanceAdminView", () => {
  const sampleTask = {
    _id: "task-1",
    payload: {
      name: "Replace AC filter",
      description: "Quarterly HVAC upkeep",
      category: "hvac",
      service_type: "self",
      frequency_months: 3,
      last_completed: "2026-04-01T00:00:00.000Z",
      next_due: "2026-07-01T00:00:00.000Z",
      currency: "INR",
      priority: "medium",
      status: "upcoming",
      is_recurring: true,
      reminder_enabled: true,
      history: [],
      tags: ["seasonal"],
      notes: "",
    },
    created_at: "2026-04-01T00:00:00.000Z",
    updated_at: "2026-04-01T00:00:00.000Z",
  };

  beforeEach(() => {
    vi.resetAllMocks();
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

  it("renders the Maintenance Log view", async () => {
    render(React.createElement(MaintenanceAdminView));
    await waitFor(() => {
      expect(screen.queryByText(/Loading/i)).toBeNull();
    });
    expect(screen.getByText(/Maintenance Log/i)).toBeDefined();
  });

  it("distinguishes a task reminder from paused maintenance delivery", async () => {
    vi.mocked(fetch).mockImplementation(async (url) =>
      String(url).includes("/api/content")
        ? Response.json({ data: [sampleTask] })
        : Response.json({
            data: { module_enabled: false, global_enabled: true, channels: [] },
          }),
    );
    render(<MaintenanceAdminView />);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Details for Replace AC filter",
      }),
    );
    expect(screen.getByText("Task reminder")).toBeInTheDocument();
    expect(screen.getByText("Enabled for this task")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delivery channels" }));
    expect(
      await screen.findByText(/Maintenance delivery is paused/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Manage delivery settings" }),
    ).toHaveAttribute("href", "/admin/settings?tab=notifications");
  });

  it("clears filters from an empty filtered result", async () => {
    vi.mocked(global.fetch).mockImplementation((url) => {
      if (String(url).includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [sampleTask] }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: {} }),
      } as Response);
    });

    render(React.createElement(MaintenanceAdminView));

    expect(await screen.findByText("Replace AC filter")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Search tasks..."), {
      target: { value: "water heater" },
    });

    expect(screen.getByText("No tasks match your filters")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /clear filters/i }));

    expect(screen.getByText("Replace AC filter")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search tasks...")).toHaveValue("");
  });

  it("shows active category and priority filter counts on the filters toggle", async () => {
    vi.mocked(global.fetch).mockImplementation((url) => {
      if (String(url).includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [sampleTask] }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: {} }),
      } as Response);
    });

    render(React.createElement(MaintenanceAdminView));
    expect(await screen.findByText("Replace AC filter")).toBeInTheDocument();

    const filtersButton = screen.getByRole("button", { name: /^Filters$/ });
    fireEvent.click(filtersButton);

    fireEvent.change(screen.getByLabelText("Filter category"), {
      target: { value: "hvac" },
    });
    expect(
      screen.getByRole("button", { name: "Filters · 1" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter priority"), {
      target: { value: "medium" },
    });
    const updatedButton = screen.getByRole("button", { name: "Filters · 2" });
    expect(updatedButton).toBeInTheDocument();
    expect(
      updatedButton.querySelector('span[aria-hidden="true"]'),
    ).toHaveTextContent("2");

    fireEvent.click(screen.getByRole("button", { name: /clear filters/i }));
    const resetButton = screen.getByRole("button", { name: /^Filters$/ });
    expect(resetButton.querySelector('span[aria-hidden="true"]')).toBeNull();
  });

  it("shows a retryable error instead of an empty state when loading fails", async () => {
    let attempts = 0;
    vi.mocked(global.fetch).mockImplementation((url) => {
      if (String(url).includes("/api/content")) {
        attempts += 1;
        if (attempts === 1) {
          return Promise.resolve({
            ok: false,
            json: () =>
              Promise.resolve({ error: "Service temporarily unavailable" }),
          } as Response);
        }

        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [sampleTask] }),
        } as Response);
      }

      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: {} }),
      } as Response);
    });

    render(React.createElement(MaintenanceAdminView));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn't load your maintenance tasks/i,
    );
    expect(
      screen.queryByText("No maintenance tasks yet"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /retry loading maintenance tasks/i }),
    );

    expect(await screen.findByText("Replace AC filter")).toBeInTheDocument();
  });
  it("retains a failed service draft and retries without duplicating history or reloading the collection", async () => {
    let writes = 0;
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        writes++;
        return writes === 1
          ? { ok: false, json: async () => ({ error: "Try again later" }) }
          : { ok: true, json: async () => ({ data: { success: true } }) };
      }
      return {
        ok: true,
        json: async () => ({
          data: [
            {
              ...sampleTask,
              payload: {
                ...sampleTask.payload,
                last_completed: undefined,
                is_recurring: false,
              },
            },
          ],
        }),
      };
    });
    vi.stubGlobal("fetch", fetcher);
    render(<MaintenanceAdminView />);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Log completion for Replace AC filter",
      }),
    );
    fireEvent.change(screen.getByLabelText("Vendor"), {
      target: { value: "Northwind" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save service" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Try again later",
    );
    expect(screen.getByLabelText("Vendor")).toHaveValue("Northwind");
    fireEvent.click(screen.getByRole("button", { name: "Save service" }));
    expect(await screen.findByText("Service logged")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Log completion for Replace AC filter",
      }),
    ).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole("button", { name: "Service log" }));
    expect(screen.getAllByText("Northwind")).toHaveLength(1);
  });

  it("groups view toggles, links the filter panel, and announces result counts", async () => {
    vi.mocked(global.fetch).mockImplementation((url) => {
      if (String(url).includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [sampleTask] }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: {} }),
      } as Response);
    });

    render(<MaintenanceAdminView />);
    expect(await screen.findByText("Replace AC filter")).toBeInTheDocument();

    const viewGroup = screen.getByRole("group", { name: "Maintenance view" });
    expect(
      viewGroup.querySelector('button[aria-pressed="true"]'),
    ).toHaveTextContent(/Tasks/);

    const filtersButton = screen.getByRole("button", { name: /^Filters$/ });
    expect(filtersButton).toHaveAttribute("aria-expanded", "false");
    expect(filtersButton).not.toHaveAttribute("aria-controls");

    fireEvent.click(filtersButton);
    expect(filtersButton).toHaveAttribute("aria-expanded", "true");
    expect(filtersButton).toHaveAttribute(
      "aria-controls",
      "maintenance-filters-panel",
    );
    expect(
      document.getElementById("maintenance-filters-panel"),
    ).toContainElement(screen.getByLabelText("Filter category"));

    fireEvent.change(screen.getByLabelText("Search tasks"), {
      target: { value: "water heater" },
    });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("0 matching tasks");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-atomic", "true");

    fireEvent.click(screen.getByRole("button", { name: "Service log" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "0 services logged this month",
    );
  });
});
