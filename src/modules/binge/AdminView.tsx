"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import BingeSheet from "./components/BingeSheet";
import { EMPTY_FILTERS, STATUSES } from "./types";
import {
  Plus,
  RefreshCw,
  Settings,
  ChartColumn,
  Tv,
  RotateCcw,
} from "lucide-react";
import type {
  BingeItem,
  BingeItemPayload,
  BingeSortField,
  BingeViewMode,
} from "./types";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { cn } from "@/lib/utils";
import BingeMetrics from "./components/BingeMetrics";
import BingeSpotlight from "./components/BingeSpotlight";
import BingeFilters from "./components/BingeFilters";
import BingeCard from "./components/BingeCard";
import BingeForm from "./components/BingeForm";
import BingeDetailModal from "./components/BingeDetailModal";
import {
  pickCurrentlyWatching,
  genresOf,
  sortBingeItems,
} from "./components/helpers";

/** Stored in system.bingeSettings; the key never renders in full. */
interface BingeSettings {
  tmdb_api_key?: string;
}

function navigate(key: "status" | "id", value: string) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.pushState(
    key === "id" ? { bingeDetail: true } : null,
    "",
    url,
  );
}

function closeDetail() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("id")) return;
  if (window.history.state?.bingeDetail) {
    window.history.back();
  } else {
    url.searchParams.delete("id");
    window.history.replaceState(null, "", url);
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Storage is optional. */
  }
}

const posterGrid =
  "grid grid-cols-2 gap-x-4 gap-y-5 @[440px]:grid-cols-3 @[620px]:grid-cols-4 @[810px]:grid-cols-5 @[990px]:grid-cols-6 @[1160px]:grid-cols-7 @xl:gap-x-5 @xl:gap-y-6";

export default function BingeAdminView() {
  const [items, setItems] = useState<BingeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<BingeItem | null>(null);
  const params = useSearchParams();
  const detailId = params.get("id");
  const detailItem = items.find((item) => item._id === detailId);
  const [showInsights, setShowInsights] = useState(false);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState<number | null>(null);
  const [currentMonthAnchor, setCurrentMonthAnchor] = useState<Date | null>(
    null,
  );

  const {
    settings: bingeSettings,
    updateSettings,
    saving,
    error: settingsError,
    loaded,
  } = useModuleSettings<BingeSettings>("bingeSettings", { tmdb_api_key: "" });
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [keySaved, setKeySaved] = useState(false);

  // Filters, sorting, and layout mode
  const statusFilter =
    STATUSES.find((s) => s === params.get("status")) ?? "all";
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<BingeSortField>("recent");
  const [viewMode, setViewMode] = useState<BingeViewMode>("grid");

  useEffect(() => {
    try {
      const view = localStorage.getItem("binge.view");
      const sort = localStorage.getItem("binge.sort");
      if (view === "grid" || view === "list") setViewMode(view);
      if (
        sort === "recent" ||
        sort === "rating" ||
        sort === "title" ||
        sort === "year"
      )
        setSortField(sort);
    } catch {
      /* Private browsing can disable storage. */
    }
  }, []);

  const fetchItems = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    setLoadError(null);

    try {
      const res = await fetch("/api/content?module_type=binge_item");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch");
      const nextItems: BingeItem[] = data.data || [];
      setItems(nextItems);
    } catch (err: unknown) {
      console.error("fetchItems failed:", err);
      setLoadError("Couldn't load your watchlist. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchItems(true);
  }, [fetchItems]);

  useEffect(() => {
    const updateCurrentTime = () => {
      const now = new Date();
      setCurrentTimeMs(now.getTime());
      setCurrentMonthAnchor(now);
    };

    updateCurrentTime();
    const intervalId = window.setInterval(updateCurrentTime, 60 * 60 * 1000);

    return () => window.clearInterval(intervalId);
  }, []);

  const openDetail = useCallback((item: BingeItem) => {
    setActionError(null);
    navigate("id", item._id);
  }, []);

  const handleEdit = useCallback((item: BingeItem) => {
    closeDetail();
    setEditingItem(item);
    setShowForm(true);
  }, []);

  const handleDelete = useCallback(
    async (id: string) => {
      if (!confirm("Delete this item?")) return;
      setIsDeletingId(id);
      setActionError(null);
      try {
        const res = await fetch(`/api/content/${id}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Delete failed");
        if (new URL(window.location.href).searchParams.get("id") === id)
          closeDetail();
        await fetchItems();
      } catch (err: unknown) {
        setActionError(err instanceof Error ? err.message : "Delete failed");
      } finally {
        setIsDeletingId(null);
      }
    },
    [fetchItems],
  );

  const patchItemPayload = useCallback(
    async (item: BingeItem, patch: Partial<BingeItemPayload>) => {
      setUpdatingId(item._id);
      setActionError(null);
      const nextPayload: BingeItemPayload = {
        ...item.payload,
        ...patch,
      };
      try {
        const res = await fetch(`/api/content/${item._id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload: nextPayload }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Update failed");
        await fetchItems();
      } catch (err: unknown) {
        setActionError(err instanceof Error ? err.message : "Update failed");
      } finally {
        setUpdatingId(null);
      }
    },
    [fetchItems],
  );

  const handleAdjustEpisode = useCallback(
    (item: BingeItem, delta: number) => {
      const currentSeason = item.payload.current_season || 1;
      const currentEp = item.payload.current_episode || 0;
      const nextEp = Math.max(1, Math.min(10000, currentEp + delta));
      void patchItemPayload(item, {
        current_season: currentSeason,
        current_episode: nextEp,
      });
    },
    [patchItemPayload],
  );

  const handleQuickIncrementEpisode = useCallback(
    (item: BingeItem) => {
      handleAdjustEpisode(item, 1);
    },
    [handleAdjustEpisode],
  );

  const handleQuickStatusChange = useCallback(
    (item: BingeItem, nextStatus: BingeItemPayload["status"]) => {
      void patchItemPayload(item, { status: nextStatus });
    },
    [patchItemPayload],
  );

  const handleFormClose = useCallback(() => {
    setShowForm(false);
    setEditingItem(null);
  }, []);

  const handleOpenNewForm = useCallback(() => {
    setEditingItem(null);
    setShowForm(true);
  }, []);

  const handleSaveKey = useCallback(async () => {
    const trimmed = keyInput.trim();
    if (!trimmed) return;
    setKeySaved(false);
    if (!(await updateSettings({ tmdb_api_key: trimmed }))) return;
    setKeyInput("");
    setKeySaved(true);
  }, [keyInput, updateSettings]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    if (statusFilter !== "all") navigate("status", "");
    setFilters(EMPTY_FILTERS);
  }, [statusFilter]);

  const sortedItems = useMemo(
    () => sortBingeItems(items, sortField),
    [items, sortField],
  );

  const watchingItems = useMemo(() => pickCurrentlyWatching(items, 8), [items]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      to_watch: 0,
      watching: 0,
      completed: 0,
      dropped: 0,
    };
    for (const item of items) {
      if (item.payload.status in counts) {
        counts[item.payload.status] += 1;
      }
    }
    return counts;
  }, [items]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortedItems.filter((item) => {
      if (statusFilter !== "all" && item.payload.status !== statusFilter)
        return false;
      const { type, genre, platform, year, rating } = item.payload;
      if (filters.type && type !== filters.type) return false;
      if (filters.genre && !genresOf(genre).includes(filters.genre))
        return false;
      if (filters.platform && platform !== filters.platform) return false;
      if (filters.year && String(year) !== filters.year) return false;
      if (filters.rating && (rating ?? 0) < Number(filters.rating))
        return false;
      if (!query) return true;
      const haystack =
        `${item.payload.title} ${item.payload.genre || ""} ${item.payload.platform || ""} ${item.payload.recommended_by || ""}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [sortedItems, statusFilter, filters, searchQuery]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    Object.values(filters).some(Boolean);

  return (
    <div className="@container -mx-2 sm:mx-0 space-y-4 sm:space-y-5">
      <BingeFilters
        items={items}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={(status) => {
          if (status !== statusFilter)
            navigate("status", status === "all" ? "" : status);
        }}
        filters={filters}
        onFiltersChange={setFilters}
        sortField={sortField}
        onSortFieldChange={(sort) => {
          setSortField(sort);
          remember("binge.sort", sort);
        }}
        viewMode={viewMode}
        onViewModeChange={(mode) => {
          setViewMode(mode);
          remember("binge.view", mode);
        }}
        statusCounts={statusCounts}
        totalVisible={filtered.length}
        onResetFilters={handleResetFilters}
        actions={
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={loading || !!loadError}
              aria-label="Insights"
              title="Insights"
              className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg text-sm text-zinc-300 hover:bg-zinc-800 @[810px]:px-3"
              onClick={() => setShowInsights(true)}
            >
              <ChartColumn className="size-[18px]" />
              <span className="hidden @[810px]:inline">Insights</span>
            </button>
            <button
              type="button"
              aria-label="Binge settings"
              title="Binge settings"
              onClick={() => {
                setKeySaved(false);
                setShowKeyPanel(true);
              }}
              className="grid size-11 place-items-center rounded-lg text-zinc-300 hover:bg-zinc-800"
            >
              <Settings className="size-[18px]" />
            </button>
            <button
              type="button"
              onClick={handleOpenNewForm}
              aria-label="Add title"
              className="ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-3 text-sm font-semibold text-zinc-950 hover:bg-accent-hover @lg:px-4"
            >
              <Plus className="size-4" />
              <span>
                Add<span className="hidden @lg:inline"> title</span>
              </span>
            </button>
          </div>
        }
      />

      {showInsights && (
        <BingeSheet title="Insights" onClose={() => setShowInsights(false)}>
          <BingeMetrics
            items={items}
            monthAnchor={currentMonthAnchor}
            activeTypeFilter={filters.type}
            onSelectTypeFilter={(type) => {
              setFilters({ ...filters, type: type === "all" ? "" : type });
              setShowInsights(false);
            }}
          />
        </BingeSheet>
      )}

      {showKeyPanel && (
        <BingeSheet
          title="Binge settings"
          busy={saving}
          onClose={() => {
            setShowKeyPanel(false);
            setKeyInput("");
          }}
        >
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSaveKey();
            }}
          >
            <label htmlFor="binge-key" className="text-sm font-semibold">
              TMDB API key
            </label>
            <p className="text-sm text-zinc-400">
              Use a TMDB v3 key to look up posters, titles, years and
              descriptions when adding or editing titles.
            </p>
            <input
              id="binge-key"
              type="password"
              value={keyInput}
              onChange={(event) => {
                setKeyInput(event.target.value);
                setKeySaved(false);
              }}
              autoComplete="off"
              placeholder={
                bingeSettings.tmdb_api_key && !settingsError
                  ? "Enter a new key to replace the saved key"
                  : "Enter API key"
              }
              className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-base"
              disabled={!loaded || saving}
            />
            {settingsError && (
              <p role="alert" className="text-sm text-danger">
                {settingsError}
              </p>
            )}
            {keySaved && (
              <p role="status" className="text-sm text-success">
                Key saved.
              </p>
            )}
            <button
              type="submit"
              disabled={!keyInput.trim() || saving}
              className="min-h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50"
            >
              Save key
            </button>
          </form>
        </BingeSheet>
      )}

      {!loading &&
        !loadError &&
        !hasActiveFilters &&
        viewMode === "grid" &&
        sortField === "recent" && (
          <BingeSpotlight
            watchingItems={watchingItems}
            updatingId={updatingId}
            onSelect={openDetail}
            onQuickIncrementEpisode={handleQuickIncrementEpisode}
            onQuickStatusChange={handleQuickStatusChange}
          />
        )}

      {/* Action feedback alert */}
      {actionError && !detailItem && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger-muted/20 p-3.5 text-xs sm:text-sm text-danger"
        >
          <span className="min-w-0 break-words">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="min-h-11 px-2 text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {loadError ? (
        <div
          role="alert"
          aria-labelledby="binge-load-error-message"
          className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger-muted/20 p-4 text-sm text-danger sm:flex-row sm:items-center sm:justify-between"
        >
          <span id="binge-load-error-message">{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchItems(true)}
            aria-label="Retry loading watchlist"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-4 py-2 text-xs font-semibold transition-colors hover:bg-danger/10 touch-manipulation"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : null}

      {/* Item Grid / List */}
      {loading ? (
        <div
          aria-label="Loading titles"
          role="status"
          className={viewMode === "grid" ? posterGrid : "space-y-3"}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <div
              key={i}
              className={cn(
                "animate-pulse",
                viewMode === "list" && "flex items-center gap-3",
              )}
            >
              <SkeletonBlock
                className={cn(
                  "aspect-[2/3] rounded-xl",
                  viewMode === "grid" ? "w-full" : "w-10",
                )}
              />
              <div className="flex-1 space-y-2 pt-2">
                <SkeletonBlock className="h-4 w-3/4" />
                <SkeletonBlock className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : loadError ? null : filtered.length === 0 ? (
        <div className="text-center text-zinc-400 py-14 px-6 border border-zinc-800 rounded-2xl bg-zinc-900/40 space-y-4">
          <Tv className="w-10 h-10 mx-auto text-zinc-600" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-200">
              {items.length === 0
                ? "Your watchlist is empty."
                : "No items found for current filters."}
            </p>
            <p className="text-xs text-zinc-500">
              {items.length === 0
                ? "Add a movie, series, documentary, or anime to start tracking."
                : "Try clearing a filter or adjusting your search query."}
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors touch-manipulation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenNewForm}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent hover:bg-accent-hover px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors touch-manipulation"
            >
              <Plus className="w-4 h-4" />
              Add Your First Title
            </button>
          )}
        </div>
      ) : (
        <div
          className={
            viewMode === "grid" ? posterGrid : "divide-y divide-zinc-800"
          }
        >
          {filtered.map((item) => (
            <BingeCard
              key={item._id}
              item={item}
              viewMode={viewMode}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onSelect={openDetail}
              onQuickIncrementEpisode={handleQuickIncrementEpisode}
              onQuickStatusChange={handleQuickStatusChange}
              busy={!!isDeletingId || !!updatingId}
            />
          ))}
        </div>
      )}

      {detailItem && !showForm && (
        <BingeDetailModal
          item={detailItem}
          currentTimeMs={currentTimeMs}
          updatingId={updatingId}
          isDeletingId={isDeletingId}
          onClose={closeDetail}
          error={actionError}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onQuickStatusChange={handleQuickStatusChange}
          onAdjustEpisode={handleAdjustEpisode}
        />
      )}

      {showForm && (
        <BingeForm
          editingItem={editingItem}
          onSave={fetchItems}
          onClose={handleFormClose}
          tmdbEnabled={!!bingeSettings.tmdb_api_key && !settingsError}
        />
      )}
    </div>
  );
}
