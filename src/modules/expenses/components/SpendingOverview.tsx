"use client";

import { useId, useMemo, useState } from "react";
import { ChartPie, Wallet } from "lucide-react";
import { formatExpenseAmount } from "../lib/format";
import { resolveTimeZone, zonedDateKey } from "../lib/timezone";
import type { ExpenseSettings } from "./types";
import type { UseExpenseStatsResult } from "../hooks/useExpenseStats";
import type { Period } from "../lib/stats";
import { periodLabel } from "../lib/stats";

export const chartColors = [
  "var(--series-primary)",
  "var(--series-secondary)",
  "var(--series-third)",
  "var(--series-fourth)",
  "var(--zinc-500)",
];

export default function SpendingOverview({
  bundle,
  settings,
  period,
}: {
  bundle: UseExpenseStatsResult;
  settings: ExpenseSettings;
  period: Period;
}) {
  const id = useId();
  const [cursor, setCursor] = useState<number | null>(null);
  const { defaultCurrency: currency, numberFormat } = settings;
  const money = (value: number) =>
    formatExpenseAmount(value, currency, numberFormat);
  const zone = resolveTimeZone(settings);
  const total = bundle.stats.expense;
  const { points, slices, count } = useMemo(() => {
    const expenses = bundle.periodEntries.filter(
      ({ payload: p }) =>
        p.type !== "income" && (p.currency || "USD") === currency,
    );

    const categories = bundle.categories.expense;
    const slices =
      categories.length <= 5
        ? categories
        : [
            ...categories.slice(0, 4),
            {
              name: "Remaining",
              value: categories.slice(4).reduce((sum, c) => sum + c.value, 0),
            },
          ];
    const daily = new Map<string, number>();
    for (const { payload: p } of expenses) {
      const key = zonedDateKey(p.date, zone);
      daily.set(key, (daily.get(key) ?? 0) + p.amount);
    }
    // Use calendar dates as keys so DST does not shift a point to another day.
    const start = Date.UTC(
      period.year,
      period.month,
      settings.monthStartDay || 1,
    );
    const last = [...daily.keys()].sort().at(-1);
    const points = [];
    let running = 0;
    for (let day = 0; day < 31 && last; day++) {
      const date = new Date(start + day * 86400000);
      const key = date.toISOString().slice(0, 10);
      if (key > last) break;
      running += daily.get(key) ?? 0;
      points.push({
        label: date.toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        }),
        value: running,
      });
    }
    return { points, slices, count: expenses.length };
  }, [bundle, zone, currency, period, settings.monthStartDay]);
  const x = (i: number) => 3 + (394 * i) / Math.max(1, points.length - 1);
  const y = (value: number) => 83 - (76 * value) / (total || 1);
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.value)}`)
    .join(" ");
  const point = cursor === null ? undefined : points[cursor];
  return (
    <div className="spending-overview">
      <section className="spending-total">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
          <span className="flex items-center gap-2">
            <Wallet size={17} aria-hidden />
            Total spent
          </span>
          <span className="text-xs">
            {periodLabel(period)} · {currency}
          </span>
        </div>
        <p className="mt-2 text-3xl font-semibold tracking-[-.045em] tabular-nums sm:text-4xl">
          {money(total)}
        </p>
        {points.length > 1 ? (
          <div className="mt-2">
            <div
              className="relative h-20"
              onPointerLeave={() => setCursor(null)}
            >
              <svg
                viewBox="0 0 400 90"
                preserveAspectRatio="none"
                className="size-full"
                aria-hidden
              >
                <defs>
                  <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                    <stop stopColor="currentColor" stopOpacity=".32" />
                    <stop
                      offset="1"
                      stopColor="currentColor"
                      stopOpacity=".02"
                    />
                  </linearGradient>
                </defs>
                {[8, 45, 83].map((row) => (
                  <path
                    key={row}
                    d={`M0 ${row}H400`}
                    stroke="currentColor"
                    strokeOpacity=".2"
                    strokeDasharray="3 4"
                  />
                ))}
                <path d={line + " V88 H3Z"} fill={`url(#${id})`} />
                <path
                  d={line}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={x(point && cursor !== null ? cursor : points.length - 1)}
                  cy={y(point?.value ?? total)}
                  r="3"
                  fill="currentColor"
                />
              </svg>
              <input
                type="range"
                aria-label="Cumulative spending by date"
                min={0}
                max={points.length - 1}
                value={point && cursor !== null ? cursor : points.length - 1}
                aria-valuetext={
                  point
                    ? point.label + " " + money(point.value)
                    : points[points.length - 1].label + " " + money(total)
                }
                onChange={(e) => setCursor(Number(e.target.value))}
                onBlur={() => setCursor(null)}
                onPointerMove={(e) =>
                  setCursor(
                    Math.min(
                      points.length - 1,
                      Math.max(
                        0,
                        Math.round(
                          ((e.clientX -
                            e.currentTarget.getBoundingClientRect().left) /
                            e.currentTarget.clientWidth) *
                            (points.length - 1),
                        ),
                      ),
                    ),
                  )
                }
                className="absolute inset-0 size-full cursor-crosshair opacity-0"
              />
            </div>
            <div className="mt-1 flex justify-between text-xs">
              <span>{points[0].label}</span>
              <span>
                {point
                  ? point.label + " · " + money(point.value)
                  : "Cumulative spend"}
              </span>
              <span>{points.length > 1 && points.at(-1)?.label}</span>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm">
            {points.length
              ? "Recorded on " + points[0].label
              : "No spending recorded in " + currency + " this period."}
          </p>
        )}
        {bundle.periodEntries.some(
          ({ payload }) => (payload.currency || "USD") !== currency,
        ) && (
          <p className="mt-2 text-xs">
            Totals in {currency}. All currencies in activity.
          </p>
        )}
      </section>
      <section className="surface min-w-0 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ChartPie size={17} className="text-accent" aria-hidden />
          Spending by category
        </h2>
        <div className="mt-4 flex items-center gap-4 sm:gap-6">
          <div className="relative grid w-[31%] max-w-36 shrink-0 place-items-center">
            <svg
              viewBox="0 0 100 100"
              className="w-full -rotate-90"
              aria-hidden
            >
              <circle
                cx="50"
                cy="50"
                r="43"
                fill="none"
                stroke="var(--zinc-900)"
                strokeWidth="12"
              />
              {total > 0 &&
                slices.map((c, i) => {
                  const share = (100 * c.value) / total;
                  const offset =
                    (slices.slice(0, i).reduce((sum, s) => sum + s.value, 0) *
                      100) /
                    total;
                  return (
                    <circle
                      key={i}
                      cx="50"
                      cy="50"
                      r="43"
                      pathLength="100"
                      fill="none"
                      stroke={chartColors[i]}
                      strokeWidth="12"
                      strokeDasharray={`${share} 100`}
                      strokeDashoffset={-offset}
                    />
                  );
                })}
            </svg>
            <div className="absolute text-center text-xs text-zinc-400">
              <strong className="block text-xl font-semibold text-zinc-50 sm:text-2xl">
                {count}
              </strong>
              {count === 1 ? "expense" : "expenses"}
            </div>
          </div>
          <ul className="min-w-0 flex-1 space-y-2.5 text-xs xl:text-sm">
            {slices.map((c, i) => (
              <li key={i} className="flex items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: chartColors[i] }}
                />
                <span
                  className="min-w-0 flex-1 truncate text-zinc-300"
                  title={c.name}
                >
                  {c.name}
                </span>
                <span className="max-w-[58%] text-right font-medium tabular-nums">
                  {money(c.value)}
                </span>
              </li>
            ))}
            {!slices.length && (
              <li className="text-zinc-400">
                Categories appear as you record expenses.
              </li>
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}
