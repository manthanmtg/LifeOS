"use client";

import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Plus,
  LayoutGrid,
  List,
  ArrowUpDown,
  X,
  CreditCard,
  Settings,
  Check,
  RefreshCw,
  GripVertical,
  Search,
  AlertTriangle,
  ChartPie,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  DragOverlay,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  defaultDropAnimationSideEffects,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import ExpenseRow, { LedgerHead } from "./components/ExpenseRow";
import RecurringOverview from "./components/RecurringOverview";

import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { RelativeDateNotificationFields } from "@/components/notifications/RelativeDateNotificationFields";

import {
  buildRecurringRenewalNotificationPreferences,
  getRecurringRenewalOffsets,
  normalizeNotificationOffsetsDays,
  resolveRecurringExpenseNotificationPreferences,
} from "@/lib/notifications/recurring-preferences";
import { daysUntil, monthlyEquivalent, shiftRenewalDate } from "./analytics";
import {
  BILLING_CYCLES,
  RECURRING_EXPENSE_CURRENCIES,
  RECURRING_EXPENSE_SETTINGS_DEFAULTS,
  getRecurringCurrencySymbol,
} from "./config";
import { recurringExpenseCurrencyCache } from "./settings-cache";
import type {
  BillingCycle,
  RecurringExpense,
  RecurringExpenseSettings,
  RecurringSortMode,
} from "./types";
import AnalyticsModalSkeleton from "./components/AnalyticsModalSkeleton";

const RecurringExpenseAnalyticsModal = dynamic(
  () => import("./components/RecurringExpenseAnalyticsModal"),
  {
    ssr: false,
    loading: () => <AnalyticsModalSkeleton />,
  },
);

function renewalTimestamp(date: string): number {
  return new Date(date).getTime();
}

function Tooltip({
  children,
  content,
}: {
  children: React.ReactNode;
  content: string;
}) {
  return (
    <div className="group/tip relative flex items-center justify-center">
      {children}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-zinc-800 text-zinc-50 text-xs rounded opacity-0 group-hover/tip:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50 border border-zinc-700 shadow-xl">
        {content}
        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-zinc-800"></div>
      </div>
    </div>
  );
}

function DragPreviewCard({ s, sym }: { s: RecurringExpense; sym: string }) {
  return (
    <div className="bg-zinc-900 border border-accent/70 rounded-xl p-5 shadow-2xl ring-2 ring-accent/70 opacity-95 w-full max-w-md">
      <div className="flex items-start gap-2">
        <div className="p-1 -ml-1 text-zinc-400">
          <GripVertical className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-semibold text-zinc-50">{s.payload.name}</p>
          <p className="text-xs text-zinc-500 mt-0.5">{s.payload.category}</p>
        </div>
      </div>
      <div className="flex items-baseline gap-1 mt-3">
        <span className="text-2xl font-bold text-zinc-50">
          {sym}
          {s.payload.cost.toFixed(2)}
        </span>
        <span className="text-xs text-zinc-500">
          /{s.payload.billing_cycle}
        </span>
      </div>
    </div>
  );
}

export default function RecurringExpensesAdminView() {
  const [now] = useState(() => Date.now());
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const {
    settings,
    updateSettings,
    saving: settingsSaving,
    loaded: settingsLoaded,
  } = useModuleSettings<RecurringExpenseSettings>(
    "recurringExpenseSettings",
    RECURRING_EXPENSE_SETTINGS_DEFAULTS,
    recurringExpenseCurrencyCache,
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [hasRequestedAnalytics, setHasRequestedAnalytics] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [subs, setSubs] = useState<RecurringExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProcessingId, setIsProcessingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const latestLoadRequestRef = useRef(0);
  const grid = settings.layout === "grid";
  const [yearly, setYearly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<{
    name: string;
    currency: string;
  } | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  // Form
  const [name, setName] = useState("");
  const [cost, setCost] = useState("");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [nextRenewal, setNextRenewal] = useState(todayIso);
  const [category, setCategory] = useState<string>(
    settings.categories[0] || "Other",
  );
  const [url, setUrl] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [enableReminders, setEnableReminders] = useState(
    settings.enableReminders,
  );
  const [notificationOffsetsDays, setNotificationOffsetsDays] = useState<
    number[]
  >(() =>
    normalizeNotificationOffsetsDays(settings.defaultNotificationOffsetsDays),
  );
  const [usingInheritedNotifications, setUsingInheritedNotifications] =
    useState(false);
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");
  const [sortBy, setSortBy] = useState<RecurringSortMode>("custom");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "overdue" | "warning" | "inactive"
  >(() =>
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("status") === "overdue"
      ? "overdue"
      : "all",
  );

  const fetchSubs = useCallback(
    async (showLoading = false) => {
      const requestId = ++latestLoadRequestRef.current;
      if (showLoading) setLoading(true);
      setLoadError(null);

      try {
        const res = await fetch("/api/content?module_type=recurring_expense");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to fetch expenses");
        const unsorted = (data.data || []) as RecurringExpense[];

        let sorted: RecurringExpense[] = [];

        switch (sortBy) {
          case "name-asc":
            sorted = [...unsorted].sort((a, b) =>
              a.payload.name.localeCompare(b.payload.name),
            );
            break;
          case "name-desc":
            sorted = [...unsorted].sort((a, b) =>
              b.payload.name.localeCompare(a.payload.name),
            );
            break;
          case "cost-asc":
            sorted = [...unsorted].sort(
              (a, b) => a.payload.cost - b.payload.cost,
            );
            break;
          case "cost-desc":
            sorted = [...unsorted].sort(
              (a, b) => b.payload.cost - a.payload.cost,
            );
            break;
          case "monthly-eq-asc":
            sorted = [...unsorted].sort(
              (a, b) =>
                monthlyEquivalent(a.payload.cost, a.payload.billing_cycle) -
                monthlyEquivalent(b.payload.cost, b.payload.billing_cycle),
            );
            break;
          case "monthly-eq-desc":
            sorted = [...unsorted].sort(
              (a, b) =>
                monthlyEquivalent(b.payload.cost, b.payload.billing_cycle) -
                monthlyEquivalent(a.payload.cost, a.payload.billing_cycle),
            );
            break;
          case "renewal-asc":
            sorted = [...unsorted].sort(
              (a, b) =>
                renewalTimestamp(a.payload.next_renewal_date) -
                renewalTimestamp(b.payload.next_renewal_date),
            );
            break;
          case "renewal-desc":
            sorted = [...unsorted].sort(
              (a, b) =>
                renewalTimestamp(b.payload.next_renewal_date) -
                renewalTimestamp(a.payload.next_renewal_date),
            );
            break;
          case "category":
            sorted = [...unsorted].sort((a, b) => {
              const catCompare = a.payload.category.localeCompare(
                b.payload.category,
              );
              if (catCompare !== 0) return catCompare;
              return a.payload.name.localeCompare(b.payload.name);
            });
            break;
          case "custom":
          default:
            sorted = [...unsorted].sort((a, b) => {
              if (
                a.payload.order !== undefined &&
                b.payload.order !== undefined
              )
                return a.payload.order - b.payload.order;
              return (
                renewalTimestamp(b.payload.next_renewal_date) -
                renewalTimestamp(a.payload.next_renewal_date)
              );
            });
            break;
        }

        if (requestId !== latestLoadRequestRef.current) return;

        setSubs(sorted);
      } catch (err: unknown) {
        if (requestId !== latestLoadRequestRef.current) return;
        console.error("fetchSubs failed:", err);
        setLoadError(
          "Couldn't load your recurring expenses. Please try again.",
        );
      } finally {
        if (requestId === latestLoadRequestRef.current) setLoading(false);
      }
    },
    [sortBy],
  );

  useEffect(() => {
    void fetchSubs(true);
  }, [fetchSubs]);

  const initializedSort = useRef(false);
  useEffect(() => {
    if (settingsLoaded && !initializedSort.current) {
      if (settings.defaultSort) {
        setSortBy(settings.defaultSort);
      }
      initializedSort.current = true;
    }
  }, [settingsLoaded, settings.defaultSort]);

  // Update category state when categories change to ensure new categories are available
  useEffect(() => {
    // If current category is not in the list, update it to the first available category
    if (!settings.categories.includes(category)) {
      setCategory(settings.categories[0] || "Other");
    }
  }, [settings.categories, category]);

  const resetForm = () => {
    setName("");
    setCost("");
    setBillingCycle("monthly");
    setNextRenewal(todayIso);
    setCategory(settings.categories[0] || "Other");
    setUrl("");
    setIsActive(true);
    setEnableReminders(settings.enableReminders);
    setNotificationOffsetsDays(
      normalizeNotificationOffsetsDays(settings.defaultNotificationOffsetsDays),
    );
    setUsingInheritedNotifications(false);
    setNotes("");
    setEditingId(null);
    setFormError("");
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const costVal = parseFloat(cost);
    if (!name.trim()) {
      setFormError("Name required");
      return;
    }
    if (isNaN(costVal) || costVal <= 0) {
      setFormError("Valid cost required");
      return;
    }

    setIsSubmitting(true);
    try {
      const notifications = buildRecurringRenewalNotificationPreferences(
        enableReminders,
        notificationOffsetsDays,
      );
      const original = subs.find((item) => item._id === editingId)?.payload;
      const payload = {
        ...original,
        name: name.trim(),
        cost: costVal,
        currency: original?.currency ?? settings.defaultCurrency,
        billing_cycle: billingCycle,
        next_renewal_date: new Date(nextRenewal).toISOString(),
        category,
        url: url.trim() || undefined,
        is_active: isActive,
        enable_reminders: notifications.enabled,
        notifications,
        notes: notes.trim() || undefined,
      };

      const response = editingId
        ? await fetch(`/api/content/${editingId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ payload }),
          })
        : await fetch("/api/content", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              module_type: "recurring_expense",
              is_public: false,
              payload,
            }),
          });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to save expense");

      resetForm();
      await fetchSubs();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save";
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = useCallback(
    (s: RecurringExpense) => {
      const defaultOffsets = normalizeNotificationOffsetsDays(
        settings.defaultNotificationOffsetsDays,
      );
      const preferences = resolveRecurringExpenseNotificationPreferences(
        s.payload,
        defaultOffsets,
      );

      setName(s.payload.name);
      setCost(s.payload.cost.toString());
      setBillingCycle(s.payload.billing_cycle);
      setNextRenewal(s.payload.next_renewal_date.slice(0, 10));
      setCategory(s.payload.category);
      setUrl(s.payload.url || "");
      setIsActive(s.payload.is_active);
      setEnableReminders(preferences.enabled);
      setNotificationOffsetsDays(
        getRecurringRenewalOffsets(preferences, defaultOffsets),
      );
      setUsingInheritedNotifications(!s.payload.notifications);
      setNotes(s.payload.notes || "");
      setEditingId(s._id);
      setShowForm(true);
    },
    [settings.defaultNotificationOffsetsDays],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (!confirm("Delete this expense?")) return;
      setIsProcessingId(id);
      try {
        const res = await fetch(`/api/content/${id}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Delete failed");
        await fetchSubs();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to delete";
        alert(message);
      } finally {
        setIsProcessingId(null);
      }
    },
    [fetchSubs],
  );

  const handleShiftRenewal = useCallback(
    async (s: RecurringExpense, direction: 1 | -1) => {
      setIsProcessingId(s._id);
      const verb = direction > 0 ? "Renewal" : "De-renewal";
      try {
        const next = shiftRenewalDate(
          new Date(s.payload.next_renewal_date),
          s.payload.billing_cycle,
          direction,
        );
        const payload = { ...s.payload, next_renewal_date: next.toISOString() };
        const res = await fetch(`/api/content/${s._id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `${verb} failed`);
        await fetchSubs();
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : `Failed to ${verb.toLowerCase()}`;
        alert(message);
      } finally {
        setIsProcessingId(null);
      }
    },
    [fetchSubs],
  );

  const handleRenew = useCallback(
    (s: RecurringExpense) => handleShiftRenewal(s, 1),
    [handleShiftRenewal],
  );

  const handleDeRenew = useCallback(
    (s: RecurringExpense) => handleShiftRenewal(s, -1),
    [handleShiftRenewal],
  );

  const handleDuplicate = useCallback(
    async (s: RecurringExpense) => {
      setIsProcessingId(s._id);
      try {
        const payload = {
          ...s.payload,
          name: `${s.payload.name} (Copy)`,
          last_auto_post: undefined,
        };
        const res = await fetch("/api/content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            module_type: "recurring_expense",
            is_public: false,
            payload,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Duplicate failed");
        await fetchSubs();
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to duplicate";
        alert(message);
      } finally {
        setIsProcessingId(null);
      }
    },
    [fetchSubs],
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    setActiveDragId(null);
    if (reordering || !over || active.id === over.id) return;
    const from = subs.findIndex((s) => s._id === active.id);
    const to = subs.findIndex((s) => s._id === over.id);
    if (from < 0 || to < 0) return;
    const reordered = arrayMove(subs, from, to).map((item, order) => ({
      ...item,
      payload: { ...item.payload, order },
    }));
    setReordering(true);
    setSubs(reordered);
    try {
      const writes = await Promise.allSettled(
        reordered.map((item, order) =>
          fetch(`/api/content/${item._id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ payload: { order } }),
          }),
        ),
      );
      if (
        writes.some(
          (result) => result.status === "rejected" || !result.value.ok,
        )
      ) {
        await fetchSubs();
        setLoadError("Couldn't save the complete order. Please try again.");
        return;
      }
      if (sortBy !== "custom") changeSort("custom");
    } finally {
      setReordering(false);
    }
  };

  const activeDragItem = activeDragId
    ? (subs.find((s) => s._id === activeDragId) ?? null)
    : null;
  const dropAnimation = {
    duration: 220,
    easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)",
    sideEffects: defaultDropAnimationSideEffects({
      styles: {
        active: {
          opacity: "0.75",
        },
      },
    }),
  };

  function changeSort(value: RecurringSortMode) {
    setSortBy(value);
    void updateSettings({ defaultSort: value });
  }

  const visibleSubs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return subs.filter((sub) => {
      if (
        categoryFilter &&
        (sub.payload.currency !== categoryFilter.currency ||
          sub.payload.category !== categoryFilter.name)
      )
        return false;
      if (statusFilter === "inactive" && sub.payload.is_active) return false;
      if (
        statusFilter !== "inactive" &&
        !sub.payload.is_active &&
        statusFilter !== "all"
      )
        return false;

      const days = daysUntil(sub.payload.next_renewal_date, now) ?? Infinity;
      if (statusFilter === "overdue" && days >= 0) return false;
      if (
        statusFilter === "warning" &&
        (days < 0 || days > settings.renewalWarningDays)
      )
        return false;

      if (!query) return true;
      const haystack =
        `${sub.payload.name} ${sub.payload.category} ${sub.payload.billing_cycle}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [
    subs,
    categoryFilter,
    searchQuery,
    statusFilter,
    settings.renewalWarningDays,
    now,
  ]);

  const overdueCount = subs.filter(
    ({ payload: p }) =>
      p.is_active && (daysUntil(p.next_renewal_date, now) ?? 0) < 0,
  ).length;
  if (loading && subs.length === 0) return <AdminModuleSkeleton />;

  return (
    <div className="@container animate-fade-in-up space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
          Recurring expenses
        </h1>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Tooltip content="Analytics">
            <button
              type="button"
              aria-label="Open recurring expense analytics"
              aria-haspopup="dialog"
              aria-expanded={showAnalytics}
              onClick={() => {
                setHasRequestedAnalytics(true);
                setShowAnalytics(true);
              }}
              className={cn(
                "inline-flex h-11 w-11 items-center justify-center rounded-xl text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-accent/45",
                showAnalytics
                  ? "bg-accent/15 text-accent"
                  : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800",
              )}
            >
              <ChartPie className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip content="Settings">
            <button
              type="button"
              aria-label="Recurring expense settings"
              aria-expanded={showSettings}
              onClick={() => setShowSettings(!showSettings)}
              className={cn(
                "inline-flex h-11 w-11 items-center justify-center rounded-xl text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-accent/45",
                showSettings
                  ? "bg-accent/15 text-accent"
                  : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800",
              )}
            >
              <Settings className="w-4 h-4" />
            </button>
          </Tooltip>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            aria-label="Add recurring expense"
            className="ml-auto flex min-h-11 items-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200"
          >
            <Plus className="size-4" />
            Add expense
          </button>
        </div>
      </div>
      {subs.length > 0 && (
        <RecurringOverview
          expenses={subs}
          now={now}
          defaultCurrency={settings.defaultCurrency}
          numberFormat={settings.numberFormat}
          category={categoryFilter?.name ?? null}
          onCategory={(name, currency) => {
            setCategoryFilter(name ? { name, currency } : null);
            if (name) {
              setStatusFilter("all");
              setSearchQuery("");
            }
          }}
          onEdit={handleEdit}
          yearly={yearly}
          onYearly={setYearly}
        />
      )}

      {loadError ? (
        <div
          role="alert"
          aria-labelledby="recurring-expenses-load-error-message"
          className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger-muted/20 p-4 text-sm text-danger sm:flex-row sm:items-center sm:justify-between"
        >
          <span id="recurring-expenses-load-error-message">{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchSubs(true)}
            aria-label="Retry loading recurring expenses"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-3 py-2 text-xs font-semibold transition-colors hover:bg-danger/10"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : null}

      {showSettings && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 animate-fade-in-up space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-zinc-50">
              Recurring Expense Settings
            </h2>
            {settingsSaving && (
              <span className="text-xs text-accent flex items-center gap-1">
                <Check className="w-3 h-3" /> Saved
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label
                htmlFor="settings-default-currency"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                Default Currency
              </label>
              <select
                id="settings-default-currency"
                value={settings.defaultCurrency}
                onChange={(e) =>
                  updateSettings({ defaultCurrency: e.target.value })
                }
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {RECURRING_EXPENSE_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c} ({getRecurringCurrencySymbol(c)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="settings-number-format"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                Number Format
              </label>
              <select
                id="settings-number-format"
                value={settings.numberFormat}
                onChange={(e) =>
                  updateSettings({
                    numberFormat: e.target
                      .value as RecurringExpenseSettings["numberFormat"],
                  })
                }
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                <option value="western">Western (1,234,567)</option>
                <option value="indian">Indian (12,34,567)</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="settings-warning-days"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                Renewal Warning (days)
              </label>
              <input
                id="settings-warning-days"
                type="number"
                min={1}
                max={30}
                value={settings.renewalWarningDays}
                onChange={(e) =>
                  updateSettings({
                    renewalWarningDays: parseInt(e.target.value) || 7,
                  })
                }
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              <p className="text-xs text-zinc-500 mt-1">
                Show warning when renewal is within this many days
              </p>
            </div>
            <div className="flex items-center gap-3 pt-6">
              <label className="flex items-center gap-2 text-sm text-zinc-400 cursor-pointer">
                <input
                  id="settings-default-reminders"
                  type="checkbox"
                  checked={settings.enableReminders}
                  onChange={(e) =>
                    updateSettings({ enableReminders: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-zinc-700 accent-accent"
                />
                Enable reminders for new items by default
              </label>
            </div>
            <RelativeDateNotificationFields
              enabled={true}
              eventLabel="Renewal"
              offsetsDays={normalizeNotificationOffsetsDays(
                settings.defaultNotificationOffsetsDays,
              )}
              onEnabledChange={() => undefined}
              onOffsetsChange={(offsetsDays) =>
                updateSettings({ defaultNotificationOffsetsDays: offsetsDays })
              }
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-500 mb-2">
              Categories
            </label>
            <div className="flex flex-wrap gap-2 mb-3">
              {settings.categories.map((cat) => (
                <span
                  key={cat}
                  className="flex items-center gap-1 px-2.5 py-1 bg-zinc-800 border border-zinc-700 rounded-lg text-xs text-zinc-300"
                >
                  {cat}
                  <button
                    onClick={() =>
                      updateSettings({
                        categories: settings.categories.filter(
                          (c) => c !== cat,
                        ),
                      })
                    }
                    className="text-zinc-500 hover:text-danger ml-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                id="new-category-input"
                type="text"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (newCat.trim()) {
                      const trimmedCat = newCat.trim();
                      updateSettings({
                        categories: [...settings.categories, trimmedCat],
                      });
                      setCategory(trimmedCat); // Immediately set the new category as selected
                      setNewCat("");
                    }
                  }
                }}
                placeholder="New category..."
                aria-label="New expense category"
                className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              <button
                onClick={() => {
                  if (newCat.trim()) {
                    const trimmedCat = newCat.trim();
                    updateSettings({
                      categories: [...settings.categories, trimmedCat],
                    });
                    setCategory(trimmedCat); // Immediately set the new category as selected
                    setNewCat("");
                  }
                }}
                disabled={!newCat.trim()}
                className="px-4 py-2 bg-accent hover:bg-accent-hover disabled:opacity-40 text-zinc-50 rounded-lg text-sm font-medium transition-colors"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Form */}
      {showForm && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 animate-fade-in-up">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-zinc-50">
              {editingId ? "Edit" : "New"} Recurring Expense
            </h2>
            <button
              onClick={resetForm}
              className="text-zinc-500 hover:text-zinc-300"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <div>
              <label
                htmlFor="expense-name"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                Name
              </label>
              <input
                id="expense-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Netflix, Spotify..."
                disabled={isSubmitting}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
                autoFocus
              />
            </div>
            <div>
              <label
                htmlFor="expense-cost"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                Cost
              </label>
              <input
                id="expense-cost"
                type="number"
                step="0.01"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="0.00"
                disabled={isSubmitting}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
            <div>
              <label
                htmlFor="expense-billing-cycle"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                Billing Cycle
              </label>
              <select
                id="expense-billing-cycle"
                value={billingCycle}
                onChange={(e) =>
                  setBillingCycle(e.target.value as BillingCycle)
                }
                disabled={isSubmitting}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {BILLING_CYCLES.map((c) => (
                  <option key={c} value={c}>
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="expense-category"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                Category
              </label>
              <select
                id="expense-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={isSubmitting}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {settings.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="expense-next-renewal"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                Next Renewal
              </label>
              <input
                id="expense-next-renewal"
                type="date"
                value={nextRenewal}
                onChange={(e) => setNextRenewal(e.target.value)}
                disabled={isSubmitting}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
            <div>
              <label
                htmlFor="expense-url"
                className="block text-xs text-zinc-500 mb-1.5"
              >
                URL (optional)
              </label>
              <input
                id="expense-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                maxLength={2048}
                placeholder="https://..."
                disabled={isSubmitting}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
            <div className="md:col-span-2 space-y-4">
              <div className="flex flex-wrap gap-4">
                <label
                  htmlFor="expense-is-active"
                  className="flex items-center gap-2 text-sm text-zinc-400 cursor-pointer"
                >
                  <input
                    id="expense-is-active"
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    disabled={isSubmitting}
                    className="w-4 h-4 rounded border-zinc-700 accent-accent"
                  />
                  Active
                </label>
              </div>
              <RelativeDateNotificationFields
                enabled={enableReminders}
                eventLabel="Renewal"
                offsetsDays={notificationOffsetsDays}
                disabled={isSubmitting}
                onEnabledChange={(enabled) => {
                  setEnableReminders(enabled);
                  setUsingInheritedNotifications(false);
                }}
                onOffsetsChange={(offsetsDays) => {
                  setNotificationOffsetsDays(offsetsDays);
                  setUsingInheritedNotifications(false);
                }}
              />
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2 text-xs text-zinc-500">
                {usingInheritedNotifications
                  ? "Using module default timing until you save this item."
                  : "External delivery starts after Telegram is connected in Settings."}{" "}
                <Link
                  href="/admin/settings?tab=notifications"
                  className="text-accent hover:text-accent-hover"
                >
                  Open notification settings
                </Link>
              </div>
              <div className="flex items-center justify-end gap-3">
                {formError && (
                  <span className="text-danger text-xs">{formError}</span>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-accent hover:bg-accent-hover text-zinc-50 font-medium px-5 py-2.5 rounded-lg text-sm transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : editingId ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  {isSubmitting ? "Saving..." : editingId ? "Update" : "Add"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {subs.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-0.5 sm:gap-1">
            {(
              [
                { key: "all", label: "All" },
                { key: "overdue", label: "Overdue" },
                {
                  key: "warning",
                  label: `Due ≤ ${settings.renewalWarningDays}d`,
                },
                { key: "inactive", label: "Inactive" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                aria-label={opt.label}
                aria-pressed={statusFilter === opt.key}
                onClick={() => setStatusFilter(opt.key)}
                className={cn(
                  "min-h-10 px-2 sm:px-3 rounded-lg text-xs sm:text-sm transition-colors",
                  statusFilter === opt.key
                    ? "bg-accent/15 font-semibold text-zinc-50"
                    : "text-zinc-300 hover:bg-zinc-800",
                )}
              >
                {opt.label}
                {opt.key === "all" && (
                  <span className="ml-1 text-xs tabular-nums">
                    {subs.length}
                  </span>
                )}
                {opt.key === "overdue" && overdueCount > 0 && (
                  <span className="ml-1 rounded-md bg-danger/15 px-1.5 text-xs font-medium tabular-nums text-zinc-100">
                    {overdueCount}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="ml-auto flex w-full items-center gap-2 @3xl:w-auto">
            <label className="relative min-w-0 flex-1 @3xl:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                aria-label="Search recurring expenses"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search expenses"
                className="min-h-11 w-full rounded-xl border border-zinc-800 bg-transparent pl-9 pr-2 text-sm text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-accent"
              />
            </label>
            <label
              className="relative grid size-11 place-items-center rounded-xl border border-zinc-800 text-zinc-300 hover:bg-zinc-800 focus-within:ring-2 focus-within:ring-accent"
              title="Sort recurring expenses"
            >
              <ArrowUpDown className="size-4" />
              <select
                aria-label="Sort recurring expenses"
                value={sortBy}
                onChange={(e) =>
                  changeSort(e.target.value as RecurringSortMode)
                }
                className="absolute inset-0 w-full cursor-pointer opacity-0"
              >
                <option value="custom">Custom Order</option>
                <option value="name-asc">Name (A-Z)</option>
                <option value="name-desc">Name (Z-A)</option>
                <option value="cost-desc">Raw Amount (High to Low)</option>
                <option value="cost-asc">Raw Amount (Low to High)</option>
                <option value="monthly-eq-desc">
                  {yearly ? "Yearly" : "Monthly"} Eq. (High to Low)
                </option>
                <option value="monthly-eq-asc">
                  {yearly ? "Yearly" : "Monthly"} Eq. (Low to High)
                </option>
                <option value="renewal-asc">Next Renewal (Soonest)</option>
                <option value="renewal-desc">Next Renewal (Latest)</option>
                <option value="category">Category</option>
              </select>
            </label>
            <div className="flex rounded-xl border border-zinc-800 p-0.5">
              {(["list", "grid"] as const).map((layout) => {
                const Icon = layout === "grid" ? LayoutGrid : List;
                return (
                  <button
                    key={layout}
                    aria-label={layout === "grid" ? "Grid view" : "List view"}
                    aria-pressed={grid === (layout === "grid")}
                    onClick={() => updateSettings({ layout })}
                    className="grid size-10 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-800 aria-pressed:bg-accent/15 aria-pressed:text-zinc-50"
                  >
                    <Icon className="size-4" />
                  </button>
                );
              })}
            </div>
          </div>
          {categoryFilter && (
            <div className="w-full">
              <button
                aria-label="Clear category filter"
                className="inline-flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-sm text-zinc-100"
                onClick={() => setCategoryFilter(null)}
              >
                {categoryFilter.name} · {categoryFilter.currency}
                <X className="size-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {loadError && subs.length === 0 ? null : subs.length === 0 ? (
        <div className="text-center text-zinc-500 py-12">
          <CreditCard className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No recurring expenses tracked yet</p>
        </div>
      ) : visibleSubs.length === 0 ? (
        <div className="text-center text-zinc-500 py-12 border border-zinc-800 rounded-xl bg-zinc-900/40">
          <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-60" />
          <p>No items match the current filters.</p>
          <button
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("all");
              setCategoryFilter(null);
            }}
            className="mt-2 min-h-11 font-medium text-zinc-100 hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveDragId(null)}
        >
          <SortableContext
            items={visibleSubs.map((s) => s._id)}
            strategy={rectSortingStrategy}
          >
            <section
              aria-label="Expense list"
              className={cn(
                grid
                  ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] items-start gap-4"
                  : "rounded-2xl border border-zinc-800 bg-zinc-900",
              )}
            >
              {!grid && (
                <LedgerHead sort={sortBy} onSort={changeSort} yearly={yearly} />
              )}
              {visibleSubs.map((s) => (
                <ExpenseRow
                  key={s._id}
                  expense={s}
                  grid={grid}
                  yearly={yearly}
                  warningDays={settings.renewalWarningDays}
                  numberFormat={settings.numberFormat}
                  onDeRenew={handleDeRenew}
                  onRenew={handleRenew}
                  onDuplicate={handleDuplicate}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  reordering={reordering}
                  busy={isProcessingId === s._id}
                  days={daysUntil(s.payload.next_renewal_date, now) ?? Infinity}
                />
              ))}
            </section>
          </SortableContext>
          <DragOverlay dropAnimation={dropAnimation} adjustScale={false}>
            {activeDragItem ? (
              <DragPreviewCard
                s={activeDragItem}
                sym={getRecurringCurrencySymbol(
                  activeDragItem.payload.currency,
                )}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}
      {hasRequestedAnalytics && (
        <RecurringExpenseAnalyticsModal
          isOpen={showAnalytics}
          expenses={subs}
          defaultCurrency={settings.defaultCurrency}
          numberFormat={settings.numberFormat}
          now={now}
          onClose={() => setShowAnalytics(false)}
        />
      )}
    </div>
  );
}
