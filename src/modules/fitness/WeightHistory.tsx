"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  HeartPulse,
  History,
  ListFilter,
  Pencil,
  Plus,
  Scale,
  ScanLine,
  Trash2,
} from "lucide-react";
import Link from "@/components/shell/AdminNavigation";
import { cn } from "@/lib/utils";
import { formatFitnessDate, type WeightReading } from "./history";
import { panel } from "./ui";

const sources = {
  weigh_in: {
    label: "Weigh-in",
    Icon: Scale,
    color: "text-(--series-primary) bg-(--series-primary)/10",
  },
  health: {
    label: "Health",
    Icon: HeartPulse,
    color: "text-(--series-fourth) bg-(--series-fourth)/10",
  },
  bca: {
    label: "BCA scan",
    Icon: ScanLine,
    color: "text-(--series-secondary) bg-(--series-secondary)/10",
  },
};

export function WeightHistory({
  readings,
  addWeight,
  editWeight,
  remove,
}: {
  readings: WeightReading[];
  addWeight: () => void;
  editWeight: (id: string) => void;
  remove: (id: string, label: string) => void;
}) {
  const [source, setSource] = useState("");
  const visible = source
    ? readings.filter((reading) => reading.source === source)
    : readings;
  return (
    <section className={cn(panel, "@container flex flex-col rounded-3xl")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base @[18rem]:text-lg font-semibold tracking-tight">
          <History size={20} className="text-(--series-primary)" />
          Weight history{" "}
          <span className="hidden @[20rem]:inline rounded-full bg-zinc-800/60 px-2.5 py-1 text-xs font-semibold text-zinc-300">
            {visible.length}
          </span>
        </h2>
        {(readings.length > 1 || source) && (
          <label className="relative flex items-center text-xs font-medium text-zinc-300">
            <ListFilter
              size={15}
              className="pointer-events-none absolute left-2.5 hidden @[20rem]:block"
            />
            <select
              aria-label="Filter weight history by source"
              className="min-h-11 rounded-xl border border-zinc-800 bg-(--surface) pr-1 pl-2 @[20rem]:pl-8"
              value={source}
              onChange={(event) => setSource(event.target.value)}
            >
              <option value="">All sources</option>
              {Object.entries(sources).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {visible.length ? (
        <ol className="my-4 max-h-72 space-y-3 overflow-y-auto">
          {visible.map(({ id, source, weight_kg, date, notes }, i) => {
            const { label, Icon, color } = sources[source];
            const previous = visible[i + 1];
            const delta = previous
              ? Number((weight_kg - previous.weight_kg).toFixed(2))
              : undefined;
            const day = formatFitnessDate(date);
            return (
              <li
                key={source + ":" + id}
                className={cn(
                  "flex items-center gap-2 rounded-2xl border px-2 py-5 @[19rem]:gap-3 @[19rem]:px-4",
                  source === "health"
                    ? "border-(--series-fourth)/15 bg-(--series-fourth)/5"
                    : source === "bca"
                      ? "border-(--series-secondary)/15 bg-(--series-secondary)/5"
                      : "border-(--series-primary)/15 bg-(--series-primary)/5",
                )}
              >
                <div
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-2xl @[19rem]:size-12",
                    color,
                  )}
                >
                  <Icon size={22} />
                </div>
                <div className="min-w-0 grow">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-xl font-semibold tracking-tight tabular-nums">
                      {weight_kg}{" "}
                      <span className="text-sm font-medium text-zinc-400">
                        kg
                      </span>
                    </p>
                    {delta !== undefined && (
                      <span
                        className="rounded-lg bg-zinc-800/55 px-2 py-1 text-xs font-medium text-zinc-300"
                        title={"Since " + formatFitnessDate(previous.date)}
                      >
                        {delta > 0 ? "+" : ""}
                        {delta} kg
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{day}</p>
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <span
                      className={cn(color, "size-1.5 rounded-full bg-current")}
                    />
                    {label}
                  </p>
                  {notes && (
                    <p className="mt-2 text-sm wrap-anywhere text-zinc-400">
                      {notes}
                    </p>
                  )}
                </div>
                {source === "weigh_in" && (
                  <div className="flex self-center rounded-xl border border-(--hairline) bg-(--surface)">
                    <button
                      aria-label={"Edit weigh-in from " + day}
                      title="Edit weigh-in"
                      className="grid size-11 place-items-center rounded-xl text-zinc-400 hover:bg-accent/10 hover:text-accent"
                      onClick={() => editWeight(id)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      aria-label={"Delete weigh-in from " + day}
                      title="Delete weigh-in"
                      className="grid size-11 place-items-center rounded-xl text-zinc-400 hover:bg-danger/10 hover:text-danger"
                      onClick={() => remove(id, "weigh-in")}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                )}
                {source === "health" && (
                  <Link
                    href="/admin/health"
                    aria-label="Edit in Health"
                    title="Edit in Health"
                    className="flex min-h-11 items-center gap-1 self-center rounded-xl px-2 text-xs font-semibold text-zinc-300 hover:bg-accent/10"
                  >
                    <span className="hidden @[20rem]:inline">
                      Edit in Health
                    </span>
                    <ArrowUpRight size={17} />
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="my-4 flex min-h-32 grow flex-col items-center justify-center gap-3 rounded-2xl bg-zinc-900/50 text-sm text-zinc-400">
          <Scale size={26} />
          {source ? "No readings from this source." : "No readings yet."}
          {source && (
            <button
              className="font-medium text-zinc-200 underline"
              onClick={() => setSource("")}
            >
              Clear filter
            </button>
          )}
        </div>
      )}
      <button
        className="mt-auto flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-(--series-primary)/20 bg-(--series-primary)/5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-(--series-primary)/15"
        onClick={addWeight}
      >
        <Plus size={17} className="text-(--series-primary)" />
        Log weight
      </button>
    </section>
  );
}
