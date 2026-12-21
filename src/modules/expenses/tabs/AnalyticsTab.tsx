"use client";

import { useState, useMemo } from "react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ReTooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Calendar,
  Tag,
  Layers,
  TrendingUp,
  TrendingDown,
  Target,
  Scale,
  ChevronDown,
} from "lucide-react";
import { AnalyticsTabProps } from "../components/types";
import { currencySymbol, formatNumber } from "../lib/format";
import {
  annualMonthlyBreakdown,
  availableYears,
  categoryTotals,
  computePeriodStats,
  previousPeriod,
  subcategoryTotals,
  tagTotals,
  toPeriod,
} from "../lib/stats";
import { cn } from "@/lib/utils";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { resolveTimeZone } from "../lib/timezone";

import { chartColors } from "../components/SpendingOverview";
const CHART_COLORS = [
  ...chartColors,
  "var(--accent)",
  "var(--warning)",
  "var(--success)",
  "var(--danger)",
  "var(--color-zinc-400)",
  "var(--color-accent-hover)",
  "var(--color-warning-muted)",
  "var(--color-success-muted)",
  "var(--color-danger-muted)",
  "var(--zinc-400)",
];

const INCOME_COLOR = "var(--success)";
const EXPENSE_COLOR = "var(--series-primary)";

export default function AnalyticsTab({
  expenses,
  loading,
  settings,
}: AnalyticsTabProps) {
  const reduceMotion = useReducedMotion();
  const sectionTransition = {
    initial: reduceMotion ? (false as const) : { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: reduceMotion ? 0 : 0.16 },
  };
  const [selectedYear, setSelectedYear] = useState(() =>
    new Date().getFullYear().toString(),
  );
  const [activeTab, setActiveTab] = useState<
    "overview" | "categories" | "tags"
  >("overview");
  const [drillCategory, setDrillCategory] = useState<string | null>(null);
  const sym = currencySymbol(settings.defaultCurrency);
  const fmt = (n: number) => formatNumber(n, settings.numberFormat);
  const trackIncome = settings.trackIncome !== false;
  const timeZone = resolveTimeZone(settings);

  const years = useMemo(
    () => availableYears(expenses, settings.monthStartDay || 1, timeZone),
    [expenses, settings.monthStartDay, timeZone],
  );
  const year = parseInt(selectedYear, 10);
  const monthStartDay = settings.monthStartDay || 1;

  const annualStats = useMemo(
    () => annualMonthlyBreakdown(expenses, year, monthStartDay, timeZone),
    [expenses, year, monthStartDay, timeZone],
  );

  const summary = useMemo(() => {
    const totalIncome = annualStats.reduce((sum, m) => sum + m.income, 0);
    const totalExpense = annualStats.reduce((sum, m) => sum + m.expense, 0);
    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;
    return { totalIncome, totalExpense, netSavings, savingsRate };
  }, [annualStats]);

  const yearEntries = useMemo(
    () =>
      expenses.filter(
        (e) => toPeriod(e.payload.date, monthStartDay, timeZone).year === year,
      ),
    [expenses, year, monthStartDay, timeZone],
  );

  const categoryData = useMemo(
    () => categoryTotals(yearEntries, settings.categories),
    [yearEntries, settings.categories],
  );

  const drillSubcategories = useMemo(
    () =>
      drillCategory
        ? subcategoryTotals(yearEntries, drillCategory, settings.categories)
        : [],
    [yearEntries, drillCategory, settings.categories],
  );

  const tagData = useMemo(() => tagTotals(yearEntries), [yearEntries]);

  // Month-over-month for the latest active month of the selected year.
  const mom = useMemo(() => {
    const now = new Date();
    const latest =
      now.getFullYear() === year
        ? { year, month: now.getMonth() }
        : (() => {
            const last = annualStats.reduce(
              (acc, m, i) => (m.income > 0 || m.expense > 0 ? i : acc),
              -1,
            );
            return last >= 0 ? { year, month: last } : { year, month: 11 };
          })();
    const current = computePeriodStats(
      expenses,
      latest,
      settings,
      new Date(),
      timeZone,
    );
    const previous = computePeriodStats(
      expenses,
      previousPeriod(latest),
      settings,
      new Date(),
      timeZone,
    );
    const label = new Date(latest.year, latest.month, 1).toLocaleString(
      "default",
      {
        month: "long",
      },
    );
    return { label, current, previous };
  }, [expenses, settings, year, annualStats, timeZone]);

  const momRows = [
    ...(trackIncome
      ? ([
          {
            name: "Income",
            current: mom.current.income,
            previous: mom.previous.income,
          },
        ] as const)
      : []),
    {
      name: "Expense",
      current: mom.current.expense,
      previous: mom.previous.expense,
    },
    ...(trackIncome
      ? ([
          { name: "Net", current: mom.current.net, previous: mom.previous.net },
        ] as const)
      : []),
  ] as const;

  if (loading && expenses.length === 0) {
    return (
      <AnalyticsLoadingSkeleton
        trackIncome={trackIncome}
        currency={settings.defaultCurrency}
      />
    );
  }

  return (
    <div className="min-w-0 space-y-3 lg:space-y-6 lg:pb-8">
      <h2 className="font-semibold text-xl text-zinc-50 lg:text-2xl">
        Spending analytics{" "}
        <span className="ml-2 font-sans text-sm text-zinc-400">
          {settings.defaultCurrency}
        </span>
      </h2>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-2 lg:gap-4 lg:p-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-lg:w-full lg:gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 shadow-inner lg:rounded-2xl lg:px-4 lg:py-2">
            <Calendar className="w-4 h-4 text-accent" aria-hidden="true" />
            <label className="sr-only" htmlFor="analytics-year">
              Year
            </label>
            <select
              id="analytics-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="cursor-pointer bg-transparent text-base font-semibold tracking-tight text-zinc-50 focus-visible:outline-accent max-lg:min-h-11 lg:text-sm lg:font-semibold"
            >
              {years.map((y) => (
                <option key={y} value={y.toString()} className="bg-zinc-900">
                  {y}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 text-zinc-600" aria-hidden="true" />
          </div>

          <div className="grid w-full grid-cols-3 gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1 lg:flex lg:w-auto lg:flex-wrap lg:rounded-2xl">
            {["overview", "categories", "tags"].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  setActiveTab(t as "overview" | "categories" | "tags")
                }
                aria-pressed={activeTab === t}
                className={cn(
                  "min-h-11 rounded-lg px-1 py-1.5 text-xs font-medium capitalize transition-colors lg:min-h-0 lg:rounded-xl lg:px-4 lg:font-semibold tracking-normal",
                  activeTab === t
                    ? "bg-zinc-800 text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-300",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <div className="px-4 py-2 bg-zinc-950 rounded-2xl border border-zinc-800 text-xs font-semibold text-zinc-400 tracking-normal">
            {mom.label}
          </div>
        </div>
      </div>

      {/* Summary cards */}
      <div className={trackIncome ? "space-y-4" : "grid gap-3 sm:grid-cols-2"}>
        <div
          className={
            trackIncome
              ? "grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4"
              : "grid"
          }
        >
          {trackIncome && (
            <StatCard
              label="Income"
              value={`${sym}${fmt(summary.totalIncome)}`}
              tone="text-success"
              icon={TrendingUp}
              delay={0}
            />
          )}
          <StatCard
            label="Spending"
            value={`${sym}${fmt(summary.totalExpense)}`}
            tone="text-zinc-50"
            icon={TrendingDown}
            delay={0.1}
          />
          {trackIncome && (
            <>
              <StatCard
                label="Net cash flow"
                value={`${summary.netSavings < 0 ? "-" : "+"}${sym}${fmt(Math.abs(summary.netSavings))}`}
                tone={summary.netSavings >= 0 ? "text-accent" : "text-danger"}
                icon={Scale}
                delay={0.2}
              />
              <StatCard
                label="Savings rate"
                value={`${summary.savingsRate.toFixed(1)}%`}
                tone="text-zinc-50"
                icon={Target}
                delay={0.3}
                progress={Math.max(0, Math.min(100, summary.savingsRate))}
              />
            </>
          )}
        </div>

        {/* MoM comparison */}
        <div
          className={
            trackIncome
              ? "grid grid-cols-1 gap-2 sm:grid-cols-3 lg:gap-4"
              : "grid"
          }
        >
          {momRows.map((row) => {
            const delta =
              row.previous === 0
                ? null
                : ((row.current - row.previous) / Math.abs(row.previous)) * 100;
            return (
              <div
                key={row.name}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl border border-zinc-800 bg-zinc-900 p-3 lg:block lg:rounded-2xl lg:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-2 lg:mb-1">
                  <p className="text-xs font-semibold tracking-normal text-zinc-500">
                    {row.name} · {mom.label}
                  </p>
                  {delta !== null && (
                    <span
                      className={cn(
                        "text-xs font-semibold",
                        row.name === "Expense"
                          ? delta > 0
                            ? "text-danger"
                            : "text-success"
                          : delta >= 0
                            ? "text-success"
                            : "text-danger",
                      )}
                    >
                      {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(0)}%
                    </span>
                  )}
                </div>
                <p className="text-right text-sm font-bold tracking-tight text-zinc-50 tabular-nums lg:text-left lg:text-lg lg:font-semibold">
                  {sym}
                  {fmt(row.current)}
                </p>
                <p className="col-span-2 text-xs text-zinc-400 lg:mt-0.5 lg:font-bold tracking-normal lg:text-zinc-600">
                  prev {sym}
                  {fmt(row.previous)}
                </p>
              </div>
            );
          })}
        </div>
      </div>
      <AnimatePresence mode="wait">
        {activeTab === "overview" && (
          <motion.div
            key="overview"
            {...sectionTransition}
            className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6"
          >
            <div className="min-w-0 lg:col-span-2 surface p-4 sm:p-5 relative">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-xl font-semibold text-zinc-50 tracking-tight flex items-center gap-2">
                    <TrendingUp
                      className="w-5 h-5 text-accent"
                      aria-hidden="true"
                    />{" "}
                    Cash Flow Trend
                  </h3>
                  <p className="text-zinc-500 text-xs font-bold tracking-normal mt-1">
                    {trackIncome
                      ? "Income vs expense by month"
                      : "Spending by month"}
                  </p>
                </div>
              </div>
              <div className="h-[260px] min-w-0 w-full lg:h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={annualStats}>
                    <defs>
                      <linearGradient id="colorInc" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor={INCOME_COLOR}
                          stopOpacity={0.2}
                        />
                        <stop
                          offset="95%"
                          stopColor={INCOME_COLOR}
                          stopOpacity={0}
                        />
                      </linearGradient>
                      <linearGradient id="colorExp" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor={EXPENSE_COLOR}
                          stopOpacity={0.1}
                        />
                        <stop
                          offset="95%"
                          stopColor={EXPENSE_COLOR}
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--zinc-800)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "var(--zinc-400)",
                        fontSize: 11,
                        fontWeight: 900,
                      }}
                      dy={10}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "var(--zinc-400)",
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                      tickFormatter={(val) =>
                        `${sym}${val > 1000 ? (val / 1000).toFixed(0) + "k" : val}`
                      }
                    />
                    <ReTooltip
                      contentStyle={{
                        backgroundColor: "var(--surface)",
                        borderRadius: "12px",
                        border: "1px solid var(--zinc-800)",
                        padding: "12px",
                      }}
                      itemStyle={{
                        fontSize: "12px",
                        fontWeight: "600",
                      }}
                    />
                    <Legend verticalAlign="top" height={36} iconType="circle" />
                    {trackIncome && (
                      <Area
                        isAnimationActive={!reduceMotion}
                        animationDuration={350}
                        name="Income"
                        type="monotone"
                        dataKey="income"
                        stroke={INCOME_COLOR}
                        strokeWidth={3}
                        fillOpacity={1}
                        fill="url(#colorInc)"
                      />
                    )}
                    <Area
                      isAnimationActive={!reduceMotion}
                      animationDuration={350}
                      name="Expense"
                      type="monotone"
                      dataKey="expense"
                      stroke={EXPENSE_COLOR}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorExp)"
                      strokeDasharray={trackIncome ? "5 5" : undefined}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 flex flex-col relative overflow-hidden">
              <h3 className="text-xl font-semibold text-zinc-50 tracking-tight mb-2 flex items-center gap-2">
                <Target className="w-5 h-5 text-accent" aria-hidden="true" />{" "}
                Monthly Summary
              </h3>
              <p className="text-zinc-500 text-xs font-bold tracking-normal mb-10">
                Averages and biggest categories
              </p>

              <div className="flex-1 space-y-8">
                {trackIncome && (
                  <div>
                    <div className="flex justify-between items-end mb-3">
                      <span className="text-xs font-semibold text-zinc-500 tracking-normal">
                        Net saved
                      </span>
                      <span className="text-lg font-semibold text-zinc-50 italic">
                        {fmt(summary.netSavings)} {sym}
                      </span>
                    </div>
                    <div className="h-6 bg-zinc-950 rounded-2xl border border-zinc-800 p-1 flex">
                      <motion.div
                        className="bg-accent rounded-xl"
                        initial={{ width: 0 }}
                        animate={{
                          width: `${Math.max(5, Math.min(100, summary.savingsRate))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div
                  className={cn(
                    "grid gap-3",
                    trackIncome && "sm:grid-cols-2 lg:grid-cols-1",
                  )}
                >
                  {trackIncome && (
                    <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-2xl group">
                      <p className="text-xs font-semibold text-zinc-600 uppercase mb-1">
                        Avg Monthly In
                      </p>
                      <p className="text-xl font-semibold text-success tracking-tighter">
                        {sym}
                        {fmt(summary.totalIncome / 12)}
                      </p>
                    </div>
                  )}
                  <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-2xl group">
                    <p className="text-xs font-semibold text-zinc-600 uppercase mb-1">
                      Avg Monthly Out
                    </p>
                    <p className="text-xl font-semibold text-zinc-50 tracking-tighter">
                      {sym}
                      {fmt(summary.totalExpense / 12)}
                    </p>
                  </div>
                </div>

                <div className="pt-6 border-t border-zinc-800/50">
                  <h4 className="text-xs font-semibold text-zinc-500 tracking-normal mb-4">
                    Top categories
                  </h4>
                  <div className="space-y-4">
                    {categoryData.expense.slice(0, 3).map((item, idx) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-zinc-700 italic">
                            0{idx + 1}
                          </span>
                          <span className="text-xs font-semibold text-zinc-300 uppercase">
                            {item.name}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-danger/70">
                          -{sym}
                          {fmt(item.value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === "categories" && (
          <motion.div
            key="categories"
            {...sectionTransition}
            className={cn(
              "grid grid-cols-1 gap-4 sm:gap-6",
              trackIncome && "lg:grid-cols-2",
            )}
          >
            {/* Expense Breakdown with subcategory drill-down */}
            <div className="surface p-4 sm:p-5 relative">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xl font-semibold text-zinc-50 tracking-tight flex items-center gap-2">
                  <Layers className="w-5 h-5 text-danger" aria-hidden="true" />{" "}
                  Expense Breakdown
                </h3>
                {drillCategory && (
                  <button
                    type="button"
                    onClick={() => setDrillCategory(null)}
                    className="text-xs font-semibold tracking-normal text-accent hover:text-accent-hover"
                  >
                    ← All categories
                  </button>
                )}
              </div>
              <p className="text-zinc-500 text-xs font-bold tracking-normal mb-8">
                {drillCategory
                  ? `Subcategory breakdown · ${drillCategory}`
                  : "Click a slice to drill into subcategories"}
              </p>

              {drillCategory ? (
                <div className="space-y-4">
                  {drillSubcategories.length === 0 ? (
                    <p className="text-xs font-bold text-zinc-600 italic text-center py-12">
                      No subcategory data for {drillCategory}
                    </p>
                  ) : (
                    drillSubcategories.map((sub, i) => (
                      <div key={sub.name}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-300 uppercase">
                            {sub.name}
                          </span>
                          <span className="text-xs font-semibold text-zinc-50">
                            {sym}
                            {fmt(sub.value)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-zinc-950 rounded-full overflow-hidden mt-1">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${
                                drillSubcategories[0].value > 0
                                  ? (sub.value / drillSubcategories[0].value) *
                                    100
                                  : 0
                              }%`,
                              backgroundColor:
                                CHART_COLORS[i % CHART_COLORS.length],
                            }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="flex flex-col md:flex-row items-center gap-8">
                  <div className="w-full md:w-1/2 h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          isAnimationActive={!reduceMotion}
                          animationDuration={350}
                          data={categoryData.expense}
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={5}
                          dataKey="value"
                          onClick={(_, index) =>
                            setDrillCategory(
                              categoryData.expense[index]?.name ?? null,
                            )
                          }
                          cursor="pointer"
                        >
                          {categoryData.expense.map((_, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={CHART_COLORS[index % CHART_COLORS.length]}
                              stroke="none"
                            />
                          ))}
                        </Pie>
                        <ReTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="w-full md:w-1/2 space-y-4">
                    {categoryData.expense.slice(0, 5).map((cat, i) => (
                      <button
                        type="button"
                        key={cat.name}
                        onClick={() => setDrillCategory(cat.name)}
                        className="w-full text-left group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-400 tracking-normal group-hover:text-accent transition-colors">
                            {cat.name}
                          </span>
                          <span className="text-xs font-semibold text-zinc-50">
                            {summary.totalExpense > 0
                              ? (
                                  (cat.value / summary.totalExpense) *
                                  100
                                ).toFixed(0)
                              : 0}
                            %
                          </span>
                        </div>
                        <div className="h-1 w-full bg-zinc-950 rounded-full overflow-hidden mt-1">
                          <div
                            className="h-full"
                            style={{
                              width: `${summary.totalExpense > 0 ? (cat.value / summary.totalExpense) * 100 : 0}%`,
                              backgroundColor:
                                CHART_COLORS[i % CHART_COLORS.length],
                            }}
                          />
                        </div>
                      </button>
                    ))}
                    {categoryData.expense.length === 0 && (
                      <p className="text-xs font-bold text-zinc-600 italic text-center py-12">
                        Zero expense data for {selectedYear}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Income Breakdown */}
            {trackIncome && (
              <div className="surface p-4 sm:p-5 relative">
                <h3 className="text-xl font-semibold text-zinc-50 tracking-tight mb-2 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-success" aria-hidden="true" />{" "}
                  Income Sources
                </h3>
                <p className="text-zinc-500 text-xs font-bold tracking-normal mb-8">
                  Where income comes from
                </p>

                <div className="flex flex-col md:flex-row items-center gap-8">
                  <div className="w-full md:w-1/2 h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          isAnimationActive={!reduceMotion}
                          animationDuration={350}
                          data={categoryData.income}
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {categoryData.income.map((_, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={CHART_COLORS[index % CHART_COLORS.length]}
                              stroke="none"
                            />
                          ))}
                        </Pie>
                        <ReTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="w-full md:w-1/2 space-y-4">
                    {categoryData.income.slice(0, 5).map((cat, i) => (
                      <div key={cat.name} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-400 tracking-normal">
                            {cat.name}
                          </span>
                          <span className="text-xs font-semibold text-success">
                            {summary.totalIncome > 0
                              ? (
                                  (cat.value / summary.totalIncome) *
                                  100
                                ).toFixed(0)
                              : 0}
                            %
                          </span>
                        </div>
                        <div className="h-1 w-full bg-zinc-950 rounded-full overflow-hidden">
                          <div
                            className="h-full"
                            style={{
                              width: `${summary.totalIncome > 0 ? (cat.value / summary.totalIncome) * 100 : 0}%`,
                              backgroundColor:
                                CHART_COLORS[i % CHART_COLORS.length],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                    {categoryData.income.length === 0 && (
                      <p className="text-xs font-bold text-zinc-600 italic text-center py-12">
                        No income data yet
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {activeTab === "tags" && (
          <motion.div
            key="tags"
            {...sectionTransition}
            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5"
          >
            <div className="flex items-center justify-between mb-10">
              <div>
                <h3 className="text-2xl font-semibold text-zinc-50 tracking-tight flex items-center gap-3">
                  <Tag className="w-6 h-6 text-accent" aria-hidden="true" />{" "}
                  Tags
                </h3>
                <p className="text-zinc-500 text-xs font-bold tracking-normal mt-2">
                  Amounts by tag
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 lg:gap-6">
              {tagData.map((tag, idx) => (
                <motion.div
                  key={tag.name}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="min-w-0 bg-zinc-950 p-3 lg:p-6 rounded-2xl lg:rounded-2xl border border-zinc-800 hover:border-accent/40 hover:bg-zinc-900/50 transition-all group relative overflow-hidden"
                >
                  <div className="relative z-10 flex flex-col items-center text-center">
                    <span className="text-xs font-semibold text-zinc-600 tracking-normal mb-2 group-hover:text-accent transition-colors">
                      {tag.name}
                    </span>
                    <p className="text-xl font-semibold text-zinc-50 tracking-tighter mb-4 italic">
                      {sym}
                      {fmt(tag.total)}
                    </p>
                    <div className="flex w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-success opacity-70"
                        style={{
                          width: `${tag.total > 0 ? (tag.income / tag.total) * 100 : 0}%`,
                        }}
                      />
                      <div
                        className="h-full bg-danger opacity-70"
                        style={{
                          width: `${tag.total > 0 ? (tag.expense / tag.total) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between w-full mt-2 opacity-30 group-hover:opacity-100 transition-opacity">
                      <span className="text-xs font-semibold text-success">
                        +{fmt(tag.income)}
                      </span>
                      <span className="text-xs font-semibold text-danger">
                        -{fmt(tag.expense)}
                      </span>
                    </div>
                  </div>
                </motion.div>
              ))}
              {tagData.length === 0 && (
                <div className="col-span-full py-20 text-center border border-dashed border-zinc-800 rounded-2xl">
                  <p className="text-zinc-600 font-bold tracking-normal italic">
                    No tagged entries yet
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const ANALYTICS_SUMMARY_KEYS = ["income", "spending", "net", "rate"] as const;
const ANALYTICS_MOM_KEYS = ["income", "expense", "net"] as const;
const ANALYTICS_DETAIL_KEYS = ["avg", "top", "share"] as const;

function AnalyticsLoadingSkeleton({
  trackIncome,
  currency,
}: {
  trackIncome: boolean;
  currency: string;
}) {
  const summaryKeys = trackIncome ? ANALYTICS_SUMMARY_KEYS : ["spending"];
  const momKeys = trackIncome ? ANALYTICS_MOM_KEYS : ["expense"];

  return (
    <div
      role="status"
      aria-label="Loading spending analytics"
      aria-busy="true"
      className="min-w-0 space-y-3 lg:space-y-6 lg:pb-8 motion-safe:animate-pulse"
    >
      <div className="flex items-baseline gap-2">
        <h2 className="font-semibold text-xl text-zinc-50 lg:text-2xl">
          Spending analytics
        </h2>
        <span className="font-sans text-sm text-zinc-400">{currency}</span>
      </div>

      {/* Controls bar */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-2 lg:gap-4 lg:p-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-lg:w-full lg:gap-3">
          <SkeletonBlock className="h-11 w-28 rounded-xl lg:h-9 lg:rounded-2xl" />
          <SkeletonBlock className="h-11 w-full rounded-xl lg:h-9 lg:w-64 lg:rounded-2xl" />
        </div>
        <SkeletonBlock className="hidden h-8 w-24 rounded-2xl lg:block" />
      </div>

      {/* Summary + MoM cards */}
      <div className={trackIncome ? "space-y-4" : "grid gap-3 sm:grid-cols-2"}>
        <div
          className={
            trackIncome
              ? "grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4"
              : "grid"
          }
        >
          {summaryKeys.map((key) => (
            <div
              key={key}
              className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 sm:p-5"
            >
              <SkeletonBlock className="h-4 w-24" />
              <SkeletonBlock className="mt-3 h-7 w-28 sm:h-9 sm:w-32" />
            </div>
          ))}
        </div>

        <div
          className={
            trackIncome
              ? "grid grid-cols-1 gap-2 sm:grid-cols-3 lg:gap-4"
              : "grid"
          }
        >
          {momKeys.map((key) => (
            <div
              key={key}
              className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-900 p-3 lg:rounded-2xl lg:p-4"
            >
              <SkeletonBlock className="h-3 w-28" />
              <SkeletonBlock className="mt-2 h-5 w-20 lg:h-6 lg:w-24" />
              <SkeletonBlock className="mt-1.5 h-3 w-16" />
            </div>
          ))}
        </div>
      </div>

      {/* Chart + summary panel */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        <div className="min-w-0 surface p-4 sm:p-5 lg:col-span-2">
          <SkeletonBlock className="h-6 w-44" />
          <SkeletonBlock className="mt-2 h-3 w-52" />
          <SkeletonBlock className="mt-6 h-[260px] w-full rounded-xl lg:h-[320px]" />
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
          <SkeletonBlock className="h-6 w-40" />
          <SkeletonBlock className="mt-2 h-3 w-48" />
          <div className="mt-8 space-y-6">
            {ANALYTICS_DETAIL_KEYS.map((key) => (
              <div key={key} className="space-y-2">
                <SkeletonBlock className="h-3 w-24" />
                <SkeletonBlock className="h-6 w-32" />
                <SkeletonBlock className="h-1.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
  icon: Icon,
  delay,
  progress,
}: {
  label: string;
  value: string;
  tone: string;
  icon: React.ComponentType<{ className?: string }>;
  delay: number;
  progress?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: delay / 3, duration: 0.18 }}
      className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 sm:p-5"
    >
      <p className="flex items-center gap-2 text-sm font-medium text-zinc-400">
        <Icon className="size-4 text-accent" aria-hidden="true" /> {label}
      </p>
      <h3
        className={cn(
          "mt-1 break-words font-semibold text-xl tracking-tight sm:mt-2 sm:text-3xl",
          tone,
        )}
      >
        {value}
      </h3>
      {progress !== undefined && (
        <div
          className="mt-4 h-1 w-full overflow-hidden rounded-full bg-zinc-800"
          aria-hidden="true"
        >
          <div className="h-full bg-accent" style={{ width: `${progress}%` }} />
        </div>
      )}
    </motion.div>
  );
}
