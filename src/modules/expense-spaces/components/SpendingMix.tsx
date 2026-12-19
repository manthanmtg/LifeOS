"use client";
import { ArrowUpRight } from "lucide-react";
import type { SharedExpenseBreakdownCategory } from "../types";

const colors = [
  "var(--accent)",
  "var(--success)",
  "var(--warning)",
  "var(--zinc-500)",
];

export default function SpendingMix({
  breakdown,
  total,
  open,
  opensDialog = true,
}: {
  breakdown: SharedExpenseBreakdownCategory[];
  total: number;
  open: () => void;
  opensDialog?: boolean;
}) {
  const groups = breakdown
    .slice(0, 3)
    .map((row) => ({ label: row.category, amount: row.amount }));
  if (breakdown.length > 3)
    groups.push({
      label: "Other categories",
      amount: breakdown.slice(3).reduce((sum, row) => sum + row.amount, 0),
    });
  const segments = groups.map((group, index) => {
    const start =
      (groups.slice(0, index).reduce((sum, row) => sum + row.amount, 0) /
        total) *
      100;
    const share = (group.amount / total) * 100;
    return { ...group, share, start, color: colors[index] };
  });
  return (
    <button
      type="button"
      aria-haspopup={opensDialog ? "dialog" : undefined}
      aria-label="Spending breakdown"
      onClick={open}
      className="group @container flex min-w-0 flex-col justify-center gap-3 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4 text-left transition hover:border-accent/60 focus-visible:outline-accent sm:p-5"
    >
      <span className="flex w-full items-center justify-between gap-2 font-semibold text-zinc-100">
        Spending breakdown
        <ArrowUpRight
          size={18}
          className="text-accent transition-transform motion-safe:group-hover:translate-x-0.5"
        />
      </span>
      {total > 0 && segments.length ? (
        <span className="flex w-full items-center gap-4 @sm:gap-7">
          <span
            aria-hidden="true"
            className="relative grid size-[30cqw] max-h-32 max-w-32 shrink-0 place-items-center"
          >
            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 size-full -rotate-90"
              fill="none"
            >
              {segments.map(({ color, start, share }, i) => (
                <circle
                  key={i}
                  cx="50"
                  cy="50"
                  r="42"
                  stroke={color}
                  strokeWidth="12"
                  pathLength="100"
                  strokeDasharray={`${share - (segments.length > 1 ? Math.min(1, share / 4) : 0)} 100`}
                  strokeDashoffset={-start}
                />
              ))}
            </svg>
            <span className="text-center text-lg font-bold text-zinc-100 @sm:text-2xl">
              {breakdown.length}
              <span className="hidden text-xs font-medium text-zinc-400 @sm:block">
                {breakdown.length === 1 ? "category" : "categories"}
              </span>
            </span>
          </span>
          <span className="grid min-w-0 flex-1 gap-1.5 text-sm @sm:gap-2.5">
            {segments.map(({ label, share, color }, i) => (
              <span key={i} className="flex items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="truncate text-zinc-300">{label}</span>
                <span className="ml-auto font-semibold tabular-nums">
                  {share < 1 ? "<1" : Math.round(share)}%
                </span>
              </span>
            ))}
          </span>
        </span>
      ) : (
        <span className="text-sm text-zinc-400">
          Categories will appear after the first expense.
        </span>
      )}
    </button>
  );
}
