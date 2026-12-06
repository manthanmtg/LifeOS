"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  BarChart3,
  Settings as SettingsIcon,
  LayoutDashboard,
  RefreshCw,
  BookText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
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

export default function ExpensesAdminView() {
  const [activeTab, setActiveTab] = useState<
    "dashboard" | "ledger" | "analytics" | "schedules" | "settings"
  >("dashboard");

  const {
    settings: rawSettings,
    updateSettings,
    loaded: settingsLoaded,
  } = useModuleSettings<ExpenseSettings>(
    "expenseSettings",
    DEFAULT_EXPENSE_SETTINGS,
  );
  // Normalize legacy settings shapes transparently on every render.
  const settings = normalizeExpenseSettings(rawSettings);

  const data = useExpenseData();
  const { refetch } = data;
  const sweep = useRecurringSweep(settingsLoaded);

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

  useEffect(() => {
    if (sweep.result) void refetch();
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

  const tabs = [
    { id: "dashboard", label: "Overview", icon: LayoutDashboard },
    { id: "ledger", label: "Ledger", icon: BookText },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "schedules", label: "Schedules", icon: CalendarClock },
    { id: "settings", label: "Settings", icon: SettingsIcon },
  ] as const;

  if (!settingsLoaded) return <AdminModuleSkeleton />;

  return (
    <div className="space-y-4 pb-16 sm:space-y-7 sm:pb-24">
      <header className="border-b border-zinc-800">
        <h1 className="mb-1 font-serif text-3xl sm:mb-4 tracking-tight text-zinc-50 sm:text-5xl">
          Expenses
        </h1>
        <div
          role="tablist"
          aria-label="Expense views"
          className="grid grid-cols-[repeat(5,minmax(max-content,1fr))] items-center sm:flex sm:gap-1"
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
                onClick={() => setActiveTab(tab.id)}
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
                  setActiveTab(tabs[next].id);
                  document.getElementById(`${tabs[next].id}-tab`)?.focus();
                }}
                className={cn(
                  "relative flex min-h-11 items-center justify-center gap-2 whitespace-nowrap text-xs font-medium transition-colors sm:px-4 sm:text-sm",
                  isActive
                    ? "text-accent"
                    : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/30",
                )}
              >
                <Icon
                  className={cn(
                    "hidden size-4 sm:block",
                    isActive ? "text-accent" : "text-zinc-500",
                  )}
                  aria-hidden="true"
                />
                {tab.label}
                {isActive && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent rounded-full"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </header>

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
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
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
                  expenses={visibleExpenses.filter(
                    ({ payload }) =>
                      (payload.currency || "USD") === settings.defaultCurrency,
                  )}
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
