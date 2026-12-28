"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Plus,
  BookOpen,
  Settings,
  Ellipsis,
  ListCollapse,
  RefreshCw,
  ChartColumn,
  X,
} from "lucide-react";
import Dialog, { useDialogAccessibility } from "@/components/ui/Dialog";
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
import { ReadingItemCard, menuItem } from "./components/ReadingItemCard";
import { ReadingFilters } from "./components/ReadingFilters";
import { getQueue, initialFilters, recommend, type Filters } from "./queue";

import { useQueuePreferences } from "./useQueuePreferences";
import ActionMenu from "@/components/ui/ActionMenu";
import Toast from "@/components/ui/Toast";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";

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

  const [filters, setFilters] = useState(initialFilters);
  const [choice, setChoice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    message: string;
    error?: boolean;
    undo?: ReadingItem;
  } | null>(null);
  const dismiss = useCallback(() => setNotice(null), []);
  const { compact, toggleCompact, snoozed, snooze } = useQueuePreferences();
  const list = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.("(min-width: 1024px)");
    if (!media) return;
    const resize = () => setWide(media.matches);
    resize();
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);

  const [editingItem, setEditingItem] = useState<ReadingItem | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTogglingId, setIsTogglingId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");

  const allTypes = useMemo(() => {
    const configured = Array.isArray(settings.types) ? settings.types : [];
    return configured.length > 0 ? configured : READING_DEFAULTS.types;
  }, [settings.types]);

  const filterTypes = useMemo(() => {
    const types = new Set(allTypes);
    for (const item of items) {
      types.add(item.payload.type);
    }
    return Array.from(types);
  }, [allTypes, items]);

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
          ...(!id && { is_public: false }),
          payload,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error || `Failed to ${id ? "update" : "save"} item`,
        );

      setNotice({ message: id ? "Changes saved" : "Link saved" });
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

  const toggleRead = async (item: ReadingItem, restore?: ReadingItem) => {
    if (isTogglingId || isDeletingId || isSubmitting) return;
    setNotice(null);
    setIsTogglingId(item._id);
    try {
      const payload = {
        ...item.payload,
        is_read: restore ? restore.payload.is_read : !item.payload.is_read,
        read_at: restore
          ? restore.payload.read_at
          : !item.payload.is_read
            ? new Date().toISOString()
            : undefined,
      };

      const res = await fetch(`/api/content/${item._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update item");
      await fetchItems();
      setNotice({
        message: payload.is_read ? "Marked as read" : "Marked as unread",
        undo: restore ? undefined : item,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to toggle status";
      setNotice({ message, error: true });
    } finally {
      setIsTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setNotice(null);
    setIsDeletingId(id);
    try {
      const res = await fetch(`/api/content/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      await fetchItems();
      setNotice({ message: "Link deleted" });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete";
      setNotice({ message, error: true });
    } finally {
      setIsDeletingId(null);
    }
  };

  const { rows, counts } = useMemo(
    () => getQueue(items, filters),
    [items, filters],
  );
  const { next, alternate, ordered } = useMemo(() => {
    if (filters.status !== "unread" || filters.sort !== "priority")
      return { ordered: rows, next: undefined, alternate: undefined };
    return recommend(rows, snoozed, choice);
  }, [rows, filters, snoozed, choice]);
  function changeFilters(value: Filters) {
    setChoice(null);
    setFilters(value);
  }
  function edit(item: ReadingItem | null) {
    if (isSubmitting || editingItem || isTogglingId || isDeletingId) return;
    setNotice(null);
    setEditingItem(item);
    setFormError("");
    setShowForm(true);
  }
  function closeForm() {
    if (isSubmitting) return;
    setShowForm(false);
    setEditingItem(null);
  }

  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.isComposing ||
        document.querySelector('[aria-modal="true"]')
      )
        return;
      const target = event.target;
      if (
        !(target instanceof HTMLElement) ||
        (target !== document.body && !target.matches("[data-reading-link]"))
      )
        return;
      const links = Array.from(
        list.current?.querySelectorAll<HTMLAnchorElement>(
          "[data-reading-link][href]",
        ) ?? [],
      );
      const index = links.findIndex((link) => link === target);
      if (event.key === "m" && index >= 0 && !event.repeat) {
        event.preventDefault();
        target
          .closest("article")
          ?.querySelector<HTMLButtonElement>("[data-read-toggle]")
          ?.click();
      } else if (links.length && (event.key === "j" || event.key === "k")) {
        event.preventDefault();
        const nextIndex =
          event.key === "j"
            ? Math.min(index + 1, links.length - 1)
            : index < 0
              ? links.length - 1
              : Math.max(0, index - 1);
        links[nextIndex].focus();
      }
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, []);

  // Keep the same form mounted when iPad orientation or Split View changes.
  const panel = wide && !!editingItem;
  const urlRef = useRef<HTMLInputElement>(null);
  const editor = useDialogAccessibility({
    isOpen: showForm && !panel,
    onClose: closeForm,
    initialFocusRef: urlRef,
  });
  if (loading && !items.length) return <AdminModuleSkeleton />;

  const form = showForm && (
    <ReadingForm
      key={editingItem?._id ?? "new"}
      urlRef={urlRef}
      initialData={editingItem}
      allTypes={allTypes}
      defaultPriority={settings.defaultPriority}
      defaultType={settings.defaultType}
      onSubmit={handleFormSubmit}
      onCancel={closeForm}
      isSubmitting={isSubmitting}
      formError={formError}
    />
  );
  const limited =
    filters.query.trim() || filters.type || filters.priority || filters.tag;
  const undo = notice?.undo;
  return (
    <div
      className={cn(
        "mx-auto max-sm:-mx-3",
        panel ? "max-w-6xl" : "max-w-[1060px]",
      )}
    >
      <div className="mb-4 flex items-center gap-1 sm:gap-3">
        <h1 className="mr-auto text-xl font-bold tracking-tight sm:text-[28px]">
          Reading Queue
        </h1>
        <button
          onClick={() => edit(null)}
          disabled={panel || isSubmitting || !!isTogglingId || !!isDeletingId}
          aria-label="Add link"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-zinc-50 px-3 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 sm:px-4"
        >
          <Plus className="size-4" />
          Add<span className="hidden sm:inline">link</span>
        </button>
        <ActionMenu label="Queue options" icon={Ellipsis}>
          <button className={menuItem} onClick={() => setShowInsights(true)}>
            <ChartColumn /> Insights
          </button>
          <button className={menuItem} onClick={toggleCompact}>
            <ListCollapse />
            {compact ? "Comfortable rows" : "Compact rows"}
          </button>
          <button className={menuItem} onClick={() => setShowSettings(true)}>
            <Settings /> Reading settings
          </button>
        </ActionMenu>
      </div>
      {loadError ? (
        <div
          role="alert"
          aria-labelledby="reading-load-error-message"
          className="mb-3 flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger-muted/20 p-4 text-sm text-danger sm:flex-row sm:items-center sm:justify-between"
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

      <div className="flex items-start gap-5">
        <div
          className={cn(
            "@container min-w-0 flex-1",
            (!loadError || items.length > 0) && "surface px-2 pb-2 sm:px-5",
          )}
        >
          {(!loadError || items.length > 0) && (
            <div className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-20 rounded-t-xl border-b border-[var(--hairline)] bg-[var(--surface)] px-2 py-3 lg:top-0">
              <ReadingFilters
                filters={filters}
                onChange={changeFilters}
                counts={counts}
                allTypes={filterTypes}
                allUniqueTags={allUniqueTags}
              />
            </div>
          )}
          {ordered.length === 0 ? (
            !loadError && (
              <div className="px-4 py-16 text-center text-sm text-zinc-400">
                <BookOpen className="mx-auto mb-4 size-8 text-zinc-500" />
                <p className="font-medium text-zinc-200">
                  {!items.length
                    ? "Save your first link"
                    : limited
                      ? "No links match these filters"
                      : filters.status === "read"
                        ? "Read links will appear here"
                        : "You’re all caught up"}
                </p>
                {!items.length ? (
                  <button
                    onClick={() => edit(null)}
                    className="min-h-11 underline underline-offset-4"
                  >
                    Add a link
                  </button>
                ) : (
                  <button
                    className="min-h-11 underline underline-offset-4"
                    onClick={() =>
                      changeFilters({ ...initialFilters, status: "all" })
                    }
                  >
                    Show all links
                  </button>
                )}
              </div>
            )
          ) : (
            <div
              ref={list}
              className="mt-2 divide-y divide-[var(--hairline)]"
              role="list"
              aria-label="Saved links"
            >
              {ordered.map((item) => (
                <div
                  key={item._id}
                  role="listitem"
                  className={item === next ? "border-none pb-1" : undefined}
                >
                  <ReadingItemCard
                    item={item}
                    next={item === next}
                    selected={item._id === editingItem?._id}
                    locked={
                      !!editingItem ||
                      isSubmitting ||
                      !!isTogglingId ||
                      !!isDeletingId
                    }
                    compact={compact}
                    snoozed={snoozed.includes(item._id)}
                    onSuggest={
                      item === next && alternate
                        ? () => setChoice(alternate._id)
                        : undefined
                    }
                    onSnooze={
                      !item.payload.is_read &&
                      (item === next || snoozed.includes(item._id))
                        ? () => {
                            snooze(item._id);
                            setChoice(null);
                            setNotice({
                              message: snoozed.includes(item._id)
                                ? "Suggestions resumed"
                                : "Snoozed until tomorrow on this device",
                            });
                          }
                        : undefined
                    }
                    onNotify={(message, error) => setNotice({ message, error })}
                    onToggleRead={toggleRead}
                    onEdit={edit}
                    onDelete={setPendingDelete}
                    isToggling={isTogglingId === item._id}
                    isDeleting={isDeletingId === item._id}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
        {showForm && (
          <div
            className={cn(
              panel
                ? "sticky top-4 w-[36%] min-w-[310px] max-w-sm"
                : "fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4",
              !panel && editingItem && "sm:justify-end",
            )}
          >
            {!panel && (
              <button
                aria-label="Close dialog"
                tabIndex={-1}
                className="absolute inset-0 bg-zinc-950/60 backdrop-blur-sm"
                onClick={closeForm}
              />
            )}
            <div
              ref={editor}
              role={panel ? "complementary" : "dialog"}
              aria-modal={panel ? undefined : true}
              aria-label={editingItem ? "Edit link" : "Add link"}
              className="surface relative max-h-[92dvh] w-full max-w-md overflow-y-auto pb-[env(safe-area-inset-bottom)] max-sm:rounded-b-none"
            >
              {form}
            </div>
          </div>
        )}
      </div>
      <Dialog
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        aria-label="Reading settings"
        className="max-h-[88dvh] overflow-auto rounded-2xl"
      >
        <button
          className="absolute right-3 top-3 grid size-11 place-items-center rounded-xl hover:bg-zinc-800"
          aria-label="Close settings"
          onClick={() => setShowSettings(false)}
        >
          <X className="size-5" />
        </button>
        <ReadingSettingsView
          settings={settings}
          updateSettings={updateSettings}
          saving={settingsSaving}
          allTypes={allTypes}
        />
      </Dialog>
      <ConfirmDialog
        isOpen={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        title="Delete link?"
        description="This will permanently remove the saved link and its notes."
        confirmLabel="Delete"
        onConfirm={() => {
          if (pendingDelete) void handleDelete(pendingDelete);
        }}
      />
      <Toast
        isVisible={!!notice}
        type={notice?.error ? "error" : "success"}
        message={notice?.message ?? ""}
        onClose={dismiss}
        action={
          undo
            ? {
                label: "Undo",
                onClick: () => {
                  const item = items.find((i) => i._id === undo._id);
                  if (item) void toggleRead(item, undo);
                },
              }
            : undefined
        }
        duration={undo ? 6000 : 3000}
      />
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
