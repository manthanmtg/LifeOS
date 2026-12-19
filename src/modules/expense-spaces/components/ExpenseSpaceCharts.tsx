"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatExpenseMoney } from "../format";
import type {
  ExpenseSpaceAnalyticsResponse,
  ExpenseSpaceNumberFormat,
} from "../types";

export default function ExpenseSpaceCharts({
  analytics,
  format,
}: {
  format: ExpenseSpaceNumberFormat;
  analytics: ExpenseSpaceAnalyticsResponse;
}) {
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
            Calendar-month spend within the selected range.
          </p>
        </figcaption>
        <div className="mb-3 flex items-center gap-2 text-xs text-zinc-400">
          <span className="h-2.5 w-2.5 rounded-full bg-success" /> Monthly spend
        </div>
        <div className="h-64 min-w-0" aria-hidden="true">
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
            minHeight={0}
            initialDimension={{ width: 320, height: 256 }}
          >
            <AreaChart data={analytics.by_month}>
              <CartesianGrid stroke="var(--zinc-800)" strokeDasharray="3 3" />
              <XAxis
                dataKey="month"
                tick={{ fill: "var(--zinc-400)", fontSize: 11 }}
              />
              <YAxis tick={{ fill: "var(--zinc-400)", fontSize: 11 }} />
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
              <Area
                type="monotone"
                dataKey="amount"
                stroke="var(--success)"
                fillOpacity={0.18}
                fill="var(--success)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}
