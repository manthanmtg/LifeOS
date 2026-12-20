import { it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Queue, useQueueVisibility } from "../Panels";
import type { Briefing } from "@/lib/dashboard/briefing";

const today = "2026-04-21";
function Demo() {
  const data = {
    today,
    queue: Array.from({ length: 30 }, (_, i) => ({
      id: "s" + i,
      module: i === 29 ? "health" : "todo",
      title: "Item " + i,
      date: i === 29 ? today : "2026-04-20",
      detail: "Example",
      count: 1,
    })),
  } as Briefing;
  const visibility = useQueueVisibility(data, false);
  return (
    <Queue
      data={data}
      visibility={visibility}
      upcoming={false}
      busy={false}
      complete={() => {}}
    />
  );
}
it("makes an item beyond twenty visible via date and module filters and restores it independently", () => {
  render(<Demo />);
  const btn = (name: string) => screen.getByRole("button", { name });
  expect(screen.queryByText("Item 29")).toBeNull();
  fireEvent.click(btn("Today · 1"));
  expect(screen.getByText("Item 29")).toBeVisible();
  fireEvent.click(btn("Show less"));
  fireEvent.change(screen.getByLabelText("Filter attention by module"), {
    target: { value: "health" },
  });
  expect(screen.getAllByRole("link")).toHaveLength(1);
  fireEvent.click(btn("Snooze Item 29"));
  fireEvent.click(btn("Until tomorrow"));
  expect(screen.queryByText("Item 29")).toBeNull();
  fireEvent.click(btn("Restore 1 hidden"));
  expect(screen.getByText("Item 29")).toBeVisible();
  fireEvent.click(btn("Show less"));
  fireEvent.click(btn("Show all (30)"));
  expect(screen.getAllByRole("link")).toHaveLength(30);
});
