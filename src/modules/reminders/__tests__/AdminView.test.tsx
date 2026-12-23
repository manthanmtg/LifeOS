import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ReminderSchema } from "@/lib/schemas";
import { navigationState } from "@/test/mocks/navigation";
import AdminView from "../AdminView";
import Editor from "../Editor";
import { timeLabel } from "../schedule";

// Keep form controls mounted across updates despite the global motion stub.
vi.mock("@/components/ui/Dialog", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));
afterEach(() => {
  vi.unstubAllGlobals();
});

const date = new Date("2026-12-23T09:00");
const initial = ReminderSchema.parse({
  title: "Call home",
  due_at: date.toISOString(),
  notify: true,
  repeat: "weekly",
});
const channelId = "1234567890abcdef12345678";

it("saves custom alerts and channels independently of weekly recurrence", async () => {
  const onSave = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        data: {
          global_enabled: true,
          module_enabled: true,
          channels: [
            {
              id: channelId,
              name: "Phone",
              adapter_type: "telegram",
              enabled: true,
            },
          ],
        },
      }),
    ),
  );
  render(
    <Editor
      initial={initial}
      date={date}
      busy={false}
      error=""
      onClose={vi.fn()}
      onSave={onSave}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "10 min before" }));
  fireEvent.click(screen.getByRole("button", { name: "Custom" }));
  fireEvent.change(screen.getByLabelText("Custom minutes before"), {
    target: { value: "43" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  fireEvent.change(screen.getByLabelText("Keep reminding me until done"), {
    target: { value: "custom" },
  });
  fireEvent.change(screen.getByLabelText("Minutes between alerts"), {
    target: { value: "7" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Delivery channels/ }));
  fireEvent.click(await screen.findByLabelText(/Phone/));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(onSave).toHaveBeenCalledWith({
    ...initial,
    alert_offsets_minutes: [0, 10, 43],
    repeat_alert_minutes: 7,
    channel_ids: [channelId],
  });
});

it("requires at least one alert and supports advance only", async () => {
  const onSave = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
  );
  render(
    <Editor
      initial={initial}
      date={date}
      busy={false}
      error=""
      onClose={vi.fn()}
      onSave={onSave}
    />,
  );
  expect(await screen.findByText(/Could not load channels/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "At due time" }));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Choose at least one alert time",
  );
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "10 min before" }));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ alert_offsets_minutes: [10] }),
  );
});

it("previews a preset and saves a pending lead time in hours without changing recurrence", async () => {
  const onSave = vi.fn();
  const fetch = vi.fn().mockResolvedValue(
    Response.json({
      data: {
        global_enabled: true,
        module_enabled: true,
        inbox: true,
        channels: [],
      },
    }),
  );
  vi.stubGlobal("fetch", fetch);
  render(
    <Editor
      date={date}
      busy={false}
      error=""
      onClose={vi.fn()}
      onSave={onSave}
    />,
  );
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Call home" },
  });
  fireEvent.click(screen.getByLabelText("Daily"));
  fireEvent.click(
    screen.getByRole("button", { name: "10 min before and at due time" }),
  );
  expect(
    screen.getByRole("checkbox", { name: "Reminder alerts" }),
  ).toBeChecked();
  expect(await screen.findByText("Will send to Inbox.")).toBeVisible();
  const advance = screen.getByRole("button", { name: "10 min before" });
  expect(advance).toHaveAttribute("aria-pressed", "true");
  expect(advance).toHaveAccessibleDescription(
    timeLabel(new Date(+date - 600000)),
  );
  fireEvent.change(screen.getByLabelText("Time"), {
    target: { value: "10:30" },
  });
  expect(advance).toHaveTextContent(timeLabel(new Date("2026-12-23T10:20")));
  fireEvent.click(screen.getByRole("button", { name: "Custom" }));
  fireEvent.change(screen.getByLabelText("Lead time unit"), {
    target: { value: "60" },
  });
  fireEvent.change(screen.getByLabelText("Custom hours before"), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add reminder" }));
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({
      title: "Call home",
      due_at: new Date("2026-12-23T10:30").toISOString(),
      repeat: "daily",
      notify: true,
      alert_offsets_minutes: [0, 10, 120],
    }),
  );
});

it("shows only the linked reminder with completion and snooze actions", async () => {
  navigationState.searchParams = new URLSearchParams({ reminder: "linked" });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        data: [
          {
            _id: "linked",
            payload: {
              ...initial,
              alert_offsets_minutes: [10],
              repeat_alert_minutes: 5,
            },
          },
          { _id: "other", payload: { ...initial, title: "Unrelated" } },
        ],
      }),
    ),
  );
  render(<AdminView />);
  expect(
    await screen.findByRole("button", { name: "Complete Call home" }),
  ).toBeVisible();
  expect(
    screen.getByText("10 min before · Every 5 min until done"),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Complete Unrelated" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Actions for Call home" }),
  );
  expect(screen.getByRole("button", { name: "Snooze 10 min" })).toBeVisible();
});

it("refreshes the reminder list after an inbox action", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ data: [{ _id: "changed", payload: initial }] }),
    )
    .mockResolvedValueOnce(Response.json({ data: [] }));
  vi.stubGlobal("fetch", fetch);
  render(<AdminView />);
  await screen.findByRole("button", { name: "Complete Call home" });
  act(() => {
    window.dispatchEvent(new Event("lifeos-reminders-changed"));
  });
  expect(await screen.findByText("Your schedule is clear")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
});
