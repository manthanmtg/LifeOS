import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PolicySchema } from "@/lib/insurance/model";
import { Portfolio } from "../Portfolio";

const today = "2026-10-10";
const item = {
  _id: "1",
  version: "v",
  payload: PolicySchema.parse({
    name: "First plan",
    category: "Life",
    insurer: "Provider",
    cover: 5000,
    firstDue: today,
    premium: 100,
    nominees: [{ name: "Ana", share: 100 }],
  }),
};
it("starts a typed policy from the empty state", () => {
  const open = vi.fn();
  render(<Portfolio items={[]} today={today} open={open} />);
  fireEvent.click(screen.getByRole("button", { name: /^Health/ }));
  expect(open).toHaveBeenCalledWith({ view: "new", category: "Health" });
});
it("keeps active totals separate by currency and links dates and nominees to the right record", () => {
  const open = vi.fn();
  const second = {
    ...item,
    _id: "2",
    payload: PolicySchema.parse({
      name: "Second plan",
      category: "Health",
      insurer: "Provider",
      currency: "USD",
      cover: 3000,
    }),
  };
  const archived = {
    ...second,
    _id: "3",
    payload: { ...second.payload, archived: true },
  };
  render(
    <Portfolio items={[item, second, archived]} today={today} open={open} />,
  );
  expect(screen.getByText("1 active policy · INR")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Summary currency"), {
    target: { value: "USD" },
  });
  expect(screen.getByText("1 active policy · USD")).toBeInTheDocument();
  expect(screen.getAllByText("$3,000")).toHaveLength(3);
  fireEvent.click(screen.getByText("Today"));
  expect(open).toHaveBeenCalledWith({ view: "payment", item });
  fireEvent.click(screen.getByRole("button", { name: "Nominees" }));
  fireEvent.click(screen.getByText("Ana"));
  expect(open).toHaveBeenLastCalledWith({ view: "details", item });
});
