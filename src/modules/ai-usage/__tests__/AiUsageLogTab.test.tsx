import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AiUsageLogTab } from "../AiUsageLogTab";

it("announces the active sort field and direction", () => {
  render(<AiUsageLogTab entries={[]} />);

  const date = screen.getByRole("button", { name: "Sort by date, descending" });
  expect(date).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(date);
  expect(
    screen.getByRole("button", { name: "Sort by date, ascending" }),
  ).toHaveAttribute("aria-pressed", "true");

  fireEvent.click(screen.getByRole("button", { name: "Sort by cost" }));
  expect(screen.getByRole("button", { name: "Sort by date" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(
    screen.getByRole("button", { name: "Sort by cost, descending" }),
  ).toHaveAttribute("aria-pressed", "true");
});
