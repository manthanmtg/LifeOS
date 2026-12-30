"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bell,
  ChartColumn,
  ChevronRight,
  Ellipsis,
  Heart,
  Inbox,
  CircleCheck,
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
import ActionMenu from "@/components/ui/ActionMenu";
import Dialog from "@/components/ui/Dialog";
import WishlistFolder, {
  appearance,
  folderIcons,
  wishCount,
} from "./components/WishlistFolder";
import WishlistReminders from "./components/WishlistReminders";
import WishlistCard, { WishDetail } from "./components/WishlistCard";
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

  const [selectedListId, setSelectedListId] = useState("home");
  const home = selectedListId === "home";
  const [rows, setRows] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [detail, setDetail] = useState<{ id: string; actions: boolean } | null>(
    null,
  );
  const [reminder, setReminder] = useState<WishlistItem | null | undefined>();
  const selectedItem = items.find((item) => item._id === detail?.id);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("wish");
    if (id) setDetail({ id, actions: false });
    try {
      setRows(localStorage.getItem("wishlist.view") === "list");
    } catch {
      /* storage unavailable */
    }
  }, []);
  function toggleView() {
    setRows(!rows);
    try {
      localStorage.setItem("wishlist.view", rows ? "grid" : "list");
    } catch {
      /* preferences are optional */
    }
  }
  function closeDetail() {
    setDetail(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("wish")) {
      url.searchParams.delete("wish");
      window.history.replaceState(window.history.state, "", url);
    }
  }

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
    action?: { label: string; onClick: () => void };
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
    if (selectedListId === "all" || selectedListId === "home") return items;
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
      home && !searchQuery.trim()
        ? []
        : filterAndSortWishlistItems(items, {
            listId: home ? "all" : selectedListId,
            status: home ? "all" : statusFilter,
            priority: priorityFilter,
            category: categoryFilter,
            search: searchQuery,
            sortBy,
          }),
    [
      items,
      home,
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

  function navigate(id: string, status: WishlistStatus = "wanted") {
    clearFilters();
    setSelectedListId(id);
    setStatusFilter(status);
  }
  function openList(list: WishlistList | null) {
    setEditingList(list);
    setListModalError("");
    setShowListModal(true);
  }
  function openWish(item: WishlistItem | null) {
    setEditingItem(item);
    setItemFormError("");
    setShowItemForm(true);
  }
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
        navigate(String(body.data._id));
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
      if (!id) navigate(payload.list_id ?? "unassigned", payload.status);
      showToast(id ? "Wish updated" : "Wish added");
    } catch (error) {
      setItemFormError(
        error instanceof Error ? error.message : "Failed to save wish",
      );
    } finally {
      setIsSavingItem(false);
    }
  };

  async function saveChange(
    item: WishlistItem,
    payload: WishlistItemPayload,
    message: string,
    undo = false,
  ) {
    setBusyItemId(item._id);
    try {
      const response = await fetch("/api/content/" + item._id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      if (!response.ok)
        throw new Error(
          (await response.json()).error || "Failed to update wish",
        );
      setItems((current) =>
        current.map((w) => (w._id === item._id ? { ...w, payload } : w)),
      );
      closeDetail();
      setReminder(undefined);
      setToast({
        isVisible: true,
        type: "success",
        message,
        action: undo
          ? {
              label: "Undo",
              onClick: () =>
                void saveChange(item, item.payload, "Change undone"),
            }
          : undefined,
      });
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Failed to update wish",
        "error",
      );
    } finally {
      setBusyItemId(null);
    }
  }
  function changeStatus(item: WishlistItem, status: WishlistStatus) {
    const payload = { ...item.payload, status };
    delete payload.reminder_date;
    if (status === "purchased") payload.purchased_at = new Date().toISOString();
    else delete payload.purchased_at;
    return saveChange(item, payload, "Moved to " + status, true);
  }
  async function saveReminder(item: WishlistItem, date?: string) {
    const payload = { ...item.payload };
    if (date) payload.reminder_date = date;
    else delete payload.reminder_date;
    await saveChange(
      item,
      payload,
      date ? "Reminder saved" : "Reminder removed",
    );
  }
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
          navigate("home");
        }
        showToast("Wishlist deleted (items kept in Inbox)");
      }
      await fetchData();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Delete failed",
        "error",
      );
    }
  };

  const previews = useMemo(() => {
    const groups = new Map<string, WishlistItem[]>();
    for (const item of items) {
      const id = item.payload.list_id;
      if (!id || item.payload.status !== "wanted") continue;
      const group = groups.get(id) ?? [];
      if (group.length < 2) group.push(item);
      groups.set(id, group);
    }
    return groups;
  }, [items]);
  const searching = home && Boolean(searchQuery.trim());
  const folders = visibleLists.filter((list) =>
    list.payload.title.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );
  const title = home
    ? "Wishlist"
    : (activeList?.payload.title ??
      (selectedListId === "unassigned" ? "Inbox" : "All wishes"));
  const Icon = home
    ? Gift
    : activeList
      ? folderIcons[appearance(activeList.payload).icon]
      : selectedListId === "unassigned"
        ? Inbox
        : Heart;
  const actionClass =
    "flex w-full min-h-11 items-center gap-2 rounded-lg px-3 text-sm hover:bg-zinc-800 [&_svg]:size-4";
  const shortcuts = [
    {
      id: "all",
      label: "All wishes",
      count: metrics.activeCount,
      icon: Heart,
      style: "bg-accent/10 text-accent",
    },
    {
      id: "unassigned",
      label: "Inbox",
      count: unassignedCount,
      icon: Inbox,
      style: "bg-warning/10 text-warning",
    },
    {
      id: "purchased",
      label: "Purchased",
      count: metrics.purchasedCount,
      icon: CircleCheck,
      style: "bg-success/10 text-success",
    },
  ];
  const hasReminders = useMemo(
    () =>
      items.some(
        (i) => i.payload.status === "wanted" && i.payload.reminder_date,
      ),
    [items],
  );
  const newList = (
    <button
      type="button"
      onClick={() => openList(null)}
      className="flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-accent hover:text-accent-hover"
    >
      <FolderPlus className="size-4" aria-hidden="true" />
      New list
    </button>
  );
  return (
    <div className="@container space-y-4">
      {!home && (
        <button
          onClick={() => navigate("home")}
          className="flex min-h-11 items-center gap-2 text-sm text-zinc-400 hover:text-accent"
        >
          <ArrowLeft className="size-4" />
          All lists
        </button>
      )}
      <div
        className={cn(
          "min-w-0",
          !home && "@4xl:grid @4xl:grid-cols-[12rem_minmax(0,1fr)] @4xl:gap-7",
        )}
      >
        {!home && (
          <nav
            aria-label="Wishlists"
            className="hidden border-r border-zinc-800 pr-4 @4xl:block"
          >
            {[
              { id: "all", name: "All wishes", icon: Heart },
              { id: "unassigned", name: "Inbox", icon: Inbox },
              ...visibleLists.map((list) => ({
                id: list._id,
                name: list.payload.title,
                icon: folderIcons[appearance(list.payload).icon],
              })),
            ].map(({ id, name, icon: ListIcon }) => (
              <button
                key={id}
                onClick={() => navigate(id)}
                aria-current={selectedListId === id ? "page" : undefined}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-zinc-300 hover:bg-zinc-900 aria-current:bg-accent/10 aria-current:text-accent"
              >
                <ListIcon className="size-4 shrink-0" />
                <span className="flex-1 [overflow-wrap:anywhere]">{name}</span>
                {listCounts.get(id)?.active}
              </button>
            ))}
            {newList}
          </nav>
        )}
        <div className="min-w-0 space-y-4">
          <header className="flex items-center gap-1 sm:gap-2">
            <span className="mr-1 hidden size-11 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent @md:grid">
              <Icon className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold tracking-tight text-zinc-50 [overflow-wrap:anywhere] sm:text-2xl">
                {title}
              </h1>
              <p className="text-xs text-zinc-400 sm:text-sm">
                {home &&
                  visibleLists.length +
                    " " +
                    (visibleLists.length === 1 ? "list" : "lists") +
                    " · "}
                {wishCount(metrics.activeCount)}
                {activeList?.payload.is_archived && " · Archived"}
              </p>
            </div>
            <button
              type="button"
              aria-label="Notifications"
              aria-describedby={
                hasReminders ? "wishlist-notifications-hint" : undefined
              }
              title="Notifications"
              onClick={() => setReminder(null)}
              className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-zinc-800 bg-zinc-900 hover:text-accent"
            >
              <Bell className="size-5" aria-hidden="true" />
              {hasReminders && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 size-2 rounded-full bg-accent"
                  />
                  <span id="wishlist-notifications-hint" className="sr-only">
                    Active reminders set
                  </span>
                </>
              )}
            </button>
            <button
              onClick={() => openWish(null)}
              className="flex min-h-11 min-w-11 justify-center shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3 text-sm font-bold text-zinc-950 hover:bg-accent-hover sm:px-4"
            >
              <Plus className="size-4" />
              <span className="max-[360px]:sr-only">Add wish</span>
            </button>
            <ActionMenu label="Wishlist options" icon={Ellipsis}>
              {activeList && (
                <button
                  className={actionClass}
                  onClick={() => openList(activeList)}
                >
                  <Pencil />
                  Edit list
                </button>
              )}
              <button
                className={actionClass}
                onClick={() => setShowInsights(true)}
              >
                <ChartColumn />
                Insights
              </button>
              <button
                className={actionClass}
                onClick={() => setShowSettings(true)}
              >
                <Settings />
                Settings
              </button>
              <button
                className={actionClass}
                onClick={() => void fetchData(true)}
              >
                <RefreshCw />
                Refresh
              </button>
              {activeList && (
                <button
                  className={cn(actionClass, "text-danger")}
                  onClick={() =>
                    setConfirmState({
                      kind: "list",
                      id: activeList._id,
                      label: activeList.payload.title,
                    })
                  }
                >
                  <Trash2 />
                  Delete list
                </button>
              )}
            </ActionMenu>
          </header>
          {activeList && (
            <div className="text-sm text-zinc-400 empty:hidden [overflow-wrap:anywhere]">
              {[
                activeList.payload.description,
                activeList.payload.occasion,
                activeList.payload.target_date &&
                  "Target " + activeList.payload.target_date,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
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
              className="rounded-xl bg-danger/10 p-3 text-sm text-danger"
            >
              {loadError}{" "}
              <button
                className="font-bold underline"
                onClick={() => void fetchData(true)}
              >
                Retry
              </button>
            </div>
          )}
          {loading ? (
            <ContentListSkeleton length={4} />
          ) : (
            <>
              <WishlistFilters
                home={home}
                rows={rows}
                onToggleView={toggleView}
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
              {home && (
                <>
                  {(!searching || folders.length > 0) && (
                    <section
                      aria-labelledby="wishlist-lists-heading"
                      className="space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <h2
                          id="wishlist-lists-heading"
                          className="text-lg font-bold tracking-tight"
                        >
                          My lists
                        </h2>
                        {newList}
                      </div>
                      <div
                        className={cn(
                          "grid grid-cols-2 gap-3 sm:gap-5",
                          folders.length > 2 && "@2xl:grid-cols-3",
                          folders.length > 3 && "@5xl:grid-cols-4",
                        )}
                      >
                        {folders.map((list) => (
                          <WishlistFolder
                            key={list._id}
                            list={list}
                            count={listCounts.get(list._id)?.active ?? 0}
                            previews={previews.get(list._id) ?? []}
                            onOpen={() => navigate(list._id)}
                            onEdit={() => openList(list)}
                          />
                        ))}
                      </div>
                      {!folders.length && (
                        <p className="rounded-xl border border-dashed border-zinc-700 p-6 text-center text-sm text-zinc-400">
                          Create a list to group your wishes, or save them in
                          Inbox.
                        </p>
                      )}
                    </section>
                  )}
                  {lists.some((l) => l.payload.is_archived) && (
                    <button
                      aria-pressed={showArchivedLists}
                      onClick={() => setShowArchivedLists(!showArchivedLists)}
                      className="min-h-11 text-sm text-accent"
                    >
                      {showArchivedLists ? "Hide" : "Show"} archived lists
                    </button>
                  )}
                  {searching ? (
                    <h2 className="text-lg font-bold">Matching wishes</h2>
                  ) : (
                    <section
                      aria-labelledby="wishlist-quick-access-heading"
                      className="space-y-3 pt-2"
                    >
                      <h2
                        id="wishlist-quick-access-heading"
                        className="text-lg font-bold tracking-tight"
                      >
                        Quick access
                      </h2>
                      <div className="grid divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900 p-1.5 shadow-sm @xl:grid-cols-3 @xl:divide-y-0 @xl:gap-1">
                        {shortcuts.map(
                          ({ id, label, count, icon: Shortcut, style }) => (
                            <button
                              key={id}
                              className="flex min-h-14 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-zinc-800 sm:px-3"
                              onClick={() =>
                                id === "purchased"
                                  ? navigate("all", "purchased")
                                  : navigate(id)
                              }
                            >
                              <span
                                className={cn(
                                  "grid size-9 place-items-center rounded-xl",
                                  style,
                                )}
                              >
                                <Shortcut className="size-5" />
                              </span>
                              {label}
                              <span className="ml-auto font-normal text-zinc-400">
                                {count}
                              </span>
                              <ChevronRight className="size-4 text-zinc-500" />
                            </button>
                          ),
                        )}
                      </div>
                    </section>
                  )}
                </>
              )}
              {(!home || searching) &&
                (filteredItems.length === 0 ? (
                  <div className="space-y-3 rounded-xl border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-400">
                    <p>
                      {!items.length
                        ? "Your wishlist is empty"
                        : !listScopedItems.length
                          ? "No wishes in this list yet"
                          : "No wishes match the current filters"}
                    </p>
                    {hasActiveFilters && listScopedItems.length > 0 && (
                      <button
                        onClick={clearFilters}
                        className="min-h-11 font-semibold text-accent"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    className={cn(
                      "grid gap-3 sm:gap-4",
                      !rows && "grid-cols-2",
                      !rows && filteredItems.length > 2 && "@4xl:grid-cols-3",
                    )}
                  >
                    {filteredItems.map((item) => (
                      <WishlistCard
                        key={item._id}
                        item={item}
                        rows={rows}
                        settings={settings}
                        listTitle={
                          home || selectedListId === "all"
                            ? (listTitleMap.get(item.payload.list_id ?? "") ??
                              "Inbox")
                            : undefined
                        }
                        showStatus={home || statusFilter === "all"}
                        onOpen={(actions) =>
                          setDetail({ id: item._id, actions })
                        }
                      />
                    ))}
                  </div>
                ))}
            </>
          )}
        </div>
      </div>
      <Dialog
        isOpen={showInsights}
        onClose={() => setShowInsights(false)}
        aria-labelledby="wishlist-insights-heading"
        className="max-h-[90dvh] max-w-3xl space-y-4 overflow-y-auto p-5"
      >
        <div className="flex items-center justify-between">
          <h2 id="wishlist-insights-heading" className="font-bold">
            Insights · {title}
          </h2>
          <button
            type="button"
            onClick={() => setShowInsights(false)}
            className="min-h-11 text-accent"
          >
            Done
          </button>
        </div>
        <WishlistMetrics
          metrics={metrics}
          activeList={activeList}
          settings={settings}
        />
      </Dialog>
      {selectedItem && detail && (
        <WishDetail
          item={selectedItem}
          settings={settings}
          listTitle={
            listTitleMap.get(selectedItem.payload.list_id ?? "") ?? "Inbox"
          }
          actions={detail.actions}
          busy={!!busyItemId}
          onClose={closeDetail}
          onRemind={() => {
            closeDetail();
            setReminder(selectedItem);
          }}
          onEdit={() => {
            closeDetail();
            openWish(selectedItem);
          }}
          onStatusChange={(status) => void changeStatus(selectedItem, status)}
          onDelete={() => {
            closeDetail();
            setConfirmState({
              kind: "item",
              id: selectedItem._id,
              label: selectedItem.payload.title,
            });
          }}
        />
      )}
      {reminder !== undefined && (
        <WishlistReminders
          key={reminder?._id ?? "all"}
          items={items}
          selected={reminder ?? undefined}
          onSelect={setReminder}
          onClose={() => setReminder(undefined)}
          busy={!!busyItemId}
          onSave={saveReminder}
        />
      )}
      <WishlistForm
        isOpen={showItemForm}
        editingItem={editingItem}
        lists={lists}
        defaultListId={activeList?._id}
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
            ? `Delete "${confirmState.label}"? Any wishes in this list will be kept in Inbox.`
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
