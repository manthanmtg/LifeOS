"use client";

import { cn } from "@/lib/utils";

const DASHBOARD_SKELETON_KEYS = [...Array(4).keys()];
const ADMIN_STATS_KEYS = [...Array(4).keys()];
const BLOG_TOPIC_KEYS = [...Array(4).keys()];
const BLOG_GRID_KEYS = [...Array(3).keys()];
const BLOG_POST_DETAIL_WIDTHS = [95, 100, 88, 100, 92, 85, 100, 78];
const BLOG_POST_META_WIDTHS = [100, 90, 82, 100, 75, 95];
const PUBLIC_MODULE_KEYS = [...Array(6).keys()];

/** Shimmer overlay for skeleton elements */
function Shimmer() {
  return (
    <div className="absolute inset-0 -translate-x-full motion-safe:animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-zinc-700/10 to-transparent" />
  );
}

/** Generic pulsing block */
export function SkeletonBlock({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg bg-zinc-800/50",
        className,
      )}
      style={style}
    >
      <Shimmer />
    </div>
  );
}

/** Skeleton for dashboard widget cards */
export function WidgetSkeleton() {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between h-full min-h-44 motion-safe:animate-pulse overflow-hidden">
      <div className="flex items-center justify-between mb-4">
        <SkeletonBlock className="h-3 w-16" />
        <SkeletonBlock className="h-4 w-4 rounded" />
      </div>
      <div>
        <SkeletonBlock className="h-8 w-20 mb-2" />
        <SkeletonBlock className="h-3 w-28" />
      </div>
      <div className="mt-4 pt-3 border-t border-zinc-800">
        <SkeletonBlock className="h-3 w-32" />
      </div>
    </div>
  );
}

/** Skeleton for the admin dashboard grid */
export function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 auto-rows-[18rem] gap-4">
      {DASHBOARD_SKELETON_KEYS.map((i) => (
        <WidgetSkeleton key={i} />
      ))}
    </div>
  );
}

/** Skeleton for a generic content list */
export function ContentListSkeleton({ length = 5 }: { length?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length }).map((_, i) => (
        <div
          key={i}
          className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 motion-safe:animate-pulse"
        >
          <div className="flex items-center justify-between">
            <div className="space-y-2 flex-1">
              <SkeletonBlock className="h-5 w-2/5" />
              <SkeletonBlock className="h-3 w-3/5" />
            </div>
            <SkeletonBlock className="h-8 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Skeleton for an admin module page (content list) */
export function AdminModuleSkeleton({
  withHeader = true,
}: {
  withHeader?: boolean;
}) {
  return (
    <div className="animate-fade-in-up space-y-6">
      {/* Header */}
      {withHeader && (
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full space-y-2 sm:w-auto">
            <SkeletonBlock className="h-8 w-48 max-w-full" />
            <SkeletonBlock className="h-4 w-72 max-w-full" />
          </div>
          <SkeletonBlock className="h-10 w-32 rounded-xl" />
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {ADMIN_STATS_KEYS.map((i) => (
          <div
            key={i}
            className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 motion-safe:animate-pulse"
          >
            <SkeletonBlock className="h-3 w-16 mb-2" />
            <SkeletonBlock className="h-6 w-12" />
          </div>
        ))}
      </div>

      {/* Content list */}
      <ContentListSkeleton />
    </div>
  );
}

/** Skeleton for blog post list page */
export function BlogListSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-5 pt-9 pb-20 sm:px-8 md:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-6 pb-7">
        <SkeletonBlock className="h-16 w-60 md:h-24" />
        <SkeletonBlock className="h-11 w-full rounded-full sm:w-72" />
      </div>
      <div className="flex gap-6 border-y border-zinc-800 py-4">
        {BLOG_TOPIC_KEYS.map((i) => (
          <SkeletonBlock key={i} className="h-4 w-16 rounded-full" />
        ))}
      </div>
      <div className="my-9 grid items-center gap-6 md:mb-14 md:grid-cols-[1.25fr_1fr] md:gap-10">
        <SkeletonBlock className="aspect-[5/3] w-full rounded-2xl md:aspect-[3/2]" />
        <div className="space-y-5">
          <SkeletonBlock className="h-4 w-24" />
          <SkeletonBlock className="h-20 w-full" />
          <SkeletonBlock className="h-12 w-5/6" />
          <SkeletonBlock className="h-4 w-28" />
        </div>
      </div>
      <SkeletonBlock className="mb-7 h-8 w-44" />
      <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
        {BLOG_GRID_KEYS.map((i) => (
          <SkeletonBlock key={i} className="aspect-video w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export function BlogPostSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-5 pt-6 sm:px-8">
      <div className="flex justify-between border-b border-zinc-800 py-4">
        <SkeletonBlock className="h-4 w-24" />
        <SkeletonBlock className="h-4 w-24" />
      </div>
      <div className="mx-auto my-14 flex max-w-3xl flex-col items-center gap-6">
        <SkeletonBlock className="h-4 w-36" />
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-2/3" />
        <SkeletonBlock className="h-12 w-5/6" />
        <SkeletonBlock className="h-4 w-64" />
      </div>
      <div className="mx-auto max-w-[40rem] space-y-4">
        {BLOG_POST_DETAIL_WIDTHS.map((w, i) => (
          <SkeletonBlock key={i} className="h-4" style={{ width: `${w}%` }} />
        ))}
        <SkeletonBlock className="h-48 w-full rounded-xl" />
        {BLOG_POST_META_WIDTHS.map((w, i) => (
          <SkeletonBlock
            key={`b-${i}`}
            className="h-4"
            style={{ width: `${w}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Skeleton for public module pages */
export function PublicModuleSkeleton() {
  return (
    <div className="flex-1 py-16 px-6">
      <div className="max-w-5xl mx-auto">
        <div className="mb-10 motion-safe:animate-pulse">
          <SkeletonBlock className="h-8 w-48 mb-2" />
          <SkeletonBlock className="h-4 w-72 max-w-full" />
        </div>
        <div className="space-y-3">
          {PUBLIC_MODULE_KEYS.map((i) => (
            <div
              key={i}
              className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 motion-safe:animate-pulse"
            >
              <SkeletonBlock className="h-4 w-1/3 mb-2" />
              <SkeletonBlock className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Skeleton for the public portfolio / showcase page */
export function PortfolioSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-6xl px-5 pb-16 sm:px-8"
    >
      <div className="grid items-center gap-[clamp(2rem,5vw,4.5rem)] py-[clamp(2.75rem,6vw,5.5rem)] motion-safe:animate-pulse min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <SkeletonBlock className="h-7 w-36 rounded-full" />
          <SkeletonBlock className="h-16 w-5/6 rounded-lg lg:h-24" />
          <SkeletonBlock className="h-6 w-2/3 rounded-md" />
          <div className="flex gap-3">
            <SkeletonBlock className="h-12 w-36 rounded-full" />
            <SkeletonBlock className="h-12 w-28 rounded-full" />
          </div>
        </div>
        <SkeletonBlock className="aspect-[1.23] w-full max-w-[40rem] rounded-xl" />
      </div>
      <div className="flex gap-8 border-y border-zinc-800 py-5 motion-safe:animate-pulse">
        <SkeletonBlock className="h-3 w-14" />
        <SkeletonBlock className="h-3 w-12" />
        <SkeletonBlock className="h-3 w-16" />
      </div>
    </div>
  );
}

/** Skeleton for finance/ledger-style lists (expenses, transactions) */
export function FinanceListSkeleton({ length = 5 }: { length?: number }) {
  return (
    <div className="divide-y divide-zinc-800/30">
      {Array.from({ length }).map((_, i) => (
        <div
          key={i}
          className="p-4 flex items-center justify-between motion-safe:animate-pulse"
        >
          <div className="flex items-center gap-4 flex-1">
            <div className="w-11 h-11 rounded-2xl bg-zinc-800/50 flex-shrink-0" />
            <div className="space-y-2 flex-1">
              <SkeletonBlock className="h-4 w-1/3" />
              <div className="flex gap-2">
                <SkeletonBlock className="h-2 w-12" />
                <SkeletonBlock className="h-2 w-16" />
              </div>
            </div>
          </div>
          <div className="text-right space-y-2">
            <SkeletonBlock className="h-5 w-20 ml-auto" />
            <SkeletonBlock className="h-2 w-12 ml-auto" />
          </div>
        </div>
      ))}
    </div>
  );
}
