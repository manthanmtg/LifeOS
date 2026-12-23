import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { _resetSystemCache } from "@/hooks/useModuleSettings";
import RecurringExpensesAdminView from "../AdminView";

vi.mock("next/dynamic", async () => {
  const React = await import("react");

  return {
    default: (
      _loader: () => Promise<unknown>,
      options?: { loading?: () => React.ReactNode },
    ) => {
      const MockDynamic = ({ isOpen }: { isOpen: boolean }) => {
        const [loaded, setLoaded] = React.useState(false);

        React.useEffect(() => {
          setLoaded(true);
        }, []);

        if (!isOpen) return null;
        if (!loaded) return options?.loading?.() ?? null;

        return (
          <div role="dialog" aria-label="Recurring Expense Analytics">
            Analytics modal
          </div>
        );
      };

      return MockDynamic;
    },
  };
});

const mockResponse = (data: unknown): Promise<Response> =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve(data),
  } as Response);

describe("RecurringExpensesAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    _resetSystemCache();
    global.fetch = vi.fn().mockImplementation((url) => {
      const requestUrl = String(url);
      if (requestUrl === "/api/system") {
        return mockResponse({ data: {} });
      }
      if (requestUrl.includes("/api/content")) {
        return mockResponse({ data: [] });
      }
      return mockResponse({});
    });
  });

  it("exposes the sort name and selected filter as focus moves", async () => {
    vi.mocked(global.fetch).mockImplementation((url) => {
      if (String(url) === "/api/content?module_type=recurring_expense") {
        return mockResponse({
          data: [
            {
              _id: "overdue",
              payload: {
                name: "Overdue fixture",
                cost: 10,
                currency: "USD",
                billing_cycle: "monthly",
                next_renewal_date: "2020-01-01",
                category: "Other",
                is_active: true,
              },
            },
            {
              _id: "upcoming",
              payload: {
                name: "Upcoming fixture",
                cost: 20,
                currency: "USD",
                billing_cycle: "monthly",
                next_renewal_date: "2099-01-01",
                category: "Other",
                is_active: true,
              },
            },
          ],
        });
      }
      return mockResponse({ data: {} });
    });

    render(<RecurringExpensesAdminView />);
    expect(
      await screen.findByRole("article", { name: "Upcoming fixture" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Sort recurring expenses" }),
    ).toBeInTheDocument();

    const all = screen.getByRole("button", { name: "All", pressed: true });
    const overdue = screen.getByRole("button", {
      name: "Overdue",
      pressed: false,
    });
    const due = screen.getByRole("button", {
      name: "Due ≤ 7d",
      pressed: false,
    });
    const inactive = screen.getByRole("button", {
      name: "Inactive",
      pressed: false,
    });
    const filters = [all, overdue, due, inactive];
    expect(
      filters.filter(
        (button) => button.getAttribute("aria-pressed") === "true",
      ),
    ).toHaveLength(1);

    overdue.focus();
    fireEvent.click(overdue);
    expect(overdue).toHaveFocus();
    expect(overdue).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("article", { name: "Overdue fixture" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("article", { name: "Upcoming fixture" }),
    ).not.toBeInTheDocument();
    expect(
      filters.filter(
        (button) => button.getAttribute("aria-pressed") === "true",
      ),
    ).toHaveLength(1);

    due.focus();
    expect(due).toHaveFocus();
    expect(overdue).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(all);
    expect(all).toHaveAttribute("aria-pressed", "true");
    expect(
      filters.filter(
        (button) => button.getAttribute("aria-pressed") === "true",
      ),
    ).toHaveLength(1);
    expect(
      screen.getByRole("article", { name: "Overdue fixture" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("article", { name: "Upcoming fixture" }),
    ).toBeInTheDocument();
  });

  it("renders the Recurring Expenses view", async () => {
    render(<RecurringExpensesAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(screen.getByRole("heading", { name: /Recurring/i })).toBeDefined();
  });

  it("shows a retryable error instead of an empty state when expenses fail to load", async () => {
    let expenseLoadAttempts = 0;
    global.fetch = vi.fn().mockImplementation((url) => {
      const requestUrl = String(url);
      if (requestUrl === "/api/system") {
        return mockResponse({ data: {} });
      }

      if (requestUrl === "/api/content?module_type=recurring_expense") {
        expenseLoadAttempts += 1;

        if (expenseLoadAttempts === 1) {
          return Promise.resolve({
            ok: false,
            json: () => Promise.resolve({ error: "Service unavailable" }),
          });
        }

        return mockResponse({
          data: [
            {
              _id: "expense-1",
              payload: {
                name: "Netflix",
                cost: 500,
                currency: "INR",
                billing_cycle: "monthly",
                next_renewal_date: new Date().toISOString(),
                category: "Streaming",
                is_active: true,
                enable_reminders: true,
              },
            },
          ],
        });
      }

      return mockResponse({});
    });

    render(<RecurringExpensesAdminView />);

    expect(
      await screen.findByRole("alert", {
        name: /couldn't load your recurring expenses/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No recurring expenses tracked yet"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: /retry loading recurring expenses/i,
      }),
    );

    expect(
      await screen.findByRole("article", { name: "Netflix" }),
    ).toBeInTheDocument();
  });

  it("ignores a stale load failure after a newer sorted load succeeds", async () => {
    let resolveInitialLoad!: (response: Response) => void;
    const initialLoad = new Promise<Response>((resolve) => {
      resolveInitialLoad = resolve;
    });
    let expenseLoadAttempts = 0;

    global.fetch = vi.fn().mockImplementation((url) => {
      const requestUrl = String(url);
      if (requestUrl === "/api/system") {
        return mockResponse({
          data: {
            recurringExpenseSettings: { defaultSort: "name-asc" },
          },
        });
      }

      if (requestUrl === "/api/content?module_type=recurring_expense") {
        expenseLoadAttempts += 1;
        if (expenseLoadAttempts === 1) return initialLoad;

        return mockResponse({
          data: [
            {
              _id: "expense-1",
              payload: {
                name: "Netflix",
                cost: 500,
                currency: "INR",
                billing_cycle: "monthly",
                next_renewal_date: new Date().toISOString(),
                category: "Streaming",
                is_active: true,
                enable_reminders: true,
              },
            },
          ],
        });
      }

      return mockResponse({});
    });

    render(<RecurringExpensesAdminView />);

    expect(
      await screen.findByRole("article", { name: "Netflix" }),
    ).toBeInTheDocument();

    await act(async () => {
      resolveInitialLoad({
        ok: false,
        json: () => Promise.resolve({ error: "Service unavailable" }),
      } as Response);
      await initialLoad;
    });

    expect(
      screen.queryByRole("alert", {
        name: /couldn't load your recurring expenses/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("places the analytics icon immediately before settings", async () => {
    render(<RecurringExpensesAdminView />);

    const analyticsButton = await screen.findByRole("button", {
      name: "Open recurring expense analytics",
    });
    const settingsButton = screen.getByRole("button", {
      name: "Recurring expense settings",
    });

    expect(analyticsButton.compareDocumentPosition(settingsButton)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(analyticsButton).toHaveClass("h-11", "w-11");
    expect(settingsButton).toHaveClass("h-11", "w-11");
  });

  it("opens analytics without triggering another API request", async () => {
    vi.mocked(global.fetch).mockImplementation((url) => {
      const requestUrl = String(url);
      if (requestUrl === "/api/system") {
        return mockResponse({ data: {} });
      }
      if (requestUrl.includes("/api/content")) {
        return mockResponse({
          data: [
            {
              _id: "expense-1",
              payload: {
                name: "Netflix",
                cost: 500,
                currency: "INR",
                billing_cycle: "monthly",
                next_renewal_date: new Date().toISOString(),
                category: "Streaming",
                is_active: true,
                enable_reminders: true,
              },
            },
          ],
        });
      }
      return mockResponse({});
    });

    render(<RecurringExpensesAdminView />);

    const analyticsButton = await screen.findByRole("button", {
      name: "Open recurring expense analytics",
    });

    const fetchCountBeforeOpen = vi.mocked(global.fetch).mock.calls.length;
    fireEvent.click(analyticsButton);

    expect(
      await screen.findByRole("dialog", {
        name: "Recurring Expense Analytics",
      }),
    ).toBeInTheDocument();
    expect(vi.mocked(global.fetch).mock.calls.length).toBe(
      fetchCountBeforeOpen,
    );
  });

  it("provides keyboard-accessible expense actions with mobile tap targets", async () => {
    vi.mocked(global.fetch).mockImplementation((url) => {
      const requestUrl = String(url);
      if (requestUrl === "/api/system") {
        return mockResponse({ data: {} });
      }
      if (requestUrl.includes("/api/content")) {
        return mockResponse({
          data: [
            {
              _id: "expense-1",
              payload: {
                name: "Long recurring subscription name for mobile layout",
                cost: 12,
                currency: "USD",
                billing_cycle: "monthly",
                next_renewal_date: new Date().toISOString(),
                category: "Streaming",
                is_active: true,
                enable_reminders: true,
              },
            },
          ],
        });
      }
      return mockResponse({});
    });

    render(<RecurringExpensesAdminView />);

    const menu = await screen.findByRole("button", {
      name: /Actions for Long recurring/,
    });
    fireEvent.click(menu);
    const edit = screen.getByRole("button", { name: "Edit expense" });
    expect(edit).toHaveClass("min-h-11");
    fireEvent.keyDown(edit, { key: "Escape" });
    expect(menu).toHaveFocus();
    expect(menu).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(menu);
    fireEvent.click(screen.getByRole("button", { name: "Edit expense" }));
    expect(screen.getByLabelText("Name")).toHaveValue(
      "Long recurring subscription name for mobile layout",
    );
  });

  it("separates currencies, filters by category and shows muted dates without renewal alerts", async () => {
    const data = [
      ["Premium", "Insurance", "INR", 1200, "quarterly", "2020-01-01"],
      [
        "Rent",
        "Housing",
        "INR",
        600,
        "monthly",
        new Date(Date.now() + 86400000).toISOString(),
      ],
      ["Streaming", "Media", "USD", 30, "monthly", "2099-01-02"],
    ].map(
      (
        [name, category, currency, cost, billing_cycle, next_renewal_date],
        i,
      ) => ({
        _id: String(i),
        payload: {
          name,
          category,
          currency,
          cost,
          billing_cycle,
          next_renewal_date,
          is_active: true,
          enable_reminders: false,
        },
      }),
    );
    vi.mocked(fetch).mockImplementation((url) =>
      mockResponse({
        data: String(url).includes("/api/content")
          ? data
          : { recurringExpenseSettings: { defaultCurrency: "INR" } },
      }),
    );
    render(<RecurringExpensesAdminView />);
    const summary = within(
      await screen.findByRole("region", { name: "Recurring totals" }),
    );
    expect(await summary.findByText("₹1,000")).toBeInTheDocument();
    const premium = within(screen.getByRole("article", { name: "Premium" }));
    expect(premium.queryByText("Overdue")).toBeNull();
    expect(premium.getByText("1 Jan 2020")).not.toHaveClass("bg-danger/15");
    expect(premium.getByLabelText("Reminders off")).toBeInTheDocument();
    expect(premium.getByText("₹400")).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("region", { name: "Upcoming payments" }),
      ).queryByText("Rent"),
    ).toBeNull();
    fireEvent.click(summary.getByRole("button", { name: "Yearly" }));
    expect(premium.getByText("₹4,800")).toBeInTheDocument();
    const overdue = screen.getByRole("button", { name: "Overdue" });
    expect(overdue).toHaveTextContent(/^Overdue$/);
    fireEvent.click(overdue);
    expect(screen.queryByRole("article")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Due ≤ 7d" }));
    expect(screen.queryByRole("article")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.click(
      summary.getByRole("button", { name: /Filter by Insurance/ }),
    );
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.change(summary.getByLabelText("Summary currency"), {
      target: { value: "USD" },
    });
    expect(summary.getByText("$360")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Grid view" }));
    expect(screen.getByRole("button", { name: "Grid view" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(
          ([url, options]) =>
            String(url).includes("/api/content/") && options?.method === "PUT",
        ),
    ).toBe(false);
  });

  it("shows renewal notification offsets when notify is enabled", async () => {
    render(<RecurringExpensesAdminView />);

    await waitFor(() => {
      expect(screen.queryByText(/Loading/i)).toBeNull();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /add recurring expense/i }),
    );

    expect(
      screen.getByRole("checkbox", { name: "Notify of renewal" }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "1 day before" }),
    ).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText(/custom day offset/i), {
      target: { value: "9" },
    });
    expect(screen.getByRole("button", { name: "Add expense" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Add reminder" }));
    const custom = screen.getByRole("checkbox", { name: "9 days before" });
    expect(custom).toBeChecked();
    fireEvent.click(custom);
    expect(
      screen.queryByRole("checkbox", { name: "9 days before" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "1 day before" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a reminder day",
    );
    expect(screen.getByRole("button", { name: "Add expense" })).toBeDisabled();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Notify of renewal" }),
    );
    expect(screen.getByRole("button", { name: "Add expense" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Custom" })).toBeNull();
  });

  it("keeps default reminder days editable independently of the switch for new items", async () => {
    render(<RecurringExpensesAdminView />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Recurring expense settings" }),
    );
    expect(
      screen.queryByRole("checkbox", { name: "Notify of renewal" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Enable reminders for new items by default",
      }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Renewal day" }));
    const writes = vi
      .mocked(fetch)
      .mock.calls.filter(
        ([url, init]) => url === "/api/system" && init?.method === "PUT",
      );
    expect(
      JSON.parse(String(writes.at(-1)?.[1]?.body)).recurringExpenseSettings,
    ).toMatchObject({
      enableReminders: false,
      defaultNotificationOffsetsDays: [0, 1],
    });
  });

  it("guards duplicate categories, exposes remove labels, and clamps renewal warning days", async () => {
    render(<RecurringExpensesAdminView />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Recurring expense settings" }),
    );

    const input = screen.getByLabelText("Categories");
    const addButton = screen.getByRole("button", { name: "Add" });

    fireEvent.change(input, { target: { value: "  streaming  " } });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Category already exists.",
    );
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(addButton).toBeDisabled();
    fireEvent.keyDown(input, { key: "Enter" });

    expect(
      vi
        .mocked(global.fetch)
        .mock.calls.filter(
          ([url, options]) =>
            String(url) === "/api/system" && options?.method === "PUT",
        ),
    ).toHaveLength(0);

    fireEvent.change(input, { target: { value: "  Travel  " } });
    expect(addButton).toBeEnabled();
    fireEvent.click(addButton);
    expect(
      screen.getByRole("button", { name: "Remove Travel category" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Remove Travel category" }),
    );
    expect(
      screen.queryByRole("button", { name: "Remove Travel category" }),
    ).toBeNull();

    const warningInput = screen.getByLabelText("Renewal Warning (days)");
    fireEvent.change(warningInput, { target: { value: "99" } });
    expect(warningInput).toHaveValue(30);
    fireEvent.change(warningInput, { target: { value: "-5" } });
    expect(warningInput).toHaveValue(1);
  });
});
