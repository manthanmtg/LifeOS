"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { monthlySpendSeries } from "../monthlySpend";
import { formatExpenseMoney } from "../format";
import type {
  ExpenseSpaceAnalyticsResponse,
  ExpenseSpaceNumberFormat,
} from "../types";

const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function formatMonth(month: unknown) {
  if (typeof month !== "string") return "";
  const date = new Date(month + "-01T00:00:00Z");
  return Number.isNaN(date.getTime()) ? month : monthLabel.format(date);
}

export default function ExpenseSpaceCharts({
  analytics,
  format,
}: {
  format: ExpenseSpaceNumberFormat;
  analytics: ExpenseSpaceAnalyticsResponse;
}) {
  const months = useMemo(
    () => monthlySpendSeries(analytics.by_month),
    [analytics.by_month],
  );
  const [chartWidth, setChartWidth] = useState(320);
  const compact = chartWidth < months.length * 38 + 48;
  const amountLabel = new Intl.NumberFormat(
    format === "indian" ? "en-IN" : "en-US",
    {
      notation: "compact",
      maximumFractionDigits: 2,
    },
  );

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <figure className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
        <figcaption className="mb-4">
          <p className="font-semibold text-zinc-50">Category allocation</p>
          <p className="mt-1 text-xs text-zinc-400">
            Top categories by amount spent.
          </p>
        </figcaption>
        <div className="mb-3 flex items-center gap-2 text-xs text-zinc-400">
          <span className="h-2.5 w-2.5 rounded-sm bg-accent" /> Spend by
          category
        </div>
        <div className="h-64 min-w-0" aria-hidden="true">
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
            minHeight={0}
            initialDimension={{ width: 320, height: 256 }}
          >
            <BarChart
              data={analytics.by_category.slice(0, 8)}
              layout="vertical"
            >
              <CartesianGrid stroke="var(--zinc-800)" strokeDasharray="3 3" />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="name"
                width={90}
                tickFormatter={(label: string) =>
                  label.length > 13 ? label.slice(0, 12) + "…" : label
                }
                tick={{ fill: "var(--zinc-400)", fontSize: 11 }}
              />
              <Tooltip
                formatter={(value) => [
                  formatExpenseMoney(Number(value), analytics.currency, format),
                  "Spent",
                ]}
                cursor={{ fill: "var(--zinc-800)", stroke: "var(--zinc-700)" }}
                contentStyle={{
                  background: "var(--zinc-950)",
                  border: "1px solid var(--zinc-800)",
                  borderRadius: 12,
                }}
              />
              <Bar
                dataKey="amount"
                fill="var(--accent)"
                radius={[0, 6, 6, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>

      <figure className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
        <figcaption className="mb-4">
          <p className="font-semibold text-zinc-50">Monthly trend</p>
          <p className="mt-1 text-xs text-zinc-400">
            Monthly totals in the selected date range.
          </p>
        </figcaption>
        <div className="mb-3 flex items-center gap-2 text-xs text-zinc-400">
          <span className="h-2.5 w-2.5 rounded-sm bg-success" /> Monthly spend (
          {analytics.currency})
        </div>
        <div className="overflow-x-auto [&_g:focus:not(:focus-visible)]:outline-none">
          <div
            className="h-64 pr-px"
            style={{ minWidth: months.length * 15 + 48 }}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              minHeight={0}
              onResize={setChartWidth}
              initialDimension={{ width: 320, height: 256 }}
            >
              <BarChart
                data={months}
                title="Monthly spend"
                barCategoryGap="14%"
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--zinc-800)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="month"
                  tickFormatter={(month: string) =>
                    month.slice(5) + "/" + month.slice(2, 4)
                  }
                  interval={0}
                  angle={compact ? -65 : 0}
                  textAnchor={compact ? "end" : "middle"}
                  height={compact ? 48 : 30}
                  tickLine={false}
                  tickMargin={10}
                  axisLine={{ stroke: "var(--zinc-700)" }}
                  tick={{
                    fill: "var(--zinc-400)",
                    fontSize: compact ? 10 : 11,
                  }}
                />
                <YAxis
                  width="auto"
                  tickFormatter={amountLabel.format}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tick={{ fill: "var(--zinc-400)", fontSize: 11 }}
                />
                <Tooltip
                  separator=" "
                  labelFormatter={formatMonth}
                  formatter={(value) => [
                    formatExpenseMoney(
                      Number(value),
                      analytics.currency,
                      format,
                    ),
                    "Spent",
                  ]}
                  cursor={{ fill: "var(--zinc-800)", fillOpacity: 0.5 }}
                  itemStyle={{ color: "var(--zinc-100)" }}
                  contentStyle={{
                    background: "var(--zinc-950)",
                    border: "1px solid var(--zinc-800)",
                    borderRadius: 12,
                  }}
                />
                <Bar
                  dataKey="amount"
                  fill="var(--success)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </figure>
    </div>
  );
}
