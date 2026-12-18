"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Plus,
  BookOpen,
  Settings,
  Sparkles,
  RefreshCw,
  ChartColumn,
  X,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import {
  ReadingItem,
  READING_DEFAULTS,
  ReadingPayload,
  ReadingSettings,
} from "./types";
import { ReadingMetrics } from "./components/ReadingMetrics";
import { ReadingSettingsView } from "./components/ReadingSettingsView";
import { ReadingForm } from "./components/ReadingForm";
import { ReadingItemCard } from "./components/ReadingItemCard";
import { ReadingFilters } from "./components/ReadingFilters";
import { PRIORITY_ORDER, parseIsoDate } from "./utils";
import { AnimatePresence, motion } from "framer-motion";
import {
  AdminModuleSkeleton,
  ContentListSkeleton,
} from "@/components/ui/Skeletons";

export default function ReadingAdminView() {
  const {
    settings,
    updateSettings,
    saving: settingsSaving,
  } = useModuleSettings<ReadingSettings>("readingSettings", READING_DEFAULTS);

  const [showSettings, setShowSettings] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [items, setItems] = useState<ReadingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>("unread");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [editingItem, setEditingItem] = useState<ReadingItem | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTogglingId, setIsTogglingId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");

  const allTypes = useMemo(() => {
    const configured = Array.isArray(settings.types) ? settings.types : [];
    return configured.length > 0 ? configured : READING_DEFAULTS.types;
  }, [settings.types]);

  const allUniqueTags = useMemo(() => {
    const tags = new Set<string>();
    items.forEach((item) => {
      item.payload.tags?.forEach((tag) => tags.add(tag));
    });
    return Array.from(tags).sort();
  }, [items]);

  const fetchItems = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    setLoadError(null);

    try {
      const response = await fetch("/api/content?module_type=reading_item");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to fetch items");
      setItems(data.data || []);
    } catch (err: unknown) {
      console.error("fetchItems failed:", err);
      setLoadError("Couldn't load your reading queue. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchItems(true);
  }, [fetchItems]);

  const handleFormSubmit = async (payload: ReadingPayload, id?: string) => {
    setIsSubmitting(true);
    setFormError("");
    try {
      const method = id ? "PUT" : "POST";
      const endpoint = id ? `/api/content/${id}` : "/api/content";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          module_type: "reading_item",
          is_public: false,
          payload,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error || `Failed to ${id ? "update" : "save"} item`,
        );

      setEditingItem(null);
      setShowForm(false);
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save";
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleRead = async (item: ReadingItem) => {
    setIsTogglingId(item._id);
    try {
      const payload = {
        ...item.payload,
        is_read: !item.payload.is_read,
        read_at: !item.payload.is_read ? new Date().toISOString() : undefined,
      };

      const res = await fetch(`/api/content/${item._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update item");
      await fetchItems();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to toggle status";
      alert(message);
    } finally {
      setIsTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this item?")) return;
    setIsDeletingId(id);
    try {
      const res = await fetch(`/api/content/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete";
      alert(message);
    } finally {
      setIsDeletingId(null);
    }
  };

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return [...items]
      .filter((item) => {
        if (statusFilter === "unread" && item.payload.is_read) return false;
        if (statusFilter === "read" && !item.payload.is_read) return false;
        if (typeFilter !== "all" && item.payload.type !== typeFilter)
          return false;
        if (tagFilter !== "all" && !item.payload.tags?.includes(tagFilter))
          return false;
        if (!query) return true;

        const tagsString = (item.payload.tags || []).join(" ");
        const haystack =
          `${item.payload.title} ${item.payload.source_domain || ""} ${item.payload.type} ${item.payload.notes || ""} ${tagsString}`.toLowerCase();
        return haystack.includes(query);
      })
      .sort((a, b) => {
        const prioritySort =
          (PRIORITY_ORDER[a.payload.priority] ?? 1) -
          (PRIORITY_ORDER[b.payload.priority] ?? 1);
        if (prioritySort !== 0) return prioritySort;
        const aCreated = parseIsoDate(a.created_at);
        const bCreated = parseIsoDate(b.created_at);
        if (aCreated === null && bCreated === null) return 0;
        if (aCreated === null) return 1;
        if (bCreated === null) return -1;
        return bCreated - aCreated;
      });
  }, [items, statusFilter, typeFilter, searchQuery, tagFilter]);

  const stats = useMemo(() => {
    const total = items.length;
    const unread = items.filter((item) => !item.payload.is_read).length;
    const highPriorityUnread = items.filter(
      (item) => !item.payload.is_read && item.payload.priority === "high",
    ).length;
    const read = items.filter((item) => item.payload.is_read).length;
    return { total, unread, highPriorityUnread, read };
  }, [items]);

  if (loading && items.length === 0) {
    return <AdminModuleSkeleton />;
  }

  const readNext = () => {
    const unreadHigh = items.filter(
      (i) => !i.payload.is_read && i.payload.priority === "high",
    );
    const source =
      unreadHigh.length > 0
        ? unreadHigh
        : items.filter((i) => !i.payload.is_read);

    if (source.length === 0) {
      alert("No unread items in your queue!");
      return;
    }

    const random = source[Math.floor(Math.random() * source.length)];
    window.open(random.payload.url, "_blank");
  };

  return (
    <div className="animate-fade-in-up space-y-4 sm:space-y-5">
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-zinc-800 bg-zinc-900 p-3.5 sm:p-5">
        <div className="pointer-events-none absolute -top-16 right-0 h-44 w-44 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-accent/10 blur-3xl" />

        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-50">
              Reading Queue
            </h1>
            <p className="text-zinc-400 mt-0.5 text-xs sm:text-sm truncate">
              {stats.total} {stats.total === 1 ? "item" : "items"} ·{" "}
              {stats.unread} unread
              {stats.highPriorityUnread > 0
                ? ` · ${stats.highPriorityUnread} high priority`
                : ""}{" "}
              · {stats.read} read
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setShowInsights(true)}
              aria-label="Insights"
              title="Reading insights"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs sm:text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 transition-colors shrink-0"
            >
              <ChartColumn className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Insights</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              aria-label="Reading settings"
              aria-expanded={showSettings}
              title="Settings"
              className={cn(
                "inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-2 text-sm transition-colors shrink-0",
                showSettings
                  ? "border-accent/30 bg-accent/15 text-accent"
                  : "border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100",
              )}
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={readNext}
              className="flex items-center justify-center flex-1 min-w-[110px] sm:flex-none gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium px-3.5 py-2 min-h-[44px] rounded-xl text-sm transition-colors border border-zinc-700 whitespace-nowrap"
              title="Open a random unread item"
            >
              <Sparkles className="w-4 h-4 text-accent shrink-0" /> Read Next
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setShowForm(true);
              }}
              className="flex items-center justify-center flex-1 min-w-[110px] sm:flex-none gap-2 bg-accent hover:bg-accent-hover text-zinc-50 font-medium px-4 py-2 min-h-[44px] rounded-xl text-sm transition-all shadow-lg shadow-accent/20 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" /> Add Item
            </button>
          </div>
        </div>
      </div>

      {loadError ? (
        <div
          role="alert"
          aria-labelledby="reading-load-error-message"
          className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger-muted/20 p-4 text-sm text-danger sm:flex-row sm:items-center sm:justify-between"
        >
          <span id="reading-load-error-message">{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchItems(true)}
            disabled={loading}
            aria-label={
              loading ? "Retrying reading queue" : "Retry loading reading queue"
            }
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-3 py-2 text-xs font-semibold transition-colors hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={cn("h-4 w-4", loading && "animate-spin")}
            />
            {loading ? "Retrying…" : "Retry"}
          </button>
        </div>
      ) : null}

      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <ReadingSettingsView
              settings={settings}
              updateSettings={updateSettings}
              saving={settingsSaving}
              allTypes={allTypes}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <ReadingForm
              key={editingItem?._id || "new"}
              initialData={editingItem}
              allTypes={allTypes}
              defaultPriority={settings.defaultPriority}
              defaultType={settings.defaultType}
              onSubmit={handleFormSubmit}
              onCancel={() => {
                setShowForm(false);
                setEditingItem(null);
              }}
              isSubmitting={isSubmitting}
              formError={formError}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {loadError && items.length === 0 ? null : (
        <ReadingFilters
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          typeFilter={typeFilter}
          setTypeFilter={setTypeFilter}
          tagFilter={tagFilter}
          setTagFilter={setTagFilter}
          allTypes={allTypes}
          allUniqueTags={allUniqueTags}
          totalVisible={filtered.length}
          totalItems={items.length}
        />
      )}

      <div className="relative">
        {loading && items.length > 0 && (
          <div className="absolute inset-0 bg-zinc-950/20 backdrop-blur-[2px] z-10 flex items-center justify-center rounded-2xl">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-2xl flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-accent animate-spin" />
              <span className="text-xs font-bold text-zinc-200 uppercase tracking-widest">
                Refining Queue
              </span>
            </div>
          </div>
        )}

        {loading && items.length === 0 ? (
          <ContentListSkeleton length={4} />
        ) : loadError && items.length === 0 ? null : filtered.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center text-zinc-500 py-14 border border-zinc-800 rounded-2xl bg-zinc-900/40"
          >
            <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p>Queue is empty for current filters.</p>
          </motion.div>
        ) : (
          <div className="space-y-2">
            <AnimatePresence mode="popLayout">
              {filtered.map((item) => (
                <ReadingItemCard
                  key={item._id}
                  item={item}
                  onToggleRead={toggleRead}
                  onEdit={(item) => {
                    setEditingItem(item);
                    setShowForm(true);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onDelete={handleDelete}
                  isToggling={isTogglingId === item._id}
                  isDeleting={isDeletingId === item._id}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <Dialog
        isOpen={showInsights}
        onClose={() => setShowInsights(false)}
        aria-labelledby="reading-insights-title"
        containerClassName="items-end p-0 md:items-center md:justify-center md:p-4"
        backdropClassName="bg-zinc-950/80 backdrop-blur-md"
        className="w-full max-h-[85vh] overflow-y-auto rounded-b-none rounded-t-3xl border-zinc-800/60 bg-zinc-950/95 backdrop-blur-2xl md:max-w-3xl md:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800/60 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
              <ChartColumn className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="reading-insights-title"
                className="text-lg font-bold tracking-tight text-zinc-100"
              >
                Reading Insights
              </h2>
              <p className="text-xs text-zinc-500 truncate">
                Queue totals, unread backlog, high-priority items, and read rate
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowInsights(false)}
            aria-label="Close insights"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100 transition-colors md:h-10 md:w-10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6">
          <ReadingMetrics items={items} loading={loading} />
        </div>
      </Dialog>
    </div>
  );
}
