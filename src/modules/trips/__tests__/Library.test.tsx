import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Library } from "../Library";
import type { RecordTrip } from "../model";

const TODAY = "2026-12-25";

const upcomingTrip: RecordTrip = {
  _id: "trip-upcoming",
  version: "v1",
  payload: {
    title: "Kyoto autumn",
    destination: "Kyoto",
    cover: "tokyo",
    start: "2027-01-10",
    end: "2027-01-14",
    companions: "Maya",
    notes: "",
    budget: 0,
    currency: "INR",
    entries: [],
  },
};

const pastTrip: RecordTrip = {
  _id: "trip-past",
  version: "v1",
  payload: {
    title: "Goa weekend",
    destination: "Goa",
    cover: "coast",
    start: "2026-10-02",
    end: "2026-10-04",
    companions: "",
    notes: "",
    budget: 0,
    currency: "INR",
    entries: [],
  },
};

describe("Trips Library", () => {
  it("keeps hero and templates visible for whitespace-only search queries", () => {
    render(
      <Library
        records={[upcomingTrip, pastTrip]}
        open={vi.fn()}
        create={vi.fn()}
        today={TODAY}
      />,
    );

    const search = screen.getByLabelText("Search trips");
    fireEvent.change(search, { target: { value: "   " } });

    expect(screen.getByText("Open trip")).toBeInTheDocument();
    expect(screen.getByText("Start with a template")).toBeInTheDocument();
  });

  it("filters trips by search query and shows history summary stats", () => {
    render(
      <Library
        records={[upcomingTrip, pastTrip]}
        open={vi.fn()}
        create={vi.fn()}
        today={TODAY}
      />,
    );

    expect(
      screen.getByRole("region", { name: "Search and filter trips" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search trips"), {
      target: { value: "maya" },
    });
    expect(screen.getByRole("status")).toHaveTextContent("1 trip found");
    expect(screen.getByText("Kyoto autumn")).toBeInTheDocument();
    expect(screen.queryByText("Goa weekend")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search trips"), {
      target: { value: "no-match" },
    });
    expect(screen.getByRole("status")).toHaveTextContent("0 trips found");
    expect(screen.getByText("No trips match your search.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search trips"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    expect(
      screen.getByRole("region", { name: "Completed trip summary" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 trip found");
    expect(screen.getByText("1 completed")).toBeInTheDocument();
    expect(screen.getByText("1 destination")).toBeInTheDocument();
    expect(screen.getByText("3 trip days")).toBeInTheDocument();
  });
});
