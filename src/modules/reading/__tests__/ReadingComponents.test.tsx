import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReadingFilters } from "../components/ReadingFilters";
import { ReadingItemCard } from "../components/ReadingItemCard";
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
    const setSearchQuery = vi.fn();
    const setStatusFilter = vi.fn();
    const setTypeFilter = vi.fn();
    const setTagFilter = vi.fn();

    render(
      <ReadingFilters
        searchQuery=""
        setSearchQuery={setSearchQuery}
        statusFilter="unread"
        setStatusFilter={setStatusFilter}
        typeFilter="all"
        setTypeFilter={setTypeFilter}
        tagFilter="all"
        setTagFilter={setTagFilter}
        allTypes={["article", "video", "paper"]}
        allUniqueTags={tags}
        totalVisible={4}
        totalItems={10}
      />,
    );

    expect(
      screen.getByRole("textbox", { name: /search reading queue/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("4 / 10")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "topic-1" })).toBeNull();

    const filtersToggle = screen.getByRole("button", { name: /filters/i });
    expect(filtersToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(filtersToggle);
    expect(filtersToggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.change(screen.getByLabelText(/content type/i), {
      target: { value: "paper" },
    });
    expect(setTypeFilter).toHaveBeenCalledWith("paper");

    fireEvent.change(screen.getByLabelText(/tag \(30\)/i), {
      target: { value: "topic-15" },
    });
    expect(setTagFilter).toHaveBeenCalledWith("topic-15");
  });

  it("shows active type and tag chips with a one-click reset when picker is closed", () => {
    const setTypeFilter = vi.fn();
    const setTagFilter = vi.fn();

    render(
      <ReadingFilters
        searchQuery="queue"
        setSearchQuery={vi.fn()}
        statusFilter="unread"
        setStatusFilter={vi.fn()}
        typeFilter="article"
        setTypeFilter={setTypeFilter}
        tagFilter="systems"
        setTagFilter={setTagFilter}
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
    expect(setTypeFilter).toHaveBeenCalledWith("all");
    expect(setTagFilter).toHaveBeenCalledWith("all");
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

    expect(screen.getByText("high")).toBeInTheDocument();
    expect(screen.getByText("engineering.example.com")).toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();

    fireEvent.click(completeBtn);
    expect(onToggleRead).toHaveBeenCalledWith(sampleItem);
  });
});
