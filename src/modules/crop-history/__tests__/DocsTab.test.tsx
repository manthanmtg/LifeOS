import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DocsTab } from "../DocsTab";

it("navigates from getting started and filters guide topics by formula", () => {
  const open = vi.fn();
  render(<DocsTab onNavigate={open} />);
  fireEvent.click(
    screen.getByRole("button", { name: /add your growing areas/i }),
  );
  expect(open).toHaveBeenCalledWith("settings");
  const input = screen.getByRole("textbox", { name: "Search the field guide" });
  fireEvent.change(input, { target: { value: "Weighted_AVG" } });
  expect(
    screen.getByRole("heading", { name: "Formula reference" }),
  ).toBeInTheDocument();
  expect(screen.getByText("WEIGHTED_AVG(ot, undried)")).toBeInTheDocument();
  fireEvent.change(input, { target: { value: "zzxyz" } });
  expect(screen.getByText(/no topics found/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  expect(
    screen.getByRole("heading", { name: "Getting started" }),
  ).toBeInTheDocument();
});

it("calculates the sample without changing records and resets between crops", () => {
  render(<DocsTab onNavigate={vi.fn()} />);
  fireEvent.click(
    screen.getByRole("button", { name: /Try a harvest calculation/i }),
  );
  expect(screen.getByText("₹50,000")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("North (kg)"), {
    target: { value: "120" },
  });
  expect(screen.getByText("₹25,000")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByText("₹50,000")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Areca" }));
  expect(screen.getByText("₹1,28,000")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Pepper" }));
  expect(screen.getByText("₹45,000")).toBeInTheDocument();
});
