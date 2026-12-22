"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FolderPlus,
  Gift,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
} from "lucide-react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { ContentListSkeleton } from "@/components/ui/Skeletons";
import Toast, { type ToastType } from "@/components/ui/Toast";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { cn } from "@/lib/utils";
import WishlistCard from "./components/WishlistCard";
import WishlistFilters from "./components/WishlistFilters";
import WishlistForm from "./components/WishlistForm";
import WishlistListModal from "./components/WishlistListModal";
import WishlistMetrics from "./components/WishlistMetrics";
import WishlistSettingsPanel from "./components/WishlistSettingsPanel";
import {
  computeListCounts,
  computeWishlistMetrics,
  filterAndSortWishlistItems,
  isActiveStatus,
} from "./helpers";
import {
  WISHLIST_DEFAULTS,
  type WishlistItem,
  type WishlistItemPayload,
  type WishlistList,
  type WishlistListPayload,
  type WishlistPriority,
  type WishlistSettings,
  type WishlistSortOption,
  type WishlistStatus,
} from "./types";

type ConfirmState =
  | { kind: "item"; id: string; label: string }
  | { kind: "list"; id: string; label: string }
  | null;

export default function WishlistAdminView() {
  const {
    settings,
    updateSettings,
    saving: settingsSaving,
  } = useModuleSettings<WishlistSettings>(
    "wishlistSettings",
    WISHLIST_DEFAULTS,
  );

  const [lists, setLists] = useState<WishlistList[]>([]);
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedListId, setSelectedListId] = useState<string>("all");
  const [showArchivedLists, setShowArchivedLists] = useState(false);
  const [statusFilter, setStatusFilter] = useState<
    WishlistStatus | "all" | "active"
  >("wanted");
  const [priorityFilter, setPriorityFilter] = useState<
    WishlistPriority | "all"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<WishlistSortOption>("priority");

  const [showSettings, setShowSettings] = useState(false);
  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItem, setEditingItem] = useState<WishlistItem | null>(null);
  const [itemFormError, setItemFormError] = useState("");
  const [isSavingItem, setIsSavingItem] = useState(false);

  const [showListModal, setShowListModal] = useState(false);
  const [editingList, setEditingList] = useState<WishlistList | null>(null);
  const [listModalError, setListModalError] = useState("");
  const [isSavingList, setIsSavingList] = useState(false);

  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: ToastType;
    isVisible: boolean;
  }>({ message: "", type: "success", isVisible: false });

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      setToast({ message, type, isVisible: true });
    },
    [],
  );

  const fetchData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setLoadError(null);
    try {
      const [listsRes, itemsRes] = await Promise.all([
        fetch("/api/content?module_type=wishlist_list"),
        fetch("/api/content?module_type=wishlist_item"),
      ]);
      const [listsBody, itemsBody] = await Promise.all([
        listsRes.json(),
        itemsRes.json(),
      ]);
      if (!listsRes.ok) {
        throw new Error(listsBody.error || "Failed to fetch wishlists");
      }
      if (!itemsRes.ok) {
        throw new Error(itemsBody.error || "Failed to fetch wishlist items");
      }
      setLists(listsBody.data || []);
      setItems(itemsBody.data || []);
    } catch (error) {
      console.error("Wishlist fetch failed:", error);
      setLoadError("Couldn't load your wishlists. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData(true);
  }, [fetchData]);

  const visibleLists = useMemo(
    () =>
      lists.filter((list) =>
        showArchivedLists ? true : !list.payload.is_archived,
      ),
    [lists, showArchivedLists],
  );

  const listTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const list of lists) {
      map.set(list._id, list.payload.title);
    }
    return map;
  }, [lists]);

  const listCounts = useMemo(
    () => computeListCounts(lists, items),
    [lists, items],
  );

  const unassignedCount = useMemo(
    () =>
      items.filter(
        (item) => !item.payload.list_id && isActiveStatus(item.payload.status),
      ).length,
    [items],
  );

  const activeList = useMemo(
    () =>
      selectedListId !== "all" && selectedListId !== "unassigned"
        ? (lists.find((list) => list._id === selectedListId) ?? null)
        : null,
    [lists, selectedListId],
  );

  const listScopedItems = useMemo(() => {
    if (selectedListId === "all") return items;
    if (selectedListId === "unassigned") {
      return items.filter((item) => !item.payload.list_id);
    }
    return items.filter((item) => item.payload.list_id === selectedListId);
  }, [items, selectedListId]);

  const metrics = useMemo(
    () => computeWishlistMetrics(listScopedItems),
    [listScopedItems],
  );

  const filteredItems = useMemo(
    () =>
      filterAndSortWishlistItems(items, {
        listId: selectedListId,
        status: statusFilter,
        priority: priorityFilter,
        category: categoryFilter,
        search: searchQuery,
        sortBy,
      }),
    [
      items,
      selectedListId,
      statusFilter,
      priorityFilter,
      categoryFilter,
      searchQuery,
      sortBy,
    ],
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>(settings.categories);
    for (const item of items) {
      if (item.payload.category) set.add(item.payload.category);
    }
    return Array.from(set);
  }, [items, settings.categories]);

  const hasActiveFilters =
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    categoryFilter !== "all" ||
    searchQuery.trim().length > 0;

  const clearFilters = () => {
    setStatusFilter("all");
    setPriorityFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
  };

  const handleSaveList = async (payload: WishlistListPayload, id?: string) => {
    setIsSavingList(true);
    setListModalError("");
    try {
      const response = await fetch(id ? `/api/content/${id}` : "/api/content", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          module_type: "wishlist_list",
          is_public: false,
          payload,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || "Failed to save wishlist");
      }
      setShowListModal(false);
      setEditingList(null);
      if (!id && body.data?._id) {
        setSelectedListId(String(body.data._id));
      }
      await fetchData();
      showToast(id ? "Wishlist updated" : "Wishlist created");
    } catch (error) {
      setListModalError(
        error instanceof Error ? error.message : "Failed to save wishlist",
      );
    } finally {
      setIsSavingList(false);
    }
  };

  const handleSaveItem = async (payload: WishlistItemPayload, id?: string) => {
    setIsSavingItem(true);
    setItemFormError("");
    try {
      const response = await fetch(id ? `/api/content/${id}` : "/api/content", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          module_type: "wishlist_item",
          is_public: false,
          payload,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || "Failed to save wish");
      }
      setShowItemForm(false);
      setEditingItem(null);
      await fetchData();
      showToast(id ? "Wish updated" : "Wish added");
    } catch (error) {
      setItemFormError(
        error instanceof Error ? error.message : "Failed to save wish",
      );
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleStatusChange = async (
    item: WishlistItem,
    nextStatus: WishlistStatus,
  ) => {
    setBusyItemId(item._id);
    try {
      const payload: WishlistItemPayload = {
        ...item.payload,
        status: nextStatus,
        ...(nextStatus === "purchased"
          ? {
              purchased_at:
                item.payload.purchased_at ?? new Date().toISOString(),
            }
          : {}),
      };
      const response = await fetch(`/api/content/${item._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || "Failed to update status");
      }
      await fetchData();
      showToast(
        nextStatus === "purchased"
          ? `Marked "${item.payload.title}" as purchased`
          : `Updated "${item.payload.title}"`,
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Failed to update status",
        "error",
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleMoveToList = async (
    item: WishlistItem,
    nextListId: string | undefined,
  ) => {
    setBusyItemId(item._id);
    try {
      const nextPayload: WishlistItemPayload = { ...item.payload };
      if (nextListId) {
        nextPayload.list_id = nextListId;
      } else {
        delete nextPayload.list_id;
      }
      const response = await fetch(`/api/content/${item._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: nextPayload }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || "Failed to move item");
      }
      await fetchData();
      showToast(
        nextListId
          ? `Moved to ${listTitleMap.get(nextListId) ?? "list"}`
          : "Moved to Unassigned",
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Failed to move item",
        "error",
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmState) return;
    const target = confirmState;
    try {
      if (target.kind === "item") {
        const res = await fetch(`/api/content/${target.id}`, {
          method: "DELETE",
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "Failed to delete item");
        showToast("Wish deleted");
      } else {
        const linkedItems = items.filter(
          (item) => item.payload.list_id === target.id,
        );
        for (const item of linkedItems) {
          const detachedPayload = { ...item.payload };
          delete detachedPayload.list_id;
          const detachRes = await fetch(`/api/content/${item._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ payload: detachedPayload }),
          });
          if (!detachRes.ok) {
            throw new Error("Failed to detach items before deleting list");
          }
        }
        const res = await fetch(`/api/content/${target.id}`, {
          method: "DELETE",
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "Failed to delete list");
        if (selectedListId === target.id) {
          setSelectedListId("all");
        }
        showToast("Wishlist deleted (items kept under Unassigned)");
      }
      await fetchData();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Delete failed",
        "error",
      );
    }
  };

  return (
    <div className="space-y-3 sm:space-y-6 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
              <Gift className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
                Wishlist
              </h1>
              <p className="hidden sm:block text-sm text-zinc-400">
                Organize multiple wishlists, target prices, and planned
                purchases.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-sm:[&_button]:min-h-11 max-sm:[&_button]:min-w-11 max-sm:[&_button]:justify-center max-sm:[&_button]:px-2">
          <button
            type="button"
            onClick={() => void fetchData(true)}
            aria-label="Refresh wishlists"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="max-sm:sr-only">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((prev) => !prev)}
            aria-expanded={showSettings}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
              showSettings
                ? "border-accent/30 bg-accent/15 text-accent"
                : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800",
            )}
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="max-sm:sr-only">Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingList(null);
              setListModalError("");
              setShowListModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
            New List
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setItemFormError("");
              setShowItemForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-accent-hover transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Wish
          </button>
        </div>
      </div>

      {showSettings && (
        <WishlistSettingsPanel
          settings={settings}
          saving={settingsSaving}
          onUpdate={updateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 flex items-center justify-between gap-3 text-sm text-danger"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchData(true)}
            className="px-3 py-1 rounded-lg border border-danger/40 text-xs font-semibold hover:bg-danger/20"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <ContentListSkeleton length={4} />
      ) : (
        <>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Wishlists"
                className="flex min-w-0 items-center gap-2 max-sm:overflow-x-auto max-sm:whitespace-nowrap max-sm:[&_button]:min-h-11 sm:flex-wrap"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedListId === "all"}
                  onClick={() => setSelectedListId("all")}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors",
                    selectedListId === "all"
                      ? "bg-accent text-zinc-950 border-accent"
                      : "bg-zinc-900/60 text-zinc-300 border-zinc-800 hover:bg-zinc-900",
                  )}
                >
                  All Wishes (
                  {items.filter((i) => isActiveStatus(i.payload.status)).length}
                  )
                </button>

                {visibleLists.map((list) => {
                  const count = listCounts.get(list._id) ?? {
                    active: 0,
                    total: 0,
                  };
                  const active = selectedListId === list._id;
                  return (
                    <button
                      key={list._id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedListId(list._id)}
                      className={cn(
                        "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1.5",
                        active
                          ? "bg-accent text-zinc-950 border-accent"
                          : "bg-zinc-900/60 text-zinc-300 border-zinc-800 hover:bg-zinc-900",
                      )}
                    >
                      <span>{list.payload.title}</span>
                      <span
                        className={cn(
                          "text-xs",
                          active ? "text-zinc-900" : "text-zinc-500",
                        )}
                      >
                        {count.active}
                      </span>
                    </button>
                  );
                })}

                {unassignedCount > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedListId === "unassigned"}
                    onClick={() => setSelectedListId("unassigned")}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors",
                      selectedListId === "unassigned"
                        ? "bg-accent text-zinc-950 border-accent"
                        : "bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:bg-zinc-900",
                    )}
                  >
                    Unassigned ({unassignedCount})
                  </button>
                )}
              </div>

              {lists.some((list) => list.payload.is_archived) && (
                <button
                  type="button"
                  onClick={() => setShowArchivedLists((v) => !v)}
                  className="text-xs text-zinc-400 hover:text-zinc-200"
                >
                  {showArchivedLists
                    ? "Hide archived lists"
                    : "Show archived lists"}
                </button>
              )}
            </div>

            {activeList && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-zinc-100">
                      {activeList.payload.title}
                    </h2>
                    {activeList.payload.occasion && (
                      <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-xs font-medium">
                        {activeList.payload.occasion}
                      </span>
                    )}
                    {activeList.payload.target_date && (
                      <span className="text-xs text-zinc-400">
                        Target: {activeList.payload.target_date}
                      </span>
                    )}
                    {activeList.payload.is_archived && (
                      <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 text-xs">
                        Archived
                      </span>
                    )}
                  </div>
                  {activeList.payload.description && (
                    <p className="text-xs text-zinc-400">
                      {activeList.payload.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingList(activeList);
                      setListModalError("");
                      setShowListModal(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit List
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        kind: "list",
                        id: activeList._id,
                        label: activeList.payload.title,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-xs font-medium text-zinc-400 hover:text-danger hover:bg-danger/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete List
                  </button>
                </div>
              </div>
            )}
          </div>

          <WishlistMetrics
            metrics={metrics}
            activeList={activeList}
            settings={settings}
          />

          <WishlistFilters
            metrics={metrics}
            statusFilter={statusFilter}
            onStatusChange={setStatusFilter}
            priorityFilter={priorityFilter}
            onPriorityChange={setPriorityFilter}
            categoryFilter={categoryFilter}
            onCategoryChange={setCategoryFilter}
            categories={availableCategories}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            onSortChange={setSortBy}
          />

          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center space-y-3">
              <Gift
                className="w-8 h-8 text-zinc-500 mx-auto"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-zinc-200">
                  {items.length === 0
                    ? "Your wishlist is empty"
                    : listScopedItems.length === 0
                      ? "No wishes in this list yet"
                      : "No wishes match the current filters"}
                </p>
                <p className="text-xs text-zinc-500">
                  {items.length === 0
                    ? "Create a list or add your first wish to start tracking."
                    : listScopedItems.length === 0
                      ? "Add a wish to this list to start tracking."
                      : "Try switching status tabs or clearing search filters."}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setItemFormError("");
                    setShowItemForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-accent-hover"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Wish
                </button>
                {listScopedItems.length > 0 && hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    Clear filters
                  </button>
                )}
                {lists.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingList(null);
                      setListModalError("");
                      setShowListModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    New List
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredItems.map((item) => (
                <WishlistCard
                  key={item._id}
                  item={item}
                  lists={lists}
                  listTitle={
                    item.payload.list_id
                      ? listTitleMap.get(item.payload.list_id)
                      : undefined
                  }
                  showListBadge={selectedListId === "all"}
                  settings={settings}
                  isBusy={busyItemId === item._id}
                  onEdit={(target) => {
                    setEditingItem(target);
                    setItemFormError("");
                    setShowItemForm(true);
                  }}
                  onDelete={(id) =>
                    setConfirmState({
                      kind: "item",
                      id,
                      label: item.payload.title,
                    })
                  }
                  onStatusChange={handleStatusChange}
                  onMoveToList={handleMoveToList}
                />
              ))}
            </div>
          )}
        </>
      )}

      <WishlistForm
        isOpen={showItemForm}
        editingItem={editingItem}
        lists={lists}
        defaultListId={
          selectedListId !== "all" && selectedListId !== "unassigned"
            ? selectedListId
            : undefined
        }
        settings={settings}
        isSubmitting={isSavingItem}
        error={itemFormError}
        onClose={() => {
          setShowItemForm(false);
          setEditingItem(null);
        }}
        onSubmit={handleSaveItem}
      />

      <WishlistListModal
        isOpen={showListModal}
        editingList={editingList}
        settings={settings}
        isSubmitting={isSavingList}
        error={listModalError}
        onClose={() => {
          setShowListModal(false);
          setEditingList(null);
        }}
        onSubmit={handleSaveList}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={
          confirmState?.kind === "list" ? "Delete wishlist" : "Delete wish"
        }
        description={
          confirmState?.kind === "list"
            ? `Delete "${confirmState.label}"? Any wishes in this list will be kept as Unassigned.`
            : `Are you sure you want to delete "${confirmState?.label ?? ""}"?`
        }
        confirmLabel="Delete"
        onConfirm={() => void handleDeleteConfirmed()}
        onClose={() => setConfirmState(null)}
      />

      <Toast
        {...toast}
        onClose={() =>
          setToast((current) => ({ ...current, isVisible: false }))
        }
      />
    </div>
  );
}
