"use client";

import { BellRing } from "lucide-react";
import { dayLabel, localDay, timeLabel, type Item } from "./schedule";

export default function NextUp({
  item,
  today,
  open,
}: {
  item?: Item;
  today: string;
  open: () => void;
}) {
  const due = item && new Date(item.payload.due_at);
  return (
    <button
      onClick={open}
      className="relative isolate w-full overflow-hidden rounded-3xl border border-accent/20 bg-linear-to-br from-accent/15 via-accent/5 to-zinc-900 px-5 pt-5 pb-16 text-left transition-colors hover:border-accent/50"
    >
      <span className="flex items-center gap-2 text-accent font-semibold uppercase tracking-[0.16em] text-xs">
        <BellRing size={15} />
        Next up
      </span>
      <span className="block truncate text-xl font-semibold tracking-tight mt-4">
        {item?.payload.title ?? "Nothing scheduled"}
      </span>
      <span className="block text-sm mt-1 text-zinc-300">
        {due
          ? dayLabel(localDay(due), today) + " · " + timeLabel(due)
          : "Plan a reminder"}
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 340 84"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-20 w-full -z-10 text-accent"
      >
        <circle cx="269" cy="46" r="39" className="fill-warning/10" />
        <circle cx="269" cy="46" r="30" className="fill-warning/20" />
        <circle cx="269" cy="46" r="21" className="fill-warning/90" />
        <path
          fill="currentColor"
          opacity=".24"
          d="M0 63Q47 26 106 40T201 47Q242 32 289 52T340 51V84H0Z"
        />
        <path
          fill="currentColor"
          opacity=".4"
          d="M0 38C58 28 108 84 195 63S270 71 340 31V84H0Z"
        />
        <path
          fill="currentColor"
          opacity=".45"
          d="M0 74C73 82 115 41 174 61S304 69 340 56V84H0Z"
        />
        <path
          className="stroke-zinc-400"
          fill="none"
          strokeWidth="1.5"
          strokeLinecap="round"
          d="M190 20q5 0 7 4q2-5 7-6m7-7q3 0 5 3q1-4 5-4"
        />
      </svg>
    </button>
  );
}
