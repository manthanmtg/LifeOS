import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import BingeCard from "../components/BingeCard";
import BingeSpotlight from "../components/BingeSpotlight";
import BingeDetailModal from "../components/BingeDetailModal";
import BingeFilters from "../components/BingeFilters";
import BingeMetrics from "../components/BingeMetrics";
import BingeForm from "../components/BingeForm";
import { EMPTY_FILTERS, type BingeItem } from "../types";

const sampleSeries: BingeItem = {
  _id: "series-1",
  created_at: "2026-05-10T12:00:00.000Z",
  payload: {
    title: "Severance",
    type: "series",
    status: "watching",
    rating: 9,
    year: 2022,
    platform: "Apple TV+",
    genre: "Sci-Fi, Thriller",
    notes: "Incredible cliffhanger in season finale.",
    recommended_by: "Alex",
    rewatched: false,
    rewatch_count: 0,
    current_season: 2,
    current_episode: 4,
    total_seasons: 2,
    poster_url: "https://example.com/severance.jpg",
  },
};

const sampleMovie: BingeItem = {
  _id: "movie-1",
  created_at: "2026-05-12T12:00:00.000Z",
  payload: {
    title: "Dune Part Two",
    type: "movie",
    status: "to_watch",
    year: 2024,
    platform: "Max",
    recommended_by: "Sam",
    rewatched: false,
    rewatch_count: 0,
  },
};

describe("Binge revamped components", () => {
  it("renders BingeSpotlight only for active watches", () => {
    const onSelect = vi.fn();
    const onQuickIncrementEpisode = vi.fn();
    const onQuickStatusChange = vi.fn();

    render(
      <BingeSpotlight
        watchingItems={[sampleSeries]}
        updatingId={null}
        onSelect={onSelect}
        onQuickIncrementEpisode={onQuickIncrementEpisode}
        onQuickStatusChange={onQuickStatusChange}
      />,
    );

    expect(screen.getByText("Continue Watching")).toBeInTheDocument();
    expect(screen.queryByText("Next up in queue")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: /next episode for severance/i }),
    );
    expect(onQuickIncrementEpisode).toHaveBeenCalledWith(sampleSeries);
  });

  it("moves Start to the title and keeps edit/delete in its actions sheet", () => {
    const onQuickStatusChange = vi.fn();
    const onEdit = vi.fn();
    render(
      <BingeCard
        item={sampleMovie}
        viewMode="grid"
        busy={false}
        onEdit={onEdit}
        onDelete={vi.fn()}
        onSelect={vi.fn()}
        onQuickIncrementEpisode={vi.fn()}
        onQuickStatusChange={onQuickStatusChange}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /start watching dune part two/i }),
    );
    expect(onQuickStatusChange).toHaveBeenCalledWith(sampleMovie, "watching");
    expect(screen.queryByText("Edit")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /actions for dune/i }));
    fireEvent.click(screen.getByText("Edit"));
    expect(onEdit).toHaveBeenCalledWith(sampleMovie);
  });

  it("renders BingeCard in grid and list modes with poster fallback and quick episode bump", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onSelect = vi.fn();
    const onQuickIncrementEpisode = vi.fn();

    const { rerender } = render(
      <BingeCard
        item={sampleSeries}
        onEdit={onEdit}
        onDelete={onDelete}
        onSelect={onSelect}
        onQuickIncrementEpisode={onQuickIncrementEpisode}
        busy={false}
        onQuickStatusChange={vi.fn()}
        viewMode="grid"
      />,
    );

    // Simulate poster image load error -> falls back to monogram placeholder
    const img = screen.getByAltText("Severance");
    fireEvent.error(img);
    expect(screen.getByText("SE")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /next episode for severance/i }),
    );
    expect(onQuickIncrementEpisode).toHaveBeenCalledWith(sampleSeries);

    fireEvent.click(screen.getByText("Severance"));
    expect(onSelect).toHaveBeenCalledWith(sampleSeries);

    rerender(
      <BingeCard
        item={sampleSeries}
        onEdit={onEdit}
        onDelete={onDelete}
        onSelect={onSelect}
        onQuickIncrementEpisode={onQuickIncrementEpisode}
        busy={false}
        onQuickStatusChange={vi.fn()}
        viewMode="list"
      />,
    );

    expect(screen.getByText(/S2E4/)).toBeInTheDocument();
  });

  it("renders BingeDetailModal with status switching, episode stepping, and Escape dismissal", () => {
    const onClose = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onQuickStatusChange = vi.fn();
    const onAdjustEpisode = vi.fn();

    render(
      <BingeDetailModal
        item={sampleSeries}
        currentTimeMs={Date.parse("2026-05-15T12:00:00.000Z")}
        updatingId={null}
        isDeletingId={null}
        onClose={onClose}
        onEdit={onEdit}
        onDelete={onDelete}
        onQuickStatusChange={onQuickStatusChange}
        onAdjustEpisode={onAdjustEpisode}
      />,
    );

    expect(
      screen.getByText("Incredible cliffhanger in season finale."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Completed" }));
    expect(onQuickStatusChange).toHaveBeenCalledWith(sampleSeries, "completed");

    fireEvent.click(screen.getByRole("button", { name: "Next episode" }));
    expect(onAdjustEpisode).toHaveBeenCalledWith(sampleSeries, 1);

    fireEvent.click(screen.getByRole("button", { name: "Previous episode" }));
    expect(onAdjustEpisode).toHaveBeenCalledWith(sampleSeries, -1);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("handles BingeFilters sort, view mode, search clear, and reset", () => {
    const onSearchChange = vi.fn();
    const onSortFieldChange = vi.fn();
    const onViewModeChange = vi.fn();
    const onResetFilters = vi.fn();

    render(
      <BingeFilters
        searchQuery="sev"
        onSearchChange={onSearchChange}
        statusFilter="watching"
        onStatusFilterChange={vi.fn()}
        filters={EMPTY_FILTERS}
        onFiltersChange={vi.fn()}
        sortField="recent"
        onSortFieldChange={onSortFieldChange}
        viewMode="grid"
        onViewModeChange={onViewModeChange}
        statusCounts={{ to_watch: 1, watching: 1, completed: 0, dropped: 0 }}
        totalVisible={1}
        items={[sampleMovie, sampleSeries]}
        onResetFilters={onResetFilters}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onSearchChange).toHaveBeenCalledWith("");

    fireEvent.change(screen.getByLabelText("Sort titles"), {
      target: { value: "rating" },
    });
    expect(onSortFieldChange).toHaveBeenCalledWith("rating");

    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(onViewModeChange).toHaveBeenCalledWith("list");

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(onResetFilters).toHaveBeenCalled();
  });

  it("allows interactive type filtering from BingeMetrics", () => {
    const onSelectTypeFilter = vi.fn();
    render(
      <BingeMetrics
        items={[sampleSeries, sampleMovie]}
        monthAnchor={new Date("2026-05-15T12:00:00.000Z")}
        activeTypeFilter="all"
        onSelectTypeFilter={onSelectTypeFilter}
      />,
    );

    expect(screen.getByText("Library")).toBeInTheDocument();
    expect(screen.getByText("9.0")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /movies/i }));
    expect(onSelectTypeFilter).toHaveBeenCalledWith("movie");
  });

  it("supports episode steppers and rating descriptor in BingeForm", () => {
    render(
      <BingeForm
        editingItem={sampleSeries}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Increase episode" }));
    expect(
      (screen.getByLabelText("Current Episode") as HTMLInputElement).value,
    ).toBe("5");

    fireEvent.click(screen.getByRole("button", { name: "Rate 10" }));
    expect(screen.getByText(/10\/10 · Masterpiece/i)).toBeInTheDocument();
  });
});
