import { WalletCards } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ExpenseSpacePayload } from "../types";
import { formatExpenseMoney } from "../format";

export function Contours() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 440 180"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      className="pointer-events-none absolute inset-y-0 right-0 h-full w-[68%] opacity-25 [mask-image:linear-gradient(to_right,transparent,black)]"
    >
      {Array.from({ length: 30 }, (_, i) => (
        <path
          key={i}
          d={`M0 ${138 + i * 3} C 166 ${130 - i * 5}, 218 ${300 - i * 7}, 320 ${100 - i * 3} S 445 ${100 + i * 4}, 500 0`}
        />
      ))}
    </svg>
  );
}

export default function SpaceSummary({
  space,
  total,
  month,
  count,
}: {
  space: Pick<ExpenseSpacePayload, "currency" | "number_format" | "budget">;
  total: number;
  month: number;
  count: number;
}) {
  const money = (amount: number) =>
    formatExpenseMoney(amount, space.currency, space.number_format);
  const { budget } = space;
  const monthly = budget?.cadence === "monthly";
  const used = monthly ? month : total;
  const percent = budget ? (used / budget.amount) * 100 : 0;
  const over = percent > 100;
  return (
    <section
      aria-label="Spending overview"
      className="relative isolate flex h-full min-w-0 flex-col justify-center overflow-hidden rounded-3xl border border-accent/25 bg-linear-to-br from-accent/15 via-zinc-900 to-zinc-900 p-5 text-accent sm:p-6 [overflow-wrap:anywhere]"
    >
      <Contours />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
          <span className="flex items-center gap-2">
            <WalletCards size={18} />
            Total spent
          </span>
          <span className="rounded-full border border-accent/20 bg-zinc-950/60 px-3 py-1 text-xs text-zinc-200">
            {count.toLocaleString()} {count === 1 ? "expense" : "expenses"}
          </span>
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-zinc-50 tabular-nums sm:text-4xl">
          {money(total)}
        </p>
        {budget ? (
          <>
            <div className="mt-5 flex flex-wrap justify-between gap-1 text-xs font-medium text-zinc-200">
              <span>{monthly ? "Monthly budget" : "Budget"}</span>
              <span className={cn(over && "text-danger")}>
                {Math.round(percent)}% used
              </span>
            </div>
            <div
              aria-hidden="true"
              className="my-2 h-2 overflow-hidden rounded-full bg-zinc-950/80"
            >
              <div
                className={cn(
                  "h-full rounded-full",
                  over
                    ? "bg-danger"
                    : percent >= 90
                      ? "bg-warning"
                      : "bg-accent",
                )}
                style={{ width: Math.min(percent, 100) + "%" }}
              />
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm font-semibold text-zinc-100 tabular-nums">
              <span>
                {monthly && <>{money(month)} / </>}
                {money(budget.amount)}
              </span>
              <span className={over ? "text-danger" : "text-success"}>
                <span className="font-normal">
                  {over ? "Over budget" : "Remaining"}
                </span>{" "}
                {money(Math.abs(budget.amount - used))}
              </span>
            </div>
          </>
        ) : (
          <p className="mt-4 text-sm text-zinc-300">
            <strong className="text-zinc-100">{money(month)}</strong> this month
          </p>
        )}
      </div>
    </section>
  );
}
