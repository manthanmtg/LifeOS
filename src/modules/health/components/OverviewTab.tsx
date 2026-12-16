"use client";

import { useMemo } from "react";

import type { HealthProfile, Condition, DetailTab } from "./types";
import { getProfileOverviewSnapshot } from "./selectors";
import OverviewSummaryGrid from "./OverviewSummaryGrid";
import OverviewInsightsPanel from "./OverviewInsightsPanel";
import ConditionsPanel from "./ConditionsPanel";

interface OverviewTabProps {
  profile: HealthProfile;
  onRecord: (tab: DetailTab, id: string) => void;
  onTab: (tab: DetailTab) => void;
  onAddCondition: () => void;
  onEditCondition: (c: Condition) => void;
  onDeleteCondition: (id: string) => void;
}

export default function OverviewTab({
  profile,
  onTab,
  onRecord,
  onAddCondition,
  onEditCondition,
  onDeleteCondition,
}: OverviewTabProps) {
  const p = profile.payload;
  const snapshot = useMemo(
    () => getProfileOverviewSnapshot(profile),
    [profile],
  );

  return (
    <div className="space-y-5">
      {p.allergies.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm text-zinc-100">
          <h2 className="font-semibold">Allergies</h2>
          {p.allergies.map((a, i) => (
            <span
              key={i}
              className="wrap-anywhere rounded-full bg-danger/10 px-3 py-1"
            >
              {a}
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <OverviewInsightsPanel
          payload={p}
          snapshot={snapshot}
          onTab={onTab}
          onRecord={onRecord}
        />
        <aside className="min-w-0 space-y-5 empty:hidden lg:w-1/3">
          <OverviewSummaryGrid payload={p} snapshot={snapshot} />
          {p.conditions.length > 0 && (
            <ConditionsPanel
              conditions={p.conditions}
              onAddCondition={onAddCondition}
              onEditCondition={onEditCondition}
              onDeleteCondition={onDeleteCondition}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
