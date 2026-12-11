"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import { Plus, RefreshCw, Settings2, Tv } from "lucide-react";
import type { BingeItem } from "./types";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import BingeMetrics from "./components/BingeMetrics";
import BingeFilters from "./components/BingeFilters";
import BingeCard from "./components/BingeCard";
import BingeForm from "./components/BingeForm";
import { pickNextUp } from "./components/helpers";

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
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState<number | null>(null);
  const [currentMonthAnchor, setCurrentMonthAnchor] = useState<Date | null>(
    null,
  );

  const { settings: bingeSettings, updateSettings } =
    useModuleSettings<BingeSettings>("bingeSettings", { tmdb_api_key: "" });
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [keySaved, setKeySaved] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchItems = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    setLoadError(null);

    try {
      const res = await fetch("/api/content?module_type=binge_item");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch");
      setItems(data.data || []);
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
    setEditingItem(item);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleDelete = useCallback(
    async (id: string) => {
      if (!confirm("Delete this item?")) return;
      setIsDeletingId(id);
      try {
        const res = await fetch(`/api/content/${id}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Delete failed");
        await fetchItems();
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : "Delete failed");
      } finally {
        setIsDeletingId(null);
      }
    },
    [fetchItems],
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

  const sortedItems = useMemo(() => {
    return [...items].sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
    );
  }, [items]);

  const nextUp = useMemo(() => pickNextUp(sortedItems, 3), [sortedItems]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortedItems.filter((item) => {
      if (statusFilter !== "all" && item.payload.status !== statusFilter)
        return false;
      if (typeFilter !== "all" && item.payload.type !== typeFilter)
        return false;
      if (!query) return true;
      const haystack =
        `${item.payload.title} ${item.payload.genre || ""} ${item.payload.platform || ""}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [sortedItems, statusFilter, typeFilter, searchQuery]);

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900 p-6">
        <div className="absolute -top-16 right-0 h-44 w-44 rounded-full bg-accent/20 blur-3xl" />
        <div className="absolute -bottom-16 left-1/4 h-44 w-44 rounded-full bg-accent/10 blur-3xl" />
        <div className="relative space-y-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-zinc-50">
                Binge
              </h1>
              <p className="text-zinc-400 mt-1">
                Track movies, series, documentaries, and anime — all in one
                place.
              </p>
            </div>
            <div className="flex items-center gap-2 md:pt-1">
              <button
                onClick={() => {
                  setShowKeyPanel((open) => !open);
                  setKeySaved(false);
                }}
                aria-label="Binge settings"
                aria-expanded={showKeyPanel}
                className="flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-2.5 rounded-xl text-sm transition-colors"
              >
                <Settings2 className="w-4 h-4" /> TMDB Key
              </button>
              <button
                onClick={handleOpenNewForm}
                className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-zinc-50 font-medium px-4 py-2.5 rounded-xl text-sm transition-colors"
              >
                <Plus className="w-4 h-4" /> Add Item
              </button>
            </div>
          </div>

          {/* Metrics */}
          <BingeMetrics items={items} monthAnchor={currentMonthAnchor} />
        </div>
      </div>

      {/* TMDB key settings */}
      <AnimatePresence>
        {showKeyPanel && (
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-medium text-zinc-200">
                TMDB metadata lookup
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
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
                className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              <button
                onClick={() => void handleSaveKey()}
                disabled={!keyInput.trim()}
                className="bg-success-muted hover:bg-success disabled:opacity-40 text-zinc-50 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors"
              >
                Save Key
              </button>
            </div>
            {keySaved && (
              <p className="text-xs text-success">TMDB key saved.</p>
            )}
          </div>
        )}
      </AnimatePresence>

      {/* Form */}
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

      {/* Next up: newest watchlist picks */}
      {!loading && nextUp.length > 0 && (
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2.5">
            Next up
          </h2>
          <div className="flex flex-wrap gap-2">
            {nextUp.map((item) => (
              <button
                key={item._id}
                onClick={() => handleEdit(item)}
                title="Open this item to start tracking it"
                className="flex items-center gap-2 bg-zinc-800/70 hover:bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-zinc-200 transition-colors"
              >
                <Tv className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="truncate max-w-48">{item.payload.title}</span>
                {item.payload.recommended_by && (
                  <span className="text-xs text-zinc-500 truncate max-w-28">
                    · {item.payload.recommended_by}
                  </span>
                )}
              </button>
            ))}
          </div>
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
        totalVisible={filtered.length}
        totalItems={items.length}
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
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-3 py-2 text-xs font-semibold transition-colors hover:bg-danger/10"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : null}

      {/* Item Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 animate-pulse space-y-3"
            >
              <div className="flex items-start gap-3">
                <SkeletonBlock className="w-14 h-20 rounded-lg shrink-0" />
                <div className="flex-1 space-y-2 pt-1">
                  <SkeletonBlock className="h-4 w-3/4" />
                  <SkeletonBlock className="h-3 w-1/2" />
                  <div className="flex gap-1.5 pt-1">
                    <SkeletonBlock className="h-4 w-14 rounded-full" />
                    <SkeletonBlock className="h-4 w-16 rounded-full" />
                  </div>
                </div>
              </div>
              <SkeletonBlock className="h-3 w-full" />
              <SkeletonBlock className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : loadError ? null : filtered.length === 0 ? (
        <div className="text-center text-zinc-500 py-14 border border-zinc-800 rounded-2xl bg-zinc-900/40">
          <Tv className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No items found for current filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          <AnimatePresence>
            {filtered.map((item, i) => (
              <BingeCard
                key={item._id}
                item={item}
                onEdit={handleEdit}
                onDelete={handleDelete}
                isDeletingId={isDeletingId}
                index={i}
                currentTimeMs={currentTimeMs}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
