import { useId } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  IndianRupee,
  Sparkle,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatAmount, repaymentPercent } from "./model";

function CoinStack() {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute right-1 top-1/2 -z-10 w-[36%] max-w-56 -translate-y-1/2 @[28rem]:right-5"
      viewBox="0 0 240 200"
    >
      <defs>
        <linearGradient id={id} x2="1" y2="1">
          <stop stopColor="var(--ink-text)" />
          <stop offset=".55" stopColor="var(--ink-chart)" />
          <stop offset="1" stopColor="var(--series-secondary)" />
        </linearGradient>
        <linearGradient id={id + "-edge"}>
          <stop stopColor="var(--series-secondary)" />
          <stop offset=".28" stopColor="var(--ink-chart)" />
          <stop offset=".85" stopColor="var(--series-secondary)" />
          <stop offset="1" stopColor="var(--ink-chart)" />
        </linearGradient>
      </defs>
      <ellipse
        cx="130"
        cy="165"
        rx="94"
        ry="14"
        fill="var(--ink-panel)"
        opacity=".5"
      />
      <g
        transform="translate(145 66)"
        stroke="var(--ink-panel)"
        strokeWidth="1.5"
      >
        {Array.from({ length: 6 }, (_, i) => (
          <path
            key={i}
            transform={`translate(0 ${(5 - i) * 15})`}
            d="M-60 0v15a60 21 0 0 0 120 0V0"
            fill={`url(#${id}-edge)`}
          />
        ))}
        <ellipse rx="60" ry="21" fill={`url(#${id})`} />
        <ellipse
          rx="47"
          ry="15"
          fill="none"
          stroke="var(--series-secondary)"
          strokeWidth="2"
        />
      </g>
      <g transform="translate(85 116) rotate(-22) scale(.88 1)">
        <circle
          cx="8"
          cy="3"
          r="60"
          fill={`url(#${id}-edge)`}
          stroke="var(--ink-panel)"
          strokeWidth="2"
        />
        <circle
          r="59"
          fill={`url(#${id})`}
          stroke="var(--ink-text)"
          strokeWidth="2"
        />
        <circle
          r="50"
          fill="none"
          stroke="var(--series-secondary)"
          strokeWidth="2"
        />
        <IndianRupee
          x="-31"
          y="-31"
          size="62"
          color="var(--ink-panel)"
          strokeWidth="2.4"
        />
      </g>
      <g className="text-[var(--ink-text)]">
        <Sparkle x="44" y="16" size="25" fill="currentColor" strokeWidth="1" />
        <Sparkle x="74" y="32" size="12" fill="currentColor" strokeWidth="1" />
        <Sparkle
          x="212"
          y="102"
          size="16"
          fill="currentColor"
          strokeWidth="1"
        />
      </g>
    </svg>
  );
}

export default function LendingSummary({
  lent,
  balance,
  open,
  borrowers,
}: {
  lent: number;
  balance: number;
  open: number;
  borrowers: number;
}) {
  const amount = formatAmount(balance);
  const repaid = lent - balance;
  const percent = repaymentPercent(repaid, lent);
  // Only show 0% or 100% when the amounts agree exactly.
  const progressLabel =
    percent > 0 && percent < 1
      ? "<1%"
      : percent > 99 && percent < 100
        ? ">99%"
        : `${Math.round(percent)}%`;

  return (
    <section
      aria-label="Lending summary"
      className="grid gap-4 @min-[48rem]:grid-cols-[1.35fr_1fr]"
    >
      <div className="@container relative isolate flex items-center overflow-hidden rounded-2xl bg-[var(--ink-panel)] bg-[radial-gradient(ellipse_at_top_right,color-mix(in_srgb,var(--series-secondary)_48%,transparent),transparent_75%)] text-[var(--ink-text)] shadow-sm">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-20 bg-[repeating-radial-gradient(ellipse_at_90%_145%,transparent_0_9px,color-mix(in_srgb,var(--ink-chart)_24%,transparent)_10px,transparent_11px)] [mask-image:linear-gradient(to_right,transparent_24%,black)]"
        />
        <div className="w-full p-5 @[28rem]:p-8">
          <p className="text-sm font-medium opacity-85">Total outstanding</p>
          <p
            aria-live="polite"
            className={cn(
              "mt-1 w-fit max-w-full font-bold tracking-tight",
              amount.length > 12
                ? "text-base @[22rem]:text-xl @[28rem]:text-2xl @[38rem]:text-4xl"
                : "text-[clamp(1.4rem,7.5cqw,3rem)]",
            )}
          >
            {amount}
          </p>
          <p className="mt-6 flex flex-wrap items-center gap-2 text-xs font-medium @[25rem]:text-sm">
            <UsersRound
              aria-hidden="true"
              className="size-4 text-[var(--ink-chart)]"
            />
            {borrowers} {borrowers === 1 ? "borrower" : "borrowers"}
            <span
              aria-hidden="true"
              className="size-1 rounded-full bg-current opacity-50"
            />
            {open} open {open === 1 ? "loan" : "loans"}
          </p>
        </div>
        <CoinStack />
      </div>
      <div className="surface flex flex-col justify-center gap-4 p-5 sm:p-6">
        <dl className="space-y-3.5">
          {[
            {
              name: "Total lent",
              value: lent,
              Icon: ArrowUpRight,
              tone: "bg-[var(--series-primary)]/12 text-[color-mix(in_srgb,var(--series-primary)_74%,var(--zinc-100))]",
            },
            {
              name: "Total repaid",
              value: repaid,
              Icon: ArrowDownLeft,
              tone: "bg-[var(--series-secondary)]/12 text-[color-mix(in_srgb,var(--series-secondary)_64%,var(--zinc-100))]",
            },
          ].map(({ name, value, Icon, tone }) => (
            <div
              key={name}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <dt className="flex items-center gap-3 text-sm font-medium text-zinc-400">
                <span
                  className={cn(
                    "grid size-9 place-items-center rounded-xl",
                    tone,
                  )}
                >
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                {name}
              </dt>
              <dd className="text-lg font-bold tracking-tight">
                {formatAmount(value)}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex items-center gap-3 border-t border-[var(--hairline)] pt-4">
          <div
            className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800/70"
            role="progressbar"
            aria-label="Total repaid"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${progressLabel} repaid`}
          >
            <div
              className="h-full rounded-full bg-[var(--series-secondary)] motion-safe:transition-[width]"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="text-[13px] font-semibold text-zinc-300">
            {progressLabel} repaid
          </span>
        </div>
      </div>
    </section>
  );
}
