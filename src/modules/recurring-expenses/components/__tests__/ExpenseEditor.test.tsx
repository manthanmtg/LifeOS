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
