import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { invalidateSystem } from "@/lib/fetch-system";
import AdminView from "../AdminView";

// The shared motion mock remounts dialog children on every render.
vi.unmock("framer-motion");

const day = "2026-12-23";
const entry = (title: string) => ({
  _id: "event",
  payload: { title, date: day, end_date: day, start: null, end: null },
});
const json = (data: unknown) => Response.json({ data });
const readEvents = vi.fn<() => Promise<Response>>();
const readReminders = vi.fn<() => Promise<Response>>();
const readTasks = vi.fn<() => Promise<Response>>();
const tick = (ms = 5000) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const refresh = () => screen.getByLabelText("Refresh calendar");
const schedule = () => within(screen.getByRole("complementary"));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(day + "T12:00"));
  readEvents.mockImplementation(async () => json([entry("Train")]));
  readReminders.mockImplementation(async () => json([]));
  readTasks.mockImplementation(async () => json([]));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/system") return json({});
      if (init?.method === "POST") return json({ _id: "new" });
      switch (
        new URL(url, "http://localhost").searchParams.get("module_type")
      ) {
        case "calendar_event":
          return readEvents();
        case "reminder":
          return readReminders();
        case "todo":
          return readTasks();
        default:
          throw Error(url);
      }
    }),
  );
});
afterEach(() => {
  invalidateSystem();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it("refreshes the selected day every five seconds and preserves view and filters", async () => {
  render(<AdminView />);
  await tick(0);
  fireEvent.click(screen.getByLabelText(/24 December 2026/));
  fireEvent.click(screen.getByText("Agenda"));
  fireEvent.click(screen.getByText("Events"));
  readReminders.mockImplementation(async () =>
    json([
      {
        _id: "bell",
        payload: {
          title: "Call home",
          due_at: new Date("2026-12-24T09:00").toISOString(),
        },
      },
    ]),
  );
  readTasks.mockImplementation(async () =>
    json([
      {
        _id: "task",
        payload: { title: "Pack", due_date: "2026-12-24T00:00:00.000Z" },
      },
    ]),
  );
  await tick(4999);
  expect(readReminders).toHaveBeenCalledTimes(1);
  await tick(1);
  expect(schedule().getByText("Call home")).toBeVisible();
  expect(schedule().getByText("Pack")).toBeVisible();
  expect(screen.getByText("Agenda")).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByText("Train")).not.toBeInTheDocument();
  readReminders.mockImplementation(async () => json([]));
  await tick();
  expect(schedule().queryByText("Call home")).not.toBeInTheDocument();
  expect(readEvents).toHaveBeenCalledTimes(3);
});

it("keeps the last schedule on a refresh failure and supports immediate retry", async () => {
  render(<AdminView />);
  await tick(0);
  readEvents.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await tick();
  expect(schedule().getByText("Train")).toBeVisible();
  expect(screen.getByRole("alert")).toHaveTextContent(/refresh/i);
  readEvents.mockImplementation(async () => json([entry("Bus")]));
  fireEvent.click(refresh());
  await tick(0);
  expect(schedule().getByText("Bus")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("pauses when hidden, refreshes on return and stops on unmount", async () => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const { unmount } = render(<AdminView />);
  await tick(0);
  hidden.mockReturnValue(true);
  await tick(10000);
  expect(readEvents).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  await tick(0);
  expect(readEvents).toHaveBeenCalledTimes(2);
  unmount();
  await tick();
  fireEvent(document, new Event("visibilitychange"));
  expect(readEvents).toHaveBeenCalledTimes(2);
});

it("preserves drafts and ignores an older poll after saving an event", async () => {
  render(<AdminView />);
  await tick(0);
  fireEvent.click(screen.getByLabelText("New event"));
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Trip" },
  });
  await tick();
  expect(screen.getByLabelText("Title")).toHaveValue("Trip");
  let finish!: (response: Response) => void;
  readEvents.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await tick(10000);
  expect(readEvents).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByText("Create event"));
  await tick(0);
  expect(schedule().getByText("Trip")).toBeVisible();
  finish(json([]));
  await tick(0);
  expect(schedule().getByText("Trip")).toBeVisible();
});

it("shows a retryable alert when the initial calendar load fails", async () => {
  readEvents.mockResolvedValueOnce(new Response(null, { status: 503 }));
  render(<AdminView />);
  await tick(0);
  expect(screen.getByRole("alert")).toHaveTextContent(
    /couldn’t load your calendar/i,
  );
  fireEvent.click(screen.getByRole("button", { name: /try again/i }));
  await tick(0);
  expect(schedule().getByText("Train")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
