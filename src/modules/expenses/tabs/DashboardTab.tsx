"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ExpenseSettings,
  ExpenseDataApi,
} from "../components/types";
import { useExpenseStats } from "../hooks/useExpenseStats";
import { useRecurringSweep } from "../hooks/useRecurringSweep";
import type { Period } from "../lib/stats";
import type { QuickAddInput, RecurringDueItem } from "../themes/registry";
import { THEMES } from "../themes/registry";
import ExpenseForm from "../components/ExpenseForm";
import ConfirmDialog from "../components/ConfirmDialog";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";

interface DashboardTabProps {
  data: ExpenseDataApi;
  settings: ExpenseSettings;
}

/**
 * Theme host for the expenses dashboard. Builds the shared view model from
 * hooks and delegates all presentation to the selected theme.
 */
export default function DashboardTab({ data, settings }: DashboardTabProps) {
  const { expenses, loading, refetch, createExpense, deleteExpense } = data;

  const [period, setPeriod] = useState<Period>(() => ({
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
  }));
  const statsBundle = useExpenseStats(expenses, settings, period);

  // Active recurring templates (recurring_expense module feeds auto-post).
  const [recurring, setRecurring] = useState<RecurringDueItem[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/content?module_type=recurring_expense")
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((body: { data?: { _id: unknown; payload: Record<string, unknown> }[] }) => {
        if (cancelled) return;
        const items = (body.data || [])
          .map((doc) => ({
            id: String(doc._id),
            name: String(doc.payload?.name ?? ""),
            cost: Number(doc.payload?.cost ?? 0),
            currency: String(doc.payload?.currency ?? "USD"),
            billing_cycle: String(doc.payload?.billing_cycle ?? "monthly"),
            next_renewal_date: String(doc.payload?.next_renewal_date ?? ""),
            auto_post: doc.payload?.auto_post === true,
          }))
          .filter((t) => t.name);
        setRecurring(items);
      })
      .catch(() => {
        // Recurring strip is best-effort; silently empty on failure.
      });
    return () => {
      cancelled = true;
    };
  }, [refetch]);

  const sweep = useRecurringSweep(true);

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
      });
      return !!created;
    },
    [createExpense],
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

  // When the viewed period has no entries, show the latest overall activity
  // instead of an empty list (hero stats stay period-scoped).
  const displayEntries = statsBundle.periodEntries.length
    ? statsBundle.periodEntries
    : expenses
        .slice()
        .sort(
          (a, b) =>
            new Date(b.payload.date).getTime() - new Date(a.payload.date).getTime(),
        )
        .slice(0, 8);

  if (loading && expenses.length === 0 && !data.error) {
    return <AdminModuleSkeleton withHeader={false} />;
  }

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <ThemeDashboard
          loading={loading}
          period={period}
          onPeriodChange={setPeriod}
          settings={settings}
          stats={statsBundle.stats}
          wallets={statsBundle.wallets}
          budgets={statsBundle.budgets}
          entries={displayEntries}
          recurring={recurring}
          sweep={sweep}
          onQuickAdd={handleQuickAdd}
          onEdit={openForm}
          onDelete={setPendingDelete}
          onRefresh={() => void refetch()}
        />
      </motion.div>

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
