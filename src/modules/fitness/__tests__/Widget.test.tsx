import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FitnessWidget from "../Widget";
import { formatFitnessDate } from "../history";

describe("FitnessWidget", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows weekly workout count and latest workout highlight", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            count: 3,
            latest: { title: "Upper Body", date: "2027-01-01" },
          },
        }),
    });

    render(<FitnessWidget />);

    expect(await screen.findByText("3")).toBeInTheDocument();
    expect(screen.getByText("workouts this week")).toBeInTheDocument();
    expect(screen.getByText("Upper Body")).toBeInTheDocument();
    expect(
      screen.getByText(formatFitnessDate("2027-01-01")),
    ).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/admin/fitness");
  });

  it("uses singular label when there is one workout this week", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            count: 1,
            latest: { title: "Tempo Run", date: "2027-01-02" },
          },
        }),
    });

    render(<FitnessWidget />);

    expect(await screen.findByText("1")).toBeInTheDocument();
    expect(screen.getByText("workout this week")).toBeInTheDocument();
    expect(screen.queryByText("workouts this week")).not.toBeInTheDocument();
  });

  it("shows an empty state highlight when no workouts are logged", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { count: 0, latest: null } }),
    });

    render(<FitnessWidget />);

    expect(await screen.findByText("0")).toBeInTheDocument();
    expect(screen.getByText("workouts this week")).toBeInTheDocument();
    expect(screen.getByText("No workouts logged yet")).toBeInTheDocument();
    expect(
      screen.getByText("Open Fitness to log a session"),
    ).toBeInTheDocument();
  });

  it("shows a warning highlight when the summary response is not ok", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "Internal Server Error" }),
    });

    render(<FitnessWidget />);

    expect(await screen.findByText("Fitness unavailable")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("fitness summary unavailable")).toBeInTheDocument();
    expect(screen.getByText("Open Fitness to retry")).toBeInTheDocument();
  });

  it("shows a warning highlight when the summary request rejects", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Network error"));

    render(<FitnessWidget />);

    expect(await screen.findByText("Fitness unavailable")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("fitness summary unavailable")).toBeInTheDocument();
    expect(screen.getByText("Open Fitness to retry")).toBeInTheDocument();
  });
});
