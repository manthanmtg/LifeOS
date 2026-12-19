import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReadingFilters } from "../components/ReadingFilters";
import { ReadingItemCard } from "../components/ReadingItemCard";
import { initialFilters } from "../queue";
import type { ReadingItem } from "../types";

const sampleItem: ReadingItem = {
  _id: "reading-card-1",
  created_at: "2026-08-28T00:00:00.000Z",
  payload: {
    url: "https://engineering.example.com/post",
    title: "Designing Resilient Queues",
    source_domain: "engineering.example.com",
    priority: "high",
    type: "article",
    is_read: false,
    tags: [
      "systems",
      "queues",
      "architecture",
      "reliability",
      "extra-1",
      "extra-2",
    ],
  },
};

describe("ReadingFilters", () => {
  it("groups content types and 30 tags inside a collapsible filter picker", () => {
    const tags = Array.from({ length: 30 }, (_, idx) => `topic-${idx + 1}`);
    const change = vi.fn();
    render(
      <ReadingFilters
        filters={initialFilters}
        onChange={change}
        counts={{ unread: 4, read: 6, all: 10 }}
        allTypes={["article", "video", "paper"]}
        allUniqueTags={tags}
      />,
    );

    expect(
      screen.getByRole("textbox", { name: /search reading queue/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Unread 4" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "topic-1" })).toBeNull();

    const filtersToggle = screen.getByRole("button", { name: /filters/i });
    expect(filtersToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(filtersToggle);
    expect(filtersToggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.change(screen.getByLabelText(/content type/i), {
      target: { value: "paper" },
    });
    expect(change).toHaveBeenCalledWith({ ...initialFilters, type: "paper" });

    fireEvent.change(screen.getByLabelText(/tag \(30\)/i), {
      target: { value: "topic-15" },
    });
    expect(change).toHaveBeenCalledWith({ ...initialFilters, tag: "topic-15" });
  });

  it("shows active type and tag chips with a one-click reset when picker is closed", () => {
    const change = vi.fn();
    render(
      <ReadingFilters
        filters={{
          ...initialFilters,
          type: "article",
          tag: "systems",
          query: "queue",
        }}
        onChange={change}
        counts={{ unread: 1, read: 0, all: 1 }}
        allTypes={["article", "video"]}
        allUniqueTags={["systems", "ui"]}
      />,
    );

    expect(
      screen.getByRole("button", { name: /type: article/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /tag: systems/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /clear filters/i }));
    expect(change).toHaveBeenCalledWith({ ...initialFilters, query: "queue" });
  });
});

describe("ReadingItemCard", () => {
  it("keeps complete and open actions accessible with mobile touch targets and scans priority and domain", () => {
    const onToggleRead = vi.fn();

    render(
      <ReadingItemCard
        item={sampleItem}
        onToggleRead={onToggleRead}
        onEdit={vi.fn()}
        onNotify={vi.fn()}
        onDelete={vi.fn()}
        isToggling={false}
        isDeleting={false}
      />,
    );

    const completeBtn = screen.getByRole("button", { name: "Mark as read" });
    const openLink = screen.getByRole("link", {
      name: `Open ${sampleItem.payload.title}`,
    });

    expect(completeBtn.className).toContain("min-h-11");
    expect(completeBtn.className).toContain("min-w-11");
    expect(openLink.className).toContain("min-h-11");
    expect(openLink.className).toContain("min-w-11");
    expect(openLink).toHaveAttribute("href", sampleItem.payload.url);

    expect(screen.getByText(/High priority/)).toBeInTheDocument();
    expect(screen.getByText("engineering.example.com")).toBeInTheDocument();
    expect(screen.getByText("+5")).toBeInTheDocument();

    fireEvent.click(completeBtn);
    expect(onToggleRead).toHaveBeenCalledWith(sampleItem);
  });
});

it("swipes horizontally to toggle or edit without treating scrolling as an action", () => {
  const toggle = vi.fn(),
    edit = vi.fn();
  render(
    <ReadingItemCard
      item={sampleItem}
      onToggleRead={toggle}
      onEdit={edit}
      onNotify={vi.fn()}
      onDelete={vi.fn()}
      isToggling={false}
      isDeleting={false}
    />,
  );
  const row = screen.getByRole("article");
  function swipe(clientX: number, clientY: number) {
    fireEvent.touchStart(row, { touches: [{ clientX: 140, clientY: 150 }] });
    fireEvent.touchEnd(row, {
      touches: [],
      changedTouches: [{ clientX, clientY }],
    });
  }
  swipe(230, 300);
  expect(toggle).not.toHaveBeenCalled();
  swipe(240, 148);
  expect(toggle).toHaveBeenCalledWith(sampleItem);
  swipe(20, 158);
  expect(edit).toHaveBeenCalledWith(sampleItem);
});
