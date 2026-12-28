"use client";

import { Edit3, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CONDITION_STATUS_CONFIG } from "./constants";
import { formatDate } from "./helpers";
import type { Condition } from "./types";

const labelCls = "text-lg font-semibold tracking-tight text-zinc-50";

interface ConditionsPanelProps {
  conditions: Condition[];
  onAddCondition: () => void;
  onEditCondition: (condition: Condition) => void;
  onDeleteCondition: (id: string) => void;
}

export default function ConditionsPanel({
  conditions,
  onAddCondition,
  onEditCondition,
  onDeleteCondition,
}: ConditionsPanelProps) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className={labelCls}>Conditions</p>
        <button
          onClick={onAddCondition}
          className="flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-zinc-700 hover:text-zinc-200"
        >
          <Plus className="size-4" /> Add
        </button>
      </div>

      {conditions.length === 0 ? (
        <p className="text-xs italic text-zinc-600">No conditions tracked</p>
      ) : (
        <div className="space-y-2">
          {conditions.map((condition) => (
            <div
              key={condition.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 py-2 last:border-0"
            >
              <div>
                <p className="text-sm font-medium text-zinc-200 wrap-anywhere">
                  {condition.name}
                </p>
                {condition.diagnosed_date && (
                  <p className="text-xs text-zinc-500">
                    Since {formatDate(condition.diagnosed_date)}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    CONDITION_STATUS_CONFIG[condition.status].bg,
                    CONDITION_STATUS_CONFIG[condition.status].color,
                  )}
                >
                  {CONDITION_STATUS_CONFIG[condition.status].label}
                </span>
                <div className="flex items-center gap-1 ">
                  <button
                    aria-label={`Edit ${condition.name}`}
                    onClick={() => onEditCondition(condition)}
                    className="grid size-10 place-items-center rounded-lg hover:bg-zinc-800"
                  >
                    <Edit3 className="size-4 text-zinc-500" />
                  </button>
                  <button
                    aria-label={`Delete ${condition.name}`}
                    onClick={() => onDeleteCondition(condition.id)}
                    className="grid size-10 place-items-center rounded-lg transition-colors hover:bg-danger/10"
                  >
                    <Trash2 className="size-4 text-danger" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
