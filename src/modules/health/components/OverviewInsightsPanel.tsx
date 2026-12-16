"use client";

import { useState } from "react";
import {
  Activity,
  CalendarDays,
  ChevronRight,
  FileText,
  Pill,
  Ruler,
  Stethoscope,
  Syringe,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "./helpers";
import { LAB_STATUS_CONFIG, VISIT_TYPE_CONFIG } from "./constants";
import type { HealthPayload, DetailTab } from "./types";
import type { ProfileOverviewSnapshot } from "./selectors";

interface Entry {
  tab: DetailTab;
  id: string;
  date?: string;
  title: string;
  detail: string;
  icon: LucideIcon;
}

function recordHistory(p: HealthPayload) {
  const entries: Entry[] = [];
  for (const v of p.vaccinations)
    entries.push({
      id: v.id,
      tab: "vaccinations",
      date: v.date_administered,
      title: v.name,
      detail: ["Vaccination", v.dose_label, v.provider]
        .filter(Boolean)
        .join(" · "),
      icon: Syringe,
    });
  for (const m of p.medications)
    entries.push({
      id: m.id,
      tab: "medications",
      date: m.start_date,
      title: m.name,
      detail: ["Medication", m.dosage, m.status].filter(Boolean).join(" · "),
      icon: Pill,
    });
  for (const v of p.visits)
    entries.push({
      id: v.id,
      tab: "visits",
      date: v.date,
      title: v.doctor || v.facility || "Visit",
      detail: [VISIT_TYPE_CONFIG[v.type].label, v.doctor && v.facility]
        .filter(Boolean)
        .join(" · "),
      icon: Stethoscope,
    });
  for (const l of p.lab_results)
    entries.push({
      id: l.id,
      tab: "lab_results",
      date: l.date,
      title: l.test_name,
      detail: `${l.value} ${l.unit ?? ""} · ${LAB_STATUS_CONFIG[l.status].label}`,
      icon: Activity,
    });
  for (const m of p.measurements)
    entries.push({
      id: m.id,
      tab: "body_stats",
      date: m.date,
      title: "Body stats",
      detail:
        [m.weight_kg && `${m.weight_kg} kg`, m.height_cm && `${m.height_cm} cm`]
          .filter(Boolean)
          .join(" · ") || "Measurement",
      icon: Ruler,
    });
  for (const d of p.documents)
    entries.push({
      id: d.id,
      tab: "documents",
      date: d.date,
      title: d.title,
      detail: "Document",
      icon: FileText,
    });
  return entries.sort(
    (a, b) =>
      (b.date ? Date.parse(b.date) : 0) - (a.date ? Date.parse(a.date) : 0),
  );
}

export default function OverviewInsightsPanel({
  payload,
  snapshot,
  onRecord,
  onTab,
}: {
  payload: HealthPayload;
  snapshot: ProfileOverviewSnapshot;
  onRecord: (tab: DetailTab, id: string) => void;
  onTab: (tab: DetailTab) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const next = snapshot.nextTimelineItem;
  const entries = recordHistory(payload);
  return (
    <div className="min-w-0 space-y-5 lg:flex-1">
      {next && (
        <button
          onClick={() =>
            onTab(next.kind === "medication" ? "medications" : "vaccinations")
          }
          className={cn(
            "flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-colors sm:p-6",
            next.status === "overdue"
              ? "border-danger/20 bg-danger/10 hover:bg-danger/15"
              : "border-accent/15 bg-linear-to-r from-accent/15 to-accent/5 hover:border-accent/50",
          )}
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-background/80 sm:size-16">
            <CalendarDays
              strokeWidth={1.6}
              className={cn(
                "size-7 sm:size-9",
                next.status === "overdue" ? "text-danger" : "text-accent",
              )}
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-zinc-300">
              {next.status === "overdue"
                ? "Overdue"
                : next.status === "warning"
                  ? "Due soon"
                  : "Next follow-up"}{" "}
              · {formatDate(next.date)}
            </span>
            <span className="mt-1 block wrap-anywhere text-xl font-bold tracking-tight text-zinc-50 sm:text-2xl">
              {next.kind === "medication" ? "Refill " : ""}
              {next.label}
            </span>
          </span>
          <span className="hidden text-sm font-semibold text-zinc-200 md:inline">
            {next.kind === "medication" ? "View medications" : "View vaccines"}
          </span>
          <ChevronRight className="size-5 shrink-0 text-zinc-300" />
        </button>
      )}
      <section
        aria-label="Record history"
        className="rounded-2xl border border-zinc-800 bg-zinc-900 px-4 sm:px-5"
      >
        <h2 className="py-4 text-lg font-semibold tracking-tight text-zinc-50">
          Record history{" "}
          <span className="ml-1 text-sm font-normal text-zinc-400">
            {entries.length || null}
          </span>
        </h2>
        {!entries.length && (
          <p className="pb-5 text-sm text-zinc-300">
            Use Add record to log a vaccination, medication, visit or other
            health record.
          </p>
        )}
        {(expanded ? entries : entries.slice(0, 5)).map(
          ({ id, tab, date, title, detail, icon: Icon }) => (
            <button
              key={tab + id}
              onClick={() => onRecord(tab, id)}
              className="flex w-full items-center gap-3 border-t border-zinc-800/75 py-4 text-left hover:bg-accent/5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">
                <span className="block font-semibold text-zinc-100">
                  {title}
                </span>
                <span className="text-sm text-zinc-400">{detail}</span>
                {date && (
                  <time
                    className="block text-sm text-zinc-400 sm:hidden"
                    dateTime={date}
                  >
                    {formatDate(date)}
                  </time>
                )}
              </span>
              {date && (
                <time
                  className="hidden text-sm text-zinc-300 sm:block"
                  dateTime={date}
                >
                  {formatDate(date)}
                </time>
              )}
              <ChevronRight className="size-4 shrink-0 text-zinc-400" />
            </button>
          ),
        )}
        {entries.length > 5 && (
          <button
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="min-h-11 w-full border-t border-zinc-800 text-sm font-semibold text-zinc-200 hover:underline"
          >
            {expanded ? "Show fewer" : `Show all ${entries.length} records`}
          </button>
        )}
      </section>
    </div>
  );
}
