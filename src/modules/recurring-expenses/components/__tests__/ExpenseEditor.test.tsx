import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ExpenseEditor from "../ExpenseEditor";
import { RECURRING_EXPENSE_SETTINGS_DEFAULTS as settings } from "../../config";

// The global motion mock remounts the dialog on each keystroke.
vi.unmock("framer-motion");

const original = {
  name: "Health Insurance",
  cost: 9000,
  currency: "INR",
  billing_cycle: "yearly" as const,
  category: "Legacy category",
  next_renewal_date: "2027-01-01T00:00:00.000Z",
  is_active: true,
  enable_reminders: true,
  notes: "Keep this",
  order: 4,
  auto_post: true,
  notifications: {
    enabled: true,
    rules: [
      {
        event: "renewal",
        channel_ids: ["64f0f0f0f0f0f0f0f0f0f0f4"],
        offsets_days: [2, 9],
      },
    ],
  },
};

it("previews costs and calendar dates and keeps existing metadata on edit", async () => {
  const save = vi.fn();
  render(
    <ExpenseEditor
      original={original}
      settings={settings}
      onSave={save}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByLabelText("Name")).toHaveFocus();
  const summary = within(screen.getByLabelText("Estimated cost and renewal"));
  expect(summary.getByText("₹750")).toBeInTheDocument();
  expect(summary.getByText("₹9,000")).toBeInTheDocument();
  expect(screen.getByText(/23 Dec 2026 · 30 Dec 2026/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Billing cycle" }), {
    target: { value: "quarterly" },
  });
  expect(summary.getByText("₹3,000")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "9 days before" }));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith({
      ...original,
      billing_cycle: "quarterly",
      notifications: {
        enabled: true,
        rules: [
          {
            event: "renewal",
            channel_ids: ["64f0f0f0f0f0f0f0f0f0f0f4"],
            offsets_days: [2],
          },
        ],
      },
    }),
  );
});

it("keeps an inherited renewal schedule on unrelated edits", () => {
  const save = vi.fn();
  render(
    <ExpenseEditor
      original={{ ...original, notifications: undefined }}
      settings={{ ...settings, defaultNotificationOffsetsDays: [4] }}
      onSave={save}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByRole("checkbox", { name: "4 days before" })).toBeChecked();
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Insurance" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(save).toHaveBeenCalledOnce();
  expect(save.mock.calls[0][0].notifications).toBeUndefined();
});

it("keeps new expenses on the default schedule until a day is customized", () => {
  const save = vi.fn();
  const props = { settings, onSave: save, onClose: vi.fn() };
  const { rerender } = render(<ExpenseEditor {...props} />);
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Cloud" },
  });
  fireEvent.change(screen.getByLabelText("Cost"), { target: { value: "5" } });
  rerender(
    <ExpenseEditor
      {...props}
      settings={{ ...settings, defaultNotificationOffsetsDays: [4] }}
    />,
  );
  expect(screen.getByRole("checkbox", { name: "4 days before" })).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  expect(save).toHaveBeenCalledOnce();
  expect(save.mock.calls[0][0].notifications).toBeUndefined();
});

it("can restore the default days and channels after a custom rule", () => {
  const save = vi.fn();
  render(
    <ExpenseEditor
      original={original}
      settings={settings}
      onSave={save}
      onClose={vi.fn()}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", {
      name: "Use default days and all module channels",
    }),
  );
  expect(screen.getByRole("checkbox", { name: "1 day before" })).toBeChecked();
  expect(screen.queryByText(/1 selected/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(save).toHaveBeenCalledOnce();
  expect(save.mock.calls[0][0].notifications).toBeUndefined();
  expect(save.mock.calls[0][0].enable_reminders).toBe(true);
});

it("keeps the draft on a failed save and retries with explicit muted preferences", async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error("Save failed"))
    .mockResolvedValueOnce(undefined);
  render(<ExpenseEditor settings={settings} onSave={save} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Cloud" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Cost" }), {
    target: { value: "5.25" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Notify of renewal" }));
  const add = screen.getByRole("button", { name: "Add expense" });
  fireEvent.click(add);
  expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
  expect(screen.getByLabelText("Name")).toHaveValue("Cloud");
  fireEvent.click(add);
  expect(save).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({
      name: "Cloud",
      cost: 5.25,
      currency: settings.defaultCurrency,
      enable_reminders: false,
      notifications: { enabled: false, rules: [] },
    }),
  );
});
