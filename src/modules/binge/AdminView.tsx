"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import { Plus, RefreshCw, Settings2, Tv, RotateCcw } from "lucide-react";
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
  pickNextUp,
  sortBingeItems,
} from "./components/helpers";

/** Stored in system.bingeSettings; the key never renders in full. */
interface BingeSettings {
  tmdb_api_key?: string;
}

export default function BingeAdminView() {
  const [items, setItems] = useState<BingeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<BingeItem | null>(null);
  const [detailItem, setDetailItem] = useState<BingeItem | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState<number | null>(null);
  const [currentMonthAnchor, setCurrentMonthAnchor] = useState<Date | null>(
    null,
  );

  const { settings: bingeSettings, updateSettings } =
    useModuleSettings<BingeSettings>("bingeSettings", { tmdb_api_key: "" });
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [keySaved, setKeySaved] = useState(false);

  // Filters, sorting, and layout mode
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<BingeSortField>("recent");
  const [viewMode, setViewMode] = useState<BingeViewMode>("grid");

  const fetchItems = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    setLoadError(null);

    try {
      const res = await fetch("/api/content?module_type=binge_item");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch");
      const nextItems: BingeItem[] = data.data || [];
      setItems(nextItems);
      setDetailItem((current) =>
        current
          ? (nextItems.find((item) => item._id === current._id) ?? null)
          : null,
      );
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

  const handleEdit = useCallback((item: BingeItem) => {
    setDetailItem(null);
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
        setDetailItem((current) => (current?._id === id ? null : current));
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
    await updateSettings({ tmdb_api_key: trimmed });
    setKeyInput("");
    setKeySaved(true);
    window.setTimeout(() => setKeySaved(false), 2500);
  }, [keyInput, updateSettings]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setStatusFilter("all");
    setTypeFilter("all");
  }, []);

  const sortedItems = useMemo(
    () => sortBingeItems(items, sortField),
    [items, sortField],
  );

  const watchingItems = useMemo(() => pickCurrentlyWatching(items, 8), [items]);
  const nextUpItems = useMemo(() => pickNextUp(items, 4), [items]);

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
      if (typeFilter !== "all" && item.payload.type !== typeFilter)
        return false;
      if (!query) return true;
      const haystack =
        `${item.payload.title} ${item.payload.genre || ""} ${item.payload.platform || ""} ${item.payload.recommended_by || ""}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [sortedItems, statusFilter, typeFilter, searchQuery]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    typeFilter !== "all";

  return (
    <div className="animate-fade-in-up space-y-5 sm:space-y-6">
      {/* Cinematic Header & KPI Bento */}
      <div className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900 p-4 sm:p-6">
        <div
          aria-hidden="true"
          className="absolute -top-20 right-0 h-52 w-52 rounded-full bg-accent/20 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-20 left-1/4 h-48 w-48 rounded-full bg-accent/10 blur-3xl pointer-events-none"
        />
        <div className="relative space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 border border-accent/25 text-accent shrink-0">
                  <Tv className="w-4 h-4" />
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50">
                  Binge
                </h1>
              </div>
              <p className="text-sm sm:text-base text-zinc-400">
                Track movies, series, documentaries, and anime — all in one
                place.
              </p>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <button
                type="button"
                onClick={() => {
                  setShowKeyPanel((open) => !open);
                  setKeySaved(false);
                }}
                aria-label="Binge settings"
                aria-expanded={showKeyPanel}
                className={cn(
                  "inline-flex min-h-11 items-center justify-center gap-2 border px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors shrink-0 touch-manipulation",
                  showKeyPanel
                    ? "bg-accent/15 border-accent/35 text-accent"
                    : "bg-zinc-800/90 border-zinc-700/80 hover:bg-zinc-700 text-zinc-300",
                )}
              >
                <Settings2 className="w-4 h-4" />
                <span>TMDB Key</span>
                {bingeSettings.tmdb_api_key && (
                  <span
                    aria-label="TMDB configured"
                    className="w-2 h-2 rounded-full bg-success"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={handleOpenNewForm}
                className="inline-flex min-h-11 flex-1 md:flex-none items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-zinc-50 font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors touch-manipulation"
              >
                <Plus className="w-4 h-4" />
                <span>Add Item</span>
              </button>
            </div>
          </div>

          {/* Metrics */}
          <BingeMetrics
            items={items}
            monthAnchor={currentMonthAnchor}
            activeTypeFilter={typeFilter}
            onSelectTypeFilter={setTypeFilter}
          />
        </div>
      </div>

      {/* TMDB key settings */}
      <AnimatePresence>
        {showKeyPanel && (
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-zinc-200">
                TMDB metadata lookup
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Paste a TMDB v3 API key (themoviedb.org → settings → API). Once
                saved, the add-item form offers a &quot;Find on TMDB&quot;
                lookup that fills title, type, year, and poster. The key is
                stored server-side and never shown again.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder={
                  bingeSettings.tmdb_api_key
                    ? "Key configured — enter a new key to replace it"
                    : "TMDB API key"
                }
                autoComplete="off"
                className="flex-1 min-h-11 bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-base sm:text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              <button
                type="button"
                onClick={() => void handleSaveKey()}
                disabled={!keyInput.trim()}
                className="min-h-11 bg-success-muted hover:bg-success disabled:opacity-40 text-zinc-50 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors touch-manipulation"
              >
                Save Key
              </button>
            </div>
            {keySaved && (
              <p className="text-xs text-success font-medium">
                TMDB key saved.
              </p>
            )}
          </div>
        )}
      </AnimatePresence>

      {/* Spotlight: Continue Watching + Next Up */}
      {!loading && !loadError && (
        <BingeSpotlight
          watchingItems={watchingItems}
          nextUpItems={nextUpItems}
          updatingId={updatingId}
          onSelect={setDetailItem}
          onQuickIncrementEpisode={handleQuickIncrementEpisode}
          onQuickStatusChange={handleQuickStatusChange}
        />
      )}

      {/* Action feedback alert */}
      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger-muted/20 p-3.5 text-xs sm:text-sm text-danger"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filters */}
      <BingeFilters
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        typeFilter={typeFilter}
        onTypeFilterChange={setTypeFilter}
        sortField={sortField}
        onSortFieldChange={setSortField}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        statusCounts={statusCounts}
        totalVisible={filtered.length}
        totalItems={items.length}
        onResetFilters={handleResetFilters}
      />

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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 animate-pulse space-y-3.5"
            >
              <div className="flex items-start gap-3.5">
                <SkeletonBlock className="w-20 sm:w-[88px] aspect-[2/3] rounded-xl shrink-0" />
                <div className="flex-1 space-y-2.5 pt-1">
                  <SkeletonBlock className="h-4 w-4/5" />
                  <SkeletonBlock className="h-3 w-1/2" />
                  <div className="flex gap-1.5 pt-1">
                    <SkeletonBlock className="h-5 w-14 rounded-full" />
                    <SkeletonBlock className="h-5 w-16 rounded-full" />
                  </div>
                </div>
              </div>
              <SkeletonBlock className="h-3 w-full" />
              <SkeletonBlock className="h-3 w-2/3" />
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
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent hover:bg-accent-hover px-5 py-2.5 text-sm font-semibold text-zinc-50 transition-colors touch-manipulation"
            >
              <Plus className="w-4 h-4" />
              Add Your First Title
            </button>
          )}
        </div>
      ) : (
        <div
          className={cn(
            viewMode === "grid"
              ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4"
              : "flex flex-col gap-3",
          )}
        >
          <AnimatePresence>
            {filtered.map((item, i) => (
              <BingeCard
                key={item._id}
                item={item}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onSelect={setDetailItem}
                onQuickIncrementEpisode={handleQuickIncrementEpisode}
                isDeletingId={isDeletingId}
                updatingId={updatingId}
                viewMode={viewMode}
                index={i}
                currentTimeMs={currentTimeMs}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Detail Modal */}
      <AnimatePresence>
        {detailItem && (
          <BingeDetailModal
            item={detailItem}
            currentTimeMs={currentTimeMs}
            updatingId={updatingId}
            isDeletingId={isDeletingId}
            onClose={() => setDetailItem(null)}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onQuickStatusChange={handleQuickStatusChange}
            onAdjustEpisode={handleAdjustEpisode}
          />
        )}
      </AnimatePresence>

      {/* Form Modal / Sheet */}
      <AnimatePresence>
        {showForm && (
          <BingeForm
            editingItem={editingItem}
            onSave={fetchItems}
            onClose={handleFormClose}
            tmdbEnabled={!!bingeSettings.tmdb_api_key}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
