"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarClock,
  BarChart3,
  Check,
  Settings as SettingsIcon,
  LayoutDashboard,
  RefreshCw,
  BookText,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import {
  ExpenseSettings,
  DashboardTabProps,
  LedgerTabProps,
  AnalyticsTabProps,
  SettingsTabProps,
} from "./components/types";
import { useRecurringSweep } from "./hooks/useRecurringSweep";
import { useExpenseData } from "./hooks/useExpenseData";
import {
  normalizeExpenseSettings,
  DEFAULT_EXPENSE_SETTINGS,
  CATEGORY_SEED_REV,
} from "./lib/settings-migration";

// Dynamic imports for tabs with explicit types
import dynamic from "next/dynamic";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import ExpenseSheet from "./components/ExpenseSheet";
import { updateExpenseQuery } from "./lib/navigation";

const DashboardTab = dynamic<DashboardTabProps>(
  () => import("./tabs/DashboardTab"),
  {
    loading: () => <AdminModuleSkeleton withHeader={false} />,
  },
);
const LedgerTab = dynamic<LedgerTabProps>(() => import("./tabs/LedgerTab"), {
  loading: () => <AdminModuleSkeleton withHeader={false} />,
});
const AnalyticsTab = dynamic<AnalyticsTabProps>(
  () => import("./tabs/AnalyticsTab"),
  {
    loading: () => <AdminModuleSkeleton withHeader={false} />,
  },
);
const SchedulesTab = dynamic(() => import("./tabs/SchedulesTab"), {
  loading: () => <AdminModuleSkeleton withHeader={false} />,
});
const SettingsTab = dynamic<SettingsTabProps>(
  () => import("./tabs/SettingsTab"),
  {
    loading: () => <AdminModuleSkeleton withHeader={false} />,
  },
);

const tabs = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard },
  { id: "ledger", label: "Ledger", icon: BookText },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "schedules", label: "Schedules", icon: CalendarClock },
  { id: "settings", label: "Settings", icon: SettingsIcon },
] as const;
const primaryTabs = tabs.slice(0, 3);
const secondaryTabs = tabs.slice(3);
const mobileTabClass =
  "flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-xs font-medium transition-colors active:bg-zinc-800";

export default function ExpensesAdminView() {
  const searchParams = useSearchParams();
  const selectedTab =
    tabs.find(({ id }) => id === searchParams?.get("tab")) ?? tabs[0];
  const activeTab = selectedTab.id;
  const settingsSection = searchParams?.get("expenseSection");
  const reduceMotion = useReducedMotion();
  const [moreOpen, setMoreOpen] = useState(false);
  const inMore = secondaryTabs.some(({ id }) => id === activeTab);

  const selectTab = (id: (typeof tabs)[number]["id"]) => {
    setMoreOpen(false);
    if (id === activeTab) return;
    updateExpenseQuery({ tab: id, expenseSection: null, entry: null });
  };

  useEffect(() => {
    if (window.matchMedia("(width < 64rem)")?.matches) {
      document.querySelector("main")?.scrollTo(0, 0);
    }
  }, [activeTab, settingsSection]);

  const {
    settings: rawSettings,
    updateSettings,
    loaded: settingsLoaded,
  } = useModuleSettings<ExpenseSettings>(
    "expenseSettings",
    DEFAULT_EXPENSE_SETTINGS,
  );
  // Normalize legacy settings shapes transparently when raw settings change.
  const settings = useMemo(
    () => normalizeExpenseSettings(rawSettings),
    [rawSettings],
  );

  const data = useExpenseData();
  const { refetch } = data;
  // Let the first read settle before starting the independent auto-post check.
  const sweep = useRecurringSweep(settingsLoaded && !data.loading);
  useEffect(() => {
    if (activeTab !== "dashboard" || data.loading) return;
    const preload = () => {
      void import("./tabs/LedgerTab").catch(() => {
        // The dynamic tab loader will try again when opened.
      });
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(preload, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(preload, 150);
    return () => window.clearTimeout(id);
  }, [activeTab, data.loading]);

  // When income tracking is disabled, income entries are hidden entirely:
  // ledger, dashboards and analytics only ever see expenses.
  const visibleExpenses = useMemo(
    () =>
      settings.trackIncome === false
        ? data.expenses.filter(({ payload }) => payload.type !== "income")
        : data.expenses,
    [data.expenses, settings.trackIncome],
  );
  const visibleData = useMemo(
    () => ({ ...data, expenses: visibleExpenses }),
    [data, visibleExpenses],
  );
  const analyticsExpenses = useMemo(
    () =>
      visibleExpenses.filter(
        ({ payload }) =>
          (payload.currency || "USD") === settings.defaultCurrency,
      ),
    [visibleExpenses, settings.defaultCurrency],
  );

  useEffect(() => {
    if (sweep.result && sweep.result.created > 0) void refetch();
  }, [refetch, sweep.result]);

  // One-time persistence of the category seed migration: merge default
  // categories/subcategories into saved settings and stamp the revision so
  // later category deletions stick. Read paths normalize on the fly either
  // way; this just makes the merged state durable.
  useEffect(() => {
    if (!settingsLoaded) return;
    const storedRev =
      typeof rawSettings.defaultsMergedRev === "number" &&
      Number.isFinite(rawSettings.defaultsMergedRev)
        ? rawSettings.defaultsMergedRev
        : 0;
    if (storedRev >= CATEGORY_SEED_REV) return;
    void updateSettings({
      categories: settings.categories,
      categoryBudgets: settings.categoryBudgets,
      defaultsMergedRev: CATEGORY_SEED_REV,
    });
    // Runs once per mount after settings load; skipped when already migrated.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsLoaded]);

  if (!settingsLoaded) return <AdminModuleSkeleton />;

  return (
    <div className="expenses min-w-0 space-y-3 max-sm:-mx-2 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:space-y-5 lg:pb-24">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-50 lg:text-4xl">
          Expenses
        </h1>
        <div
          role="tablist"
          aria-label="Expense views"
          className="surface hidden items-center gap-1 p-1 lg:flex"
        >
          {tabs.map((tab, index) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${tab.id}-tab`}
                role="tab"
                aria-selected={isActive}
                aria-controls={`${tab.id}-panel`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(event) => {
                  const destinations: Record<string, number> = {
                    ArrowLeft: (index + tabs.length - 1) % tabs.length,
                    ArrowRight: (index + 1) % tabs.length,
                    Home: 0,
                    End: tabs.length - 1,
                  };
                  const next = destinations[event.key];
                  if (next === undefined) return;
                  event.preventDefault();
                  selectTab(tabs[next].id);
                  document.getElementById(`${tabs[next].id}-tab`)?.focus();
                }}
                className={cn(
                  "relative isolate flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors",
                  isActive
                    ? "text-zinc-950"
                    : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/30",
                )}
              >
                <Icon
                  className={cn(
                    "hidden size-4 sm:block",
                    isActive ? "text-zinc-950" : "text-zinc-500",
                  )}
                  aria-hidden="true"
                />
                {tab.label}
                {isActive && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute inset-0 -z-10 bg-zinc-50 rounded-lg"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.26 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {typeof document !== "undefined" &&
        createPortal(
          <nav
            aria-label="Expenses navigation"
            className="fixed inset-x-0 bottom-0 z-[55] border-t border-zinc-800 bg-[var(--surface)] shadow-lg [padding-bottom:env(safe-area-inset-bottom)] [padding-left:env(safe-area-inset-left)] [padding-right:env(safe-area-inset-right)] lg:hidden"
          >
            <div className="mx-auto grid max-w-xl grid-cols-4 gap-1 px-2 py-1.5">
              {primaryTabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={activeTab === id ? "page" : undefined}
                  onClick={() => selectTab(id)}
                  className={cn(
                    mobileTabClass,
                    activeTab === id
                      ? "bg-accent/12 text-zinc-50"
                      : "text-zinc-400",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-[19px]",
                      activeTab === id && "text-accent",
                    )}
                    aria-hidden="true"
                  />
                  {label}
                </button>
              ))}
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={moreOpen}
                title="Schedules and Settings"
                aria-current={inMore ? "page" : undefined}
                onClick={() => setMoreOpen(true)}
                className={cn(
                  mobileTabClass,
                  inMore ? "bg-accent/12 text-zinc-50" : "text-zinc-400",
                )}
              >
                <span
                  className={cn("flex gap-1", inMore && "text-accent")}
                  aria-hidden="true"
                >
                  <CalendarClock className="size-[19px]" />
                  <SettingsIcon className="size-[19px]" />
                </span>
                {inMore ? selectedTab.label : "More"}
              </button>
            </div>
          </nav>,
          document.body,
        )}
      <ExpenseSheet
        open={moreOpen}
        title="More in Expenses"
        onClose={() => setMoreOpen(false)}
      >
        <div className="space-y-2">
          {secondaryTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={activeTab === id ? "page" : undefined}
              onClick={() => selectTab(id)}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-left text-sm font-medium text-zinc-100 hover:border-accent/50"
            >
              <Icon className="size-5 text-accent" aria-hidden="true" />
              {label}
              {activeTab === id && (
                <Check
                  className="ml-auto size-4 text-accent"
                  aria-hidden="true"
                />
              )}
            </button>
          ))}
        </div>
      </ExpenseSheet>

      {/* Content Area */}
      {data.error ? (
        <div
          role="alert"
          aria-labelledby="expenses-load-error-message"
          className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger-muted/20 p-4 text-sm text-danger sm:flex-row sm:items-center sm:justify-between"
        >
          <span id="expenses-load-error-message">{data.error}</span>
          <button
            type="button"
            onClick={() => void data.refetch()}
            disabled={data.loading}
            aria-label={
              data.loading ? "Retrying expenses" : "Retry loading expenses"
            }
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-3 py-2 text-xs font-semibold transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={cn("h-4 w-4", data.loading && "animate-spin")}
            />
            {data.loading ? "Retrying…" : "Retry"}
          </button>
        </div>
      ) : null}

      {data.error &&
      data.expenses.length === 0 &&
      activeTab !== "settings" &&
      activeTab !== "schedules" ? null : (
        <div className="relative min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              id={`${activeTab}-panel`}
              role="tabpanel"
              aria-labelledby={`${activeTab}-tab`}
              initial={reduceMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0 }}
              transition={{
                duration: reduceMotion ? 0 : 0.16,
                ease: "easeOut",
              }}
              className="w-full"
            >
              {activeTab === "dashboard" && (
                <DashboardTab
                  data={visibleData}
                  settings={settings}
                  sweep={sweep}
                />
              )}
              {activeTab === "ledger" && (
                <LedgerTab data={visibleData} settings={settings} />
              )}
              {activeTab === "analytics" && (
                <AnalyticsTab
                  expenses={analyticsExpenses}
                  loading={data.loading}
                  settings={settings}
                />
              )}
              {activeTab === "schedules" && (
                <SchedulesTab settings={settings} onPosted={data.refetch} />
              )}
              {activeTab === "settings" && (
                <SettingsTab
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  expenses={data.expenses}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
