import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RemindersWidget from "../Widget";

describe("RemindersWidget", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("distinguishes an unavailable summary from an empty list", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: "Service unavailable" }),
    });

    render(<RemindersWidget />);

    expect(
      await screen.findByText("Unable to load reminders summary"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("reminders summary unavailable"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open Reminders to retry")).toBeInTheDocument();
    expect(screen.queryByText("No upcoming reminders")).not.toBeInTheDocument();
  });

  it("renders a calm empty state when there are no pending reminders", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { count: 0, first: null } }),
    });

    render(<RemindersWidget />);

    expect(
      await screen.findByText("No upcoming reminders"),
    ).toBeInTheDocument();
    expect(screen.getByText("all clear")).toBeInTheDocument();
    expect(
      screen.queryByText("Unable to load reminders summary"),
    ).not.toBeInTheDocument();
  });

  it("shows the next pending reminder when available", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            count: 2,
            first: {
              title: "Pay electricity bill",
              due_at: "2026-12-26T09:00:00.000Z",
            },
          },
        }),
    });

    render(<RemindersWidget />);

    expect(await screen.findByText("Pay electricity bill")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("pending")).toBeInTheDocument();
  });

  it("treats a rejected summary fetch as unavailable", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Network error"));

    render(<RemindersWidget />);

    expect(
      await screen.findByText("Unable to load reminders summary"),
    ).toBeInTheDocument();
  });
});
