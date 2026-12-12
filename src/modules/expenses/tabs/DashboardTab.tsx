"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { DashboardTabProps } from "../components/types";
import { useExpenseStats } from "../hooks/useExpenseStats";
import { toPeriod, type Period } from "../lib/stats";
import { resolveTimeZone } from "../lib/timezone";
import type { ExpenseScheduleRecord } from "@/lib/expenses/schedules";
import type { QuickAddInput, RecurringDueItem } from "../themes/registry";
import { THEMES } from "../themes/registry";
import SpendingOverview from "../components/SpendingOverview";
import ExpenseForm from "../components/ExpenseForm";
import ConfirmDialog from "../components/ConfirmDialog";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";

/**
 * Theme host for the expenses dashboard. Builds the shared view model from
 * hooks and delegates all presentation to the selected theme.
 */
export default function DashboardTab({
  data,
  settings,
  sweep,
}: DashboardTabProps) {
  const { expenses, loading, refetch, createExpense, deleteExpense } = data;

  // Entries are bucketed into billing periods in the configured timezone.
  const timeZone = resolveTimeZone(settings);
  const monthStartDay = settings.monthStartDay;
  const [period, setPeriod] = useState<Period>(() =>
    toPeriod(new Date().toISOString(), monthStartDay, timeZone),
  );
  // Re-anchor the period when the timezone or billing-month setting changes
  // (adjusting state during render — no effect needed).
  const anchor = `${monthStartDay}|${timeZone}`;
  const [lastAnchor, setLastAnchor] = useState(anchor);
  if (lastAnchor !== anchor) {
    setLastAnchor(anchor);
    setPeriod(toPeriod(new Date().toISOString(), monthStartDay, timeZone));
  }
  const statsBundle = useExpenseStats(expenses, settings, period);
  const [recurring, setRecurring] = useState<RecurringDueItem[]>([]);

  useEffect(() => {
    if (sweep.running) return;
    let cancelled = false;

    fetch("/api/expenses/schedules")
      .then((response) => (response.ok ? response.json() : { data: [] }))
      .then(({ data }: { data?: ExpenseScheduleRecord[] }) => {
        if (cancelled) return;
        setRecurring(
          (data ?? [])
            .filter((schedule) => schedule.active)
            .map((schedule) => ({
              id: schedule.id,
              name: schedule.description,
              cost: schedule.amount,
              currency: schedule.currency,
              billing_cycle: schedule.billing_cycle,
              next_renewal_date: schedule.next_date,
              auto_post: true,
            })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sweep.running, sweep.result]);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openForm = useCallback((id: string) => {
    setEditingId(id === "" ? null : id);
    setShowForm(true);
  }, []);

  const handleQuickAdd = useCallback(
    async (input: QuickAddInput) => {
      const created = await createExpense({
        ...input,
        date: new Date().toISOString(),
        currency: settings.defaultCurrency,
        account: settings.defaultAccount,
      });
      return !!created;
    },
    [createExpense, settings.defaultCurrency, settings.defaultAccount],
  );

  const handleDelete = useCallback(async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    await deleteExpense(pendingDelete);
    setIsDeleting(false);
    setPendingDelete(null);
  }, [pendingDelete, deleteExpense]);

  const theme = THEMES[settings.theme] ?? THEMES.calm;
  const ThemeDashboard = theme.Dashboard;

  if (loading && expenses.length === 0 && !data.error) {
    return <AdminModuleSkeleton withHeader={false} />;
  }

  return (
    <>
      <ThemeDashboard
        loading={loading}
        period={period}
        onPeriodChange={setPeriod}
        settings={settings}
        overview={
          <SpendingOverview
            key={period.year + "-" + period.month}
            bundle={statsBundle}
            period={period}
            settings={settings}
          />
        }
        stats={statsBundle.stats}
        wallets={statsBundle.wallets}
        budgets={statsBundle.budgets}
        entries={statsBundle.periodEntries}
        recurring={recurring}
        sweep={sweep}
        onQuickAdd={handleQuickAdd}
        onEdit={openForm}
        onDelete={setPendingDelete}
        onRefresh={() => void refetch()}
      />

      <AnimatePresence>
        {showForm && (
          <ExpenseForm
            expenses={expenses}
            settings={settings}
            editingId={editingId}
            onClose={() => {
              setShowForm(false);
              setEditingId(null);
            }}
            onSave={async (input) => {
              if (editingId) {
                return data.updateExpense(editingId, input);
              }
              return !!(await createExpense(input));
            }}
          />
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete entry?"
        message="This permanently removes the transaction from your ledger."
        confirmLabel={isDeleting ? "Deleting…" : "Delete"}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
