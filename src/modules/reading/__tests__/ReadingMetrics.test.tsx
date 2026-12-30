/** @jsxImportSource react */
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ReadingMetrics } from "../components/ReadingMetrics";
import React from "react";

import { ReadingItem } from "../types";

describe("ReadingMetrics", () => {
  it("renders metrics correctly", () => {
    const mockItems: ReadingItem[] = [
      {
        _id: "1",
        created_at: new Date().toISOString(),
        payload: {
          url: "",
          title: "",
          is_read: false,
          priority: "high",
          type: "article",
        },
      },
      {
        _id: "2",
        created_at: new Date().toISOString(),
        payload: {
          url: "",
          title: "",
          is_read: true,
          priority: "medium",
          type: "article",
        },
      },
    ];
    render(React.createElement(ReadingMetrics, { items: mockItems }));
    expect(screen.getByText("Total")).toBeDefined();
    expect(screen.getByText("2")).toBeDefined();
    expect(screen.getByText("Unread")).toBeDefined();
    expect(screen.getAllByText("1").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Completed")).toBeDefined();
  });

  it("renders an accessible reduced-motion-safe skeleton while loading", () => {
    render(React.createElement(ReadingMetrics, { items: [], loading: true }));

    const status = screen.getByRole("status", {
      name: "Loading reading metrics",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(
      status.querySelectorAll(".motion-safe\\:animate-pulse"),
    ).toHaveLength(5);
    expect(status.querySelectorAll(".animate-pulse")).toHaveLength(0);
    expect(screen.queryByText("Total")).not.toBeInTheDocument();
  });
});
