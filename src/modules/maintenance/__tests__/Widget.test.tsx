import { render, screen } from "@testing-library/react";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MaintenanceWidget from "../Widget";

function mockSummary(data: {
  total: number;
  overdue: number;
  upcoming: number;
  completedThisMonth: number;
}) {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ data }),
  });
}

describe("MaintenanceWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows accent empty state without completed count when no tasks exist", async () => {
    mockSummary({ total: 0, overdue: 0, upcoming: 0, completedThisMonth: 0 });

    render(React.createElement(MaintenanceWidget));

    expect(await screen.findByText("0")).toBeInTheDocument();
    expect(screen.getByText("maintenance tasks")).toBeInTheDocument();
    expect(screen.getByText("No maintenance tasks yet")).toBeInTheDocument();
    expect(
      screen.getByText("Add your first task to get started"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/completed this month/i)).not.toBeInTheDocument();
  });

  it("uses singular hero labels for a single overdue or tracked task", async () => {
    mockSummary({ total: 1, overdue: 1, upcoming: 0, completedThisMonth: 0 });

    const { unmount } = render(React.createElement(MaintenanceWidget));

    expect(await screen.findByText("overdue task")).toBeInTheDocument();
    expect(screen.getByText("1 task past due")).toBeInTheDocument();
    unmount();

    mockSummary({ total: 1, overdue: 0, upcoming: 0, completedThisMonth: 0 });
    render(React.createElement(MaintenanceWidget));

    expect(await screen.findByText("maintenance task")).toBeInTheDocument();
    expect(screen.getByText("1 task tracked")).toBeInTheDocument();
  });
});
