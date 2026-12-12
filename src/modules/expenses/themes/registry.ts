"use client";

import type { ComponentType } from "react";
import type {
  Expense,
  ExpenseSettings,
  ExpenseThemeId,
} from "../components/types";
import type {
  BudgetProgress,
  Period,
  PeriodStats,
  WalletData,
} from "../lib/stats";
import type { SweepResult } from "../hooks/useRecurringSweep";
import CalmDashboard from "./calm/CalmDashboard";
import LedgerDashboard from "./ledger/LedgerDashboard";
import OpsDashboard from "./ops/OpsDashboard";

/** Minimal shape of an active recurring template shown on the dashboard. */
export interface RecurringDueItem {
  id: string;
  name: string;
  cost: number;
  currency: string;
  billing_cycle: string;
  next_renewal_date: string;
  auto_post: boolean;
}

export interface QuickAddInput {
  amount: number;
  description: string;
  category: string;
  type: "income" | "expense";
}

/**
 * The contract between DashboardTab (logic) and theme dashboards
 * (presentation). Themes never fetch or compute — they render this.
 */
export interface ThemeDashboardProps {
  loading: boolean;
  period: Period;
  onPeriodChange: (period: Period) => void;
  settings: ExpenseSettings;
  overview?: React.ReactNode;
  stats: PeriodStats;
  wallets: WalletData[];
  budgets: BudgetProgress[];
  entries: Expense[];
  recurring: RecurringDueItem[];
  sweep: {
    running: boolean;
    error: string | null;
    result: SweepResult | null;
  };
  onQuickAdd: (input: QuickAddInput) => Promise<boolean>;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onRefresh: () => void;
}

export interface ExpenseThemeDefinition {
  id: ExpenseThemeId;
  label: string;
  description: string;
  Dashboard: ComponentType<ThemeDashboardProps>;
}

export const THEME_LABELS: Record<
  ExpenseThemeId,
  { label: string; description: string }
> = {
  calm: {
    label: "Calm",
    description: "Monthly cash flow, budget progress, and recent activity.",
  },
  ledger: {
    label: "Ledger",
    description: "A compact transaction list with dates and account totals.",
  },
  ops: {
    label: "Ops",
    description: "Daily burn rate, upcoming payments and account totals.",
  },
};

/** themeId → presentation component. Adding a theme = adding an entry here. */
export const THEMES: Record<ExpenseThemeId, ExpenseThemeDefinition> = {
  calm: {
    id: "calm",
    ...THEME_LABELS.calm,
    Dashboard: CalmDashboard as ComponentType<ThemeDashboardProps>,
  },
  ledger: {
    id: "ledger",
    ...THEME_LABELS.ledger,
    Dashboard: LedgerDashboard as ComponentType<ThemeDashboardProps>,
  },
  ops: {
    id: "ops",
    ...THEME_LABELS.ops,
    Dashboard: OpsDashboard as ComponentType<ThemeDashboardProps>,
  },
};
