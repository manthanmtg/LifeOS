import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { _resetSystemCache } from "@/hooks/useModuleSettings";
import ExpenseAdminView from "../AdminView";
import { navigationState } from "@/test/mocks/navigation";

// Resolve next/dynamic loaders directly via React.lazy. Next's own lazy
// machinery is timing-sensitive in jsdom and can leave a tab stuck on its
// loading placeholder under full-suite load, flaking the settings test.
vi.mock("next/dynamic", async () => {
  const React = await import("react");

  return {
    default: (
      _loader: () => Promise<{ default: React.ComponentType<unknown> }>,
      options?: { loading?: () => React.ReactNode },
    ) => {
      const Lazy = React.lazy(async () => await _loader());

      const MockDynamic = (props: Record<string, unknown>) => (
        <React.Suspense fallback={options?.loading?.() ?? null}>
          <Lazy {...props} />
        </React.Suspense>
      );

      return MockDynamic;
    },
  };
});

describe("ExpenseAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.history.replaceState(null, "", "/admin/expenses?source=preview");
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

  it.each([0, 2])(
    "refreshes only when auto-post creates entries (%i created)",
    async (created) => {
      const calls: string[] = [];
      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        calls.push(url);
        const data =
          url === "/api/expenses/auto-post"
            ? { created, skipped: 1 }
            : url === "/api/system"
              ? {}
              : [];
        return { ok: true, json: async () => ({ data }) };
      });
      render(<ExpenseAdminView />);
      await waitFor(() => expect(calls).toContain("/api/expenses/schedules"));
      const reads = calls.filter(
        (url) => url === "/api/content?module_type=expense",
      );
      expect(reads).toHaveLength(created > 0 ? 2 : 1);
      expect(
        calls.filter((url) => url === "/api/expenses/auto-post"),
      ).toHaveLength(1);
    },
  );

  it("renders the Expense Tracker view", async () => {
    render(<ExpenseAdminView />);
    await waitFor(() => {
      expect(screen.queryByText(/Loading/i)).toBeNull();
    });
    expect(screen.getByRole("heading", { name: /^Expenses$/i })).toBeDefined();
  });

  it("shows a retryable error when expenses fail to load", async () => {
    let expenseLoadAttempts = 0;
    let resolveRetryLoad!: (value: {
      ok: boolean;
      json: () => Promise<unknown>;
    }) => void;
    const retryLoad = new Promise<{
      ok: boolean;
      json: () => Promise<unknown>;
    }>((resolve) => {
      resolveRetryLoad = resolve;
    });

    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url === "/api/content?module_type=expense") {
        expenseLoadAttempts += 1;
        if (expenseLoadAttempts === 1) {
          return Promise.resolve({
            ok: false,
            json: () => Promise.resolve({ error: "Service unavailable" }),
          });
        }
        return retryLoad;
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(<ExpenseAdminView />);

    expect(
      await screen.findByRole("alert", {
        name: /couldn't load your expenses/i,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Net Flow")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /retry loading expenses/i }),
    );

    expect(
      screen.getByRole("alert", { name: /couldn't load your expenses/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retrying/i })).toBeDisabled();

    await act(async () => {
      resolveRetryLoad({
        ok: true,
        json: () =>
          Promise.resolve({
            data: [
              {
                _id: "expense-1",
                payload: {
                  amount: 500,
                  currency: "INR",
                  description: "Groceries",
                  category: "Food",
                  date: new Date().toISOString(),
                  type: "expense",
                  is_recurring: false,
                },
              },
            ],
          }),
      });
      await retryLoad;
    });

    await waitFor(() => {
      expect(expenseLoadAttempts).toBe(2);
      expect(screen.getByText("Groceries")).toBeInTheDocument();
      expect(
        screen.queryByRole("alert", { name: /couldn't load your expenses/i }),
      ).not.toBeInTheDocument();
    });
  });

  it("keeps settings available when expenses fail to load", async () => {
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url === "/api/content?module_type=expense") {
        return Promise.resolve({
          ok: false,
          json: () => Promise.resolve({ error: "Service unavailable" }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    const { rerender } = render(<ExpenseAdminView />);

    await screen.findByRole("alert", {
      name: /couldn't load your expenses/i,
    });

    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    navigationState.searchParams = new URLSearchParams(window.location.search);
    expect(navigationState.searchParams.get("tab")).toBe("settings");
    expect(navigationState.searchParams.get("source")).toBe("preview");
    rerender(<ExpenseAdminView />);

    expect(
      await screen.findByRole("tabpanel", { name: "Settings" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Categories/i }),
      ).toBeInTheDocument();
    });
  });
});
