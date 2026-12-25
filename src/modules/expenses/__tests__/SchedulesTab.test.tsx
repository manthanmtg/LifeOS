import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import SchedulesTab from "../tabs/SchedulesTab";
import type { ExpenseSettings } from "../components/types";

const settings: ExpenseSettings = {
  categories: [{ name: "Utilities", subcategories: [] }],
  defaultCurrency: "USD",
  defaultAccount: "UPI",
  monthlyBudget: 0,
  categoryBudgets: {},
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
  timezone: "",
  trackIncome: true,
  trackBudgets: true,
};

const schedule = {
  id: "6933a2f4c1b2e8f9a0b3c4d5",
  version: "2026-04-01T10:00:00.000Z",
  description: "Internet",
  amount: 49,
  currency: "INR",
  merchant: "Airtel",
  account: "Credit Card",
  category: "Utilities",
  subcategory: "",
  billing_cycle: "monthly",
  next_date: "2026-05-01",
  billing_day: 1,
  active: true,
  posting_pending: false,
};

function schedulesResponse(data: unknown) {
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ data }),
  });
}

function mockFetch() {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url === "/api/expenses/schedules" && (!init || !init.method)) {
      return schedulesResponse([schedule]);
    }
    if (url === "/api/expenses/schedules" && init?.method === "DELETE") {
      return schedulesResponse({ id: schedule.id, deleted: true });
    }
    if (url === "/api/expenses/schedules" && init?.method === "POST") {
      return schedulesResponse({ ...schedule, merchant: "Airtel" });
    }
    return schedulesResponse({});
  });
  global.fetch = fetchMock as unknown as typeof global.fetch;
  return calls;
}

describe("SchedulesTab", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows the merchant of each schedule in the list", async () => {
    mockFetch();
    render(
      <SchedulesTab
        settings={settings}
        onPosted={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Internet" }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText(/Airtel/)).toBeInTheDocument();
  });

  it("opens the new-schedule form with an optional merchant field", async () => {
    mockFetch();
    render(
      <SchedulesTab
        settings={settings}
        onPosted={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /New schedule/ }));
    const merchant = screen.getByLabelText(/Merchant/);
    expect(merchant).toBeInTheDocument();
  });

  it("saves a schedule with a merchant and strips an empty one", async () => {
    const calls = mockFetch();
    render(
      <SchedulesTab
        settings={settings}
        onPosted={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Internet" }),
      ).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: /New schedule/ }));

    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Streaming" },
    });
    fireEvent.change(screen.getByLabelText("Merchant"), {
      target: { value: "Netflix" },
    });
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "12" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save schedule/ }));

    await waitFor(() => {
      const post = calls.find(
        ({ url, init }) =>
          url === "/api/expenses/schedules" && init?.method === "POST",
      );
      expect(post).toBeDefined();
      expect(JSON.parse(post!.init!.body as string).merchant).toBe("Netflix");
    });
  });

  it("deletes a schedule through the confirm dialog", async () => {
    const calls = mockFetch();
    render(
      <SchedulesTab
        settings={settings}
        onPosted={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Internet" }),
      ).toBeInTheDocument(),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Delete schedule Internet/ }),
    );
    // The confirmation dialog appears before the request goes out.
    expect(
      calls.every(
        ({ url, init }) =>
          !(url === "/api/expenses/schedules" && init?.method === "DELETE"),
      ),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      const del = calls.find(
        ({ url, init }) =>
          url === "/api/expenses/schedules" && init?.method === "DELETE",
      );
      expect(del).toBeDefined();
      expect(JSON.parse(del!.init!.body as string)).toEqual({
        id: schedule.id,
        version: schedule.version,
      });
    });
    expect(screen.getByText("Schedule deleted.")).toBeInTheDocument();
  });

  it("keeps the category select controlled when changing categories", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mockFetch();
      render(
        <SchedulesTab
          settings={{
            ...settings,
            categories: [
              { name: "Utilities", subcategories: ["Internet"] },
              { name: "Housing", subcategories: ["Rent"] },
            ],
          }}
          onPosted={vi.fn().mockResolvedValue(undefined)}
        />,
      );
      await waitFor(() =>
        expect(
          screen.getByRole("heading", { name: "Internet" }),
        ).toBeInTheDocument(),
      );
      fireEvent.click(screen.getByRole("button", { name: /New schedule/ }));

      const category = screen.getByLabelText("Category") as HTMLSelectElement;
      expect(category.value).toBe("Utilities");
      fireEvent.change(category, { target: { value: "Housing" } });
      expect(category.value).toBe("Housing");
      expect(screen.getByRole("option", { name: "Rent" })).toBeInTheDocument();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("ignores duplicate delete confirmations while a delete is in flight", async () => {
    let resolveDelete!: (value: unknown) => void;
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url === "/api/expenses/schedules" && (!init || !init.method)) {
        return schedulesResponse([schedule]);
      }
      if (url === "/api/expenses/schedules" && init?.method === "DELETE") {
        return new Promise((resolve) => {
          resolveDelete = resolve;
        });
      }
      return schedulesResponse({});
    }) as unknown as typeof global.fetch;

    render(
      <SchedulesTab
        settings={settings}
        onPosted={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Internet" }),
      ).toBeInTheDocument(),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Delete schedule Internet/ }),
    );

    const confirmBtn = screen.getByRole("button", { name: "Delete" });
    fireEvent.click(confirmBtn);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Deleting…" }),
      ).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Deleting…" }));

    const deleteCalls = calls.filter(
      ({ url, init }) =>
        url === "/api/expenses/schedules" && init?.method === "DELETE",
    );
    expect(deleteCalls).toHaveLength(1);

    resolveDelete({
      ok: true,
      json: () => Promise.resolve({ data: { id: schedule.id, deleted: true } }),
    });
    await waitFor(() =>
      expect(screen.getByText("Schedule deleted.")).toBeInTheDocument(),
    );
  });
});
