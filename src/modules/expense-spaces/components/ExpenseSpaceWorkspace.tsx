"use client";

import {
  ArrowLeft,
  Archive,
  BarChart3,
  Files,
  ListChecks,
  Settings2,
  Share2,
  Layers,
} from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type {
  ExpenseSpaceDetail,
  ExpenseSpaceDocument,
  ExpenseSpaceSummary,
  ExpenseSpaceTab,
  ExpenseSpaceUpdateInput,
} from "../types";
import ExpenseEntryList from "./ExpenseEntryList";
import ExpenseSpaceAnalytics from "./ExpenseSpaceAnalytics";
import ExpenseSpaceSettings from "./ExpenseSpaceSettings";
import ExpenseSpaceDocuments from "./ExpenseSpaceDocuments";
import { ShareDialog } from "./ExpenseSpaceShareManager";
import ExpenseSpaceTabLoadingSkeleton from "./ExpenseSpaceTabLoadingSkeleton";
import MobileSpaceTabs from "./MobileSpaceTabs";
import SpaceSummary from "./SpaceSummary";

interface Props {
  phone: boolean;
  spaceId: string;
  space: ExpenseSpaceDetail | null;
  summary?: ExpenseSpaceSummary;
  summaryLoading: boolean;
  spaces: ExpenseSpaceSummary[];
  tab: ExpenseSpaceTab;
  onBack: () => void;
  onTabChange: (tab: ExpenseSpaceTab) => void;
  onSpaceUpdated: (space: ExpenseSpaceDocument) => void;
  onUpdate: (input: ExpenseSpaceUpdateInput) => Promise<ExpenseSpaceDocument>;
  onDelete: (confirmation: string) => Promise<void>;
  onReload: () => Promise<void>;
}

const TABS = [
  { id: "expenses" as const, label: "Expenses", icon: ListChecks },
  { id: "docs" as const, label: "Docs", icon: Files },
  { id: "analytics" as const, label: "Analytics", icon: BarChart3 },
  { id: "settings" as const, label: "Settings", icon: Settings2 },
];

export default function ExpenseSpaceWorkspace({
  phone,
  spaceId,
  space,
  summary,
  summaryLoading,
  spaces,
  tab,
  onBack,
  onTabChange,
  onSpaceUpdated,
  onUpdate,
  onDelete,
  onReload,
}: Props) {
  const [pendingTransition, setPendingTransition] = useState<{
    from: ExpenseSpaceTab;
    to: ExpenseSpaceTab;
  } | null>(null);
  // A completed navigation must not become pending again on browser Back.
  if (pendingTransition && pendingTransition.from !== tab)
    setPendingTransition(null);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    root.current?.closest("main")?.scrollTo?.(0, 0);
  }, [tab]);
  const pendingTab =
    pendingTransition?.from === tab ? pendingTransition.to : null;
  const tabPendingForSkeleton =
    pendingTab === "analytics" ||
    pendingTab === "settings" ||
    pendingTab === "docs"
      ? pendingTab
      : null;
  const isTabPending = tabPendingForSkeleton !== null;
  const activeTab: ExpenseSpaceTab = pendingTab ?? tab;

  function selectTab(next: ExpenseSpaceTab) {
    if (next === activeTab) return;
    setPendingTransition({ from: tab, to: next });
    onTabChange(next);
  }
  const showSummary = !phone || tab === "overview";
  const info = space ?? summary;
  const [sharing, setSharing] = useState(false);

  return (
    <div
      ref={root}
      className="@container/workspace max-md:pb-[calc(4.5rem+env(safe-area-inset-bottom))]"
    >
      <div className="mb-4 flex items-center justify-between gap-2 md:mb-5">
        <Button
          type="button"
          variant="ghost"
          onClick={onBack}
          className="h-11 px-1 text-sm normal-case tracking-normal"
          aria-label="Back to expense spaces"
        >
          <ArrowLeft size={17} className="mr-2" /> All spaces
        </Button>
        {!space ? (
          <div
            role="status"
            aria-label="Loading expense space"
            aria-busy="true"
            className="motion-safe:animate-pulse"
          >
            <SkeletonBlock className="h-11 w-24 rounded-lg @sm/workspace:w-36" />
            <span className="sr-only">Opening space…</span>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => setSharing(true)}
            aria-haspopup="dialog"
            className="h-11 px-3 text-sm normal-case tracking-normal text-accent"
          >
            <Share2 size={16} className="mr-2" />
            <span>
              Share<span className="max-[360px]:sr-only"> this space</span>
            </span>
          </Button>
        )}
      </div>
      {sharing && (
        <ShareDialog
          spaces={spaces}
          spaceId={spaceId}
          onClose={() => setSharing(false)}
        />
      )}
      {phone && space && (
        <MobileSpaceTabs admin active={activeTab} onChange={selectTab} />
      )}
      <div
        id="space-tab-panel"
        role={phone && space ? "tabpanel" : undefined}
        aria-labelledby={phone && space ? `space-tab-${activeTab}` : undefined}
        className="space-y-4 md:space-y-5"
      >
        {!info ? (
          <SkeletonBlock className="h-36 w-full rounded-3xl" />
        ) : showSummary ? (
          <header className="grid items-center gap-4 @2xl/workspace:grid-cols-[0.9fr_1.1fr] @4xl/workspace:gap-8">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <h1 className="text-3xl font-bold tracking-tight text-zinc-50 @4xl/workspace:text-4xl">
                {info.payload.name}
              </h1>
              {info.payload.description && (
                <p className="mt-2 text-sm leading-6 text-zinc-400">
                  {info.payload.description}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-300">
                <Layers size={15} className="text-accent" />
                {space ? (
                  `${space.payload.categories.length} categories`
                ) : (
                  <SkeletonBlock className="h-4 w-20" />
                )}
                <span aria-hidden="true">·</span>
                {info.payload.currency}
                {info.payload.status === "archived" && (
                  <span className="rounded-full bg-warning/10 px-2 py-1 text-warning">
                    Archived
                  </span>
                )}
              </div>
            </div>
            {summary ? (
              <SpaceSummary
                space={info.payload}
                total={summary.summary.total_spend}
                month={summary.summary.this_month_spend}
                count={space?.entry_count ?? summary.summary.entry_count}
              />
            ) : summaryLoading ? (
              <SkeletonBlock className="h-32 w-full rounded-3xl" />
            ) : null}
          </header>
        ) : (
          <h1 className="truncate text-xl font-bold tracking-tight text-zinc-100">
            {info.payload.name}
          </h1>
        )}
        {info?.payload.status === "archived" && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-muted/15 p-4 text-sm leading-6 text-warning"
          >
            <Archive aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            This archived space is read-only. Restore it in Settings before
            adding, editing, or deleting expenses.
          </div>
        )}

        {!phone && space && (
          <div className="min-w-0">
            <div
              role="tablist"
              aria-label="Expense space sections"
              className="grid grid-cols-4 border-b border-zinc-800 @xl/workspace:flex @xl/workspace:gap-4"
            >
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === item.id}
                  onClick={() => selectTab(item.id)}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center gap-1.5 border-b-2 pb-2 text-xs font-semibold transition focus-visible:outline-accent @xl/workspace:flex-row @xl/workspace:gap-2 @xl/workspace:px-3 @xl/workspace:pb-0 @xl/workspace:text-sm",
                    activeTab === item.id
                      ? "border-accent text-accent"
                      : "border-transparent text-zinc-400 hover:text-zinc-100",
                  )}
                >
                  <item.icon aria-hidden="true" className="h-4 w-4" />{" "}
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div role={phone ? undefined : "tabpanel"}>
          {isTabPending ? (
            <div aria-busy="true">
              {tabPendingForSkeleton && (
                <ExpenseSpaceTabLoadingSkeleton tab={tabPendingForSkeleton} />
              )}
            </div>
          ) : tab === "expenses" || tab === "overview" ? (
            <ExpenseEntryList
              spaceId={spaceId}
              onViewLedger={
                tab === "overview" ? () => selectTab("expenses") : undefined
              }
              space={space}
              onSpaceUpdated={onSpaceUpdated}
              onLedgerChanged={onReload}
            />
          ) : !space ? (
            <ExpenseSpaceTabLoadingSkeleton tab={tab} />
          ) : tab === "analytics" ? (
            <ExpenseSpaceAnalytics
              scope="space"
              space={space}
              spaces={spaces}
            />
          ) : tab === "docs" ? (
            <ExpenseSpaceDocuments space={space} />
          ) : (
            <ExpenseSpaceSettings
              space={space}
              entryCount={space.entry_count}
              usedCategoryIds={space.used_category_ids ?? []}
              usedSubcategoryIds={space.used_subcategory_ids ?? []}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onReload={onReload}
            />
          )}
        </div>
      </div>
    </div>
  );
}
