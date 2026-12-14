"use client";

import { motion } from "framer-motion";
import { CheckCircle2, Circle, Clock, Calendar, Flag } from "lucide-react";
import { cn } from "@/lib/utils";

export type TodoFilterType = "todo" | "done" | "today" | "overdue" | "high";

interface TodoFiltersProps {
  activeFilter: TodoFilterType;
  onFilterChange: (filter: TodoFilterType) => void;
  counts: Record<TodoFilterType, number>;
}

export default function TodoFilters({
  activeFilter,
  onFilterChange,
  counts,
}: TodoFiltersProps) {
  const filters: Array<{
    id: TodoFilterType;
    label: string;
    icon: React.ElementType;
    color: string;
    activeColor: string;
  }> = [
    {
      id: "todo",
      label: "Active",
      icon: Circle,
      color: "text-zinc-500",
      activeColor: "text-accent",
    },
    {
      id: "today",
      label: "Today",
      icon: Clock,
      color: "text-zinc-500",
      activeColor: "text-success",
    },
    {
      id: "overdue",
      label: "Overdue",
      icon: Calendar,
      color: "text-zinc-500",
      activeColor: "text-danger",
    },
    {
      id: "high",
      label: "Critical",
      icon: Flag,
      color: "text-zinc-500",
      activeColor: "text-warning",
    },
    {
      id: "done",
      label: "Done",
      icon: CheckCircle2,
      color: "text-zinc-500",
      activeColor: "text-zinc-300",
    },
  ];

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
      {filters.map((f) => (
        <button
          type="button"
          key={f.id}
          onClick={() => onFilterChange(f.id)}
          aria-label={`${f.label} filter, ${counts[f.id] || 0} items`}
          aria-pressed={activeFilter === f.id}
          className={cn(
            "flex items-center gap-2 px-3 py-2 rounded-xl border transition-all shrink-0 touch-manipulation relative group",
            activeFilter === f.id
              ? "bg-zinc-800 border-zinc-700 text-zinc-100 shadow-lg shadow-black/30"
              : "bg-zinc-950/40 border-zinc-800/60 text-zinc-500 hover:text-zinc-300 hover:border-zinc-700",
          )}
        >
          <f.icon
            className={cn(
              "w-3.5 h-3.5 transition-colors",
              activeFilter === f.id
                ? f.activeColor
                : "text-zinc-600 group-hover:text-zinc-400",
            )}
          />
          <span className="text-xs font-bold uppercase tracking-wider">
            {f.label}
          </span>

          {counts[f.id] > 0 && (
            <span
              className={cn(
                "px-1.5 py-0.5 rounded-md text-xs font-black min-w-[1.2rem] text-center transition-colors",
                activeFilter === f.id
                  ? "bg-zinc-700 text-zinc-200"
                  : "bg-zinc-800 text-zinc-500 group-hover:text-zinc-400",
              )}
            >
              {counts[f.id]}
            </span>
          )}

          {activeFilter === f.id && (
            <motion.div
              layoutId="active-filter-tab"
              className="absolute inset-x-3 -bottom-0.5 h-0.5 bg-accent rounded-full"
              transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
            />
          )}
        </button>
      ))}
    </div>
  );
}
