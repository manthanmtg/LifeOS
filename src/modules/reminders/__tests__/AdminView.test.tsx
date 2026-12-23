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

async function editAlerts(changes: Partial<typeof initial> = {}) {
  const onSave = vi.fn();
  const reminder = { ...initial, ...changes };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        data: {
          global_enabled: true,
          module_enabled: true,
          inbox: true,
          channels: [],
        },
      }),
    ),
  );
  render(
    <Editor
      initial={reminder}
      date={new Date(reminder.due_at)}
      busy={false}
      error=""
      onClose={vi.fn()}
      onSave={onSave}
    />,
  );
  await screen.findByText("Will send to Inbox.");
  const save = () =>
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  return { reminder, save, onSave };
}

it("edits recurrence and follow-ups separately and preserves snooze until the due time changes", async () => {
  const { reminder, save, onSave } = await editAlerts({
    due_at: new Date("2032-02-03T12:15:32.500").toISOString(),
    original_due_at: new Date("2032-02-03T09:00").toISOString(),
    alert_offsets_minutes: [0, 10],
    repeat_alert_minutes: 7,
    channel_ids: [channelId],
  });
  expect(screen.getByText(/Snoozed until/)).toBeVisible();
  expect(screen.getByLabelText("Minutes between alerts")).toHaveValue(7);
  fireEvent.click(screen.getByLabelText("Never"));
  save();
  expect(onSave).toHaveBeenLastCalledWith({ ...reminder, repeat: "none" });
  fireEvent.click(screen.getByLabelText("Weekly"));
  fireEvent.change(screen.getByLabelText("Keep reminding me until done"), {
    target: { value: "" },
  });
  save();
  expect(onSave).toHaveBeenLastCalledWith({
    ...reminder,
    repeat_alert_minutes: undefined,
  });
  fireEvent.change(screen.getByLabelText("Time"), {
    target: { value: "11:00" },
  });
  expect(screen.queryByText(/Snoozed until/)).toBeNull();
  save();
  expect(onSave).toHaveBeenLastCalledWith({
    ...reminder,
    repeat_alert_minutes: undefined,
    original_due_at: null,
    due_at: new Date("2032-02-03T11:00").toISOString(),
  });
});

it("maps every follow-up preset to minutes and supports pausing alerts without losing preferences", async () => {
  const { reminder, save, onSave } = await editAlerts({
    alert_offsets_minutes: [0, 10],
    repeat_alert_minutes: 5,
  });
  const select = screen.getByLabelText("Keep reminding me until done");
  for (const minutes of [5, 10, 15, 30, 60, 120, 1440]) {
    fireEvent.change(select, { target: { value: String(minutes) } });
    save();
    expect(onSave).toHaveBeenLastCalledWith({
      ...reminder,
      repeat_alert_minutes: minutes,
    });
  }
  fireEvent.click(screen.getByRole("checkbox", { name: "Reminder alerts" }));
  expect(screen.queryByLabelText("Keep reminding me until done")).toBeNull();
  save();
  expect(onSave).toHaveBeenLastCalledWith({ ...reminder, notify: false });
});

it("rejects oversized lead times, prevents duplicates, and allows replacing one of ten alert times", async () => {
  const offsets = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const { reminder, save, onSave } = await editAlerts({
    alert_offsets_minutes: offsets,
  });
  const button = (name: string) => screen.getByRole("button", { name });
  expect(button("10 min before")).toBeDisabled();
  expect(button("Custom")).toBeDisabled();
  fireEvent.click(button("9 min before"));
  fireEvent.click(button("Custom"));
  fireEvent.change(screen.getByLabelText("Custom minutes before"), {
    target: { value: "5" },
  });
  expect(screen.getByText("Already selected.")).toBeVisible();
  expect(button("Add")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Lead time unit"), {
    target: { value: "1440" },
  });
  fireEvent.change(screen.getByLabelText("Custom days before"), {
    target: { value: "8" },
  });
  expect(button("Add")).toBeDisabled();
  save();
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Custom days before"), {
    target: { value: "7" },
  });
  fireEvent.keyDown(screen.getByLabelText("Custom days before"), {
    key: "Enter",
  });
  expect(button("7 days before")).toHaveAttribute("aria-pressed", "true");
  save();
  expect(onSave).toHaveBeenCalledWith({
    ...reminder,
    alert_offsets_minutes: [...offsets.slice(0, 9), 10080],
  });
});

it("snoozes a reminder from the list, then completes the original daily occurrence with its alerts intact", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2032-01-01T10:00:20"));
    const payload = {
      ...initial,
      repeat: "daily",
      due_at: new Date("2032-01-01T09:00").toISOString(),
      alert_offsets_minutes: [0, 10],
      repeat_alert_minutes: 5,
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ _id: "one", payload }] }))
      .mockImplementation(async () => Response.json({ success: true }));
    vi.stubGlobal("fetch", fetch);
    render(<AdminView />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Actions for Call home" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Snooze 10 min" }));
    await screen.findByText("At snoozed time · Every 5 min until done");
    expect(fetch).toHaveBeenCalledWith(
      "/api/content/one",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
      module_type: "reminder",
      is_public: false,
      payload: {
        ...payload,
        original_due_at: payload.due_at,
        due_at: new Date("2032-01-01T10:11").toISOString(),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Complete Call home" }));
    await screen.findByText(
      "10 min before · At due time · Every 5 min until done",
    );
    expect(JSON.parse(fetch.mock.calls[2][1].body).payload).toEqual({
      ...payload,
      due_at: new Date("2032-01-02T09:00").toISOString(),
    });
  } finally {
    vi.useRealTimers();
  }
});
