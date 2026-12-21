"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Car,
  CheckCircle2,
  ChevronRight,
  FileText,
  Fuel,
  Gauge,
  MoreHorizontal,
  Pencil,
  Search,
  Shield,
  Trash2,
  Wrench,
  Zap,
} from "lucide-react";
import ActionMenu from "@/components/ui/ActionMenu";
import { cn } from "@/lib/utils";
import {
  dateLabel,
  fuelTypes,
  money,
  schedule,
  spending,
  timing,
  type Editor,
  type Vehicle,
  type Reminder,
} from "./garage";
import Roadscape from "./Roadscape";

export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50";
export const subtle =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800";
export const panel =
  "min-w-0 rounded-2xl border border-zinc-800 bg-(--surface) shadow-(--elevation)";
export const title = "text-lg font-semibold tracking-tight text-zinc-50";
export interface Actions {
  edit: (editor: Editor) => void;
  remove: (editor: Editor) => void;
}

export function Expenses({
  vehicles,
  edit,
}: {
  vehicles: Vehicle[];
  edit: Actions["edit"];
}) {
  const totals = useMemo(() => spending(vehicles), [vehicles]);
  const [vehicleId, setVehicleId] = useState("");
  const vehicle = vehicles.find((v) => v._id === vehicleId) ?? vehicles[0];
  const [currency, setCurrency] = useState("");
  const total = totals.find((v) => v.currency === currency) ?? totals[0];
  const amount = total ? total.service + total.fuel : 0;
  return (
    <section
      aria-label="Expenses"
      className="relative isolate flex min-h-48 min-w-0 sm:min-h-56 flex-col justify-center overflow-hidden rounded-2xl bg-(--ink-panel) p-5 text-(--ink-text) sm:p-6"
    >
      <Roadscape />
      <div className="relative w-[58%] space-y-4 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-(--ink-text)/80">
          Total spend
          {totals.length > 1 && (
            <select
              className="min-h-11 rounded-lg border border-(--ink-text)/30 bg-(--ink-panel) px-2 py-1"
              aria-label="Spending currency"
              value={total.currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {totals.map((t) => (
                <option key={t.currency}>{t.currency}</option>
              ))}
            </select>
          )}
        </div>
        <p className="text-3xl font-bold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-4xl">
          {total ? money(amount, total.currency) : "—"}
        </p>
        {total ? (
          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 sm:gap-x-6">
            {(["fuel", "service"] as const).map((k) => (
              <div key={k}>
                <div className="flex items-center gap-1.5 text-xs text-(--ink-text)/80">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      k === "fuel"
                        ? "bg-(--ink-chart)"
                        : "bg-(--series-primary)",
                    )}
                  />
                  {k === "fuel" ? "Fuel" : "Service"}
                </div>
                <div className="mt-1 text-sm font-semibold tabular-nums">
                  {money(total[k], total.currency)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {vehicles.length > 1 && (
              <select
                aria-label="Vehicle for fuel log"
                className="min-h-11 w-full rounded-lg border border-(--ink-text)/30 bg-(--ink-panel) px-2 text-sm"
                value={vehicle._id}
                onChange={(e) => setVehicleId(e.target.value)}
              >
                {vehicles.map(({ _id, payload }) => (
                  <option key={_id} value={_id}>
                    {payload.name}
                  </option>
                ))}
              </select>
            )}
            <button
              className={cn(
                primary,
                "bg-(--ink-text) text-(--ink-panel) hover:bg-(--ink-chart)",
              )}
              onClick={() => edit({ kind: "fuel_logs", vehicle })}
            >
              <Fuel className="size-4" /> Log fuel
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export function Schedule({
  items,
  edit,
  today,
  overview = false,
}: {
  items: Reminder[];
  edit: Actions["edit"];
  today: string;
  overview?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className={cn(panel, "px-4 py-3 sm:px-5")}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <h2 className={title}>
          {overview ? "Service & renewals" : "Needs attention"}
        </h2>
        <span className="text-xs font-medium text-zinc-400">
          {overview ? items.length + " tracked" : "Overdue & next 30 days"}
        </span>
      </div>
      {items.length === 0 ? (
        <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center text-sm text-zinc-300">
          <CheckCircle2 className="size-6 text-success" />
          {overview
            ? "No dates or service alerts set."
            : "No upcoming or overdue reminders."}
        </div>
      ) : (
        <div className="divide-y divide-zinc-800">
          {items
            .slice(0, expanded ? undefined : 3)
            .map(({ key, detail, date, days, vehicle }) => {
              const service = key.startsWith("service:");
              const document = key.startsWith("document:")
                ? vehicle.payload.documents.find(
                    (d) => key === "document:" + d.id,
                  )
                : undefined;
              const Icon = service ? Wrench : document ? FileText : Shield;
              return (
                <button
                  key={vehicle._id + key}
                  onClick={() =>
                    edit(
                      document
                        ? { kind: "documents", vehicle, record: document }
                        : { kind: "vehicle", vehicle },
                    )
                  }
                  className="group flex min-h-14 w-full items-center gap-2 rounded-lg py-2 text-left hover:bg-zinc-800/40 sm:gap-3"
                >
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-xl",
                      days < 0
                        ? "bg-danger/10 text-danger"
                        : days <= 30
                          ? "bg-warning/15 text-zinc-100"
                          : "bg-accent/10 text-accent",
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-medium [overflow-wrap:anywhere]">
                      {detail}
                    </span>
                    <span className="block text-xs text-zinc-400 [overflow-wrap:anywhere]">
                      {!overview && vehicle.payload.name}
                      {date
                        ? (!overview ? " · " : "") + dateLabel(date)
                        : overview
                          ? vehicle.payload.odometer_reading.toLocaleString() +
                            " " +
                            vehicle.payload.odometer_unit
                          : ""}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "rounded-md px-2 py-1 text-xs font-medium tabular-nums",
                      days < 0
                        ? "bg-danger/10"
                        : days <= 30
                          ? "bg-warning/15"
                          : "bg-zinc-800/60",
                    )}
                  >
                    {timing(date, today)}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-zinc-400" />
                </button>
              );
            })}
          {items.length > 3 && (
            <button
              onClick={() => setExpanded(!expanded)}
              aria-expanded={expanded}
              className={cn(subtle, "w-full")}
            >
              {expanded ? "Show less" : "Show all " + items.length}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export function Garage({
  search,
  setSearch,
  onlyDue,
  setOnlyDue,
  vehicles,
  today,
  open,
  edit,
  remove,
}: Actions & {
  search: string;
  setSearch: (value: string) => void;
  onlyDue: boolean;
  setOnlyDue: (value: boolean) => void;
  vehicles: Vehicle[];
  today: string;
  open: (vehicle: Vehicle) => void;
}) {
  const alerts = useMemo(
    () =>
      vehicles
        .flatMap((v) => schedule(v, today))
        .filter((item) => item.days <= 30)
        .sort((a, b) => a.days - b.days),
    [vehicles, today],
  );
  const due = new Set(alerts.map((item) => item.vehicle._id));
  const costs = useMemo(
    () => new Map(vehicles.map((v) => [v._id, spending([v])])),
    [vehicles],
  );
  const visible = vehicles.filter(
    ({ _id, payload: p }) =>
      (!onlyDue || due.has(_id)) &&
      [p.name, p.make, p.model, p.registration_number, p.year]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  if (!vehicles.length)
    return (
      <section className="relative isolate overflow-hidden rounded-2xl bg-(--ink-panel) p-6 text-(--ink-text) sm:p-10">
        <Roadscape />
        <div className="relative max-w-[65%] space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">
            Your garage is empty
          </h2>
          <p className="max-w-sm text-sm text-(--ink-text)/80">
            Add a vehicle to track running costs, service dates and document
            renewals.
          </p>
          <button
            className={cn(
              primary,
              "bg-(--ink-text) text-(--ink-panel) hover:bg-(--ink-chart)",
            )}
            onClick={() => edit({ kind: "vehicle" })}
          >
            Get started <ArrowUpRight className="size-4" />
          </button>
        </div>
      </section>
    );
  return (
    <>
      <div className="grid gap-4 @4xl:grid-cols-[1.12fr_1fr]">
        <Expenses vehicles={vehicles} edit={edit} />
        <Schedule items={alerts} edit={edit} today={today} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className={cn(title, "mr-auto")}>
          My garage{" "}
          <span className="ml-1 rounded-lg bg-zinc-800 px-2 py-1 text-xs tabular-nums">
            {vehicles.length}
          </span>
        </h2>
        {(alerts.length > 0 || onlyDue) && (
          <button
            aria-pressed={onlyDue}
            className={cn(
              subtle,
              "border border-zinc-800 aria-pressed:border-accent aria-pressed:bg-accent/10",
            )}
            onClick={() => setOnlyDue(!onlyDue)}
          >
            With alerts ({due.size})
          </button>
        )}
        <label className="relative w-full @2xl:w-60">
          <Search className="absolute left-3 top-3.5 size-4 text-zinc-400" />
          <input
            className="h-11 w-full rounded-xl border border-zinc-800 bg-(--surface) pr-3 pl-9 text-sm placeholder:text-zinc-400"
            type="search"
            value={search}
            placeholder="Search vehicles"
            aria-label="Search vehicles"
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {!visible.length ? (
        <button
          className={subtle}
          onClick={() => {
            setSearch("");
            setOnlyDue(false);
          }}
        >
          No matches · Clear filters
        </button>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-4">
          {visible.map((vehicle) => {
            const p = vehicle.payload;
            const Icon = p.fuel_type === "electric" ? Zap : Car;
            const remaining = p.next_service_odometer
              ? p.next_service_odometer - p.odometer_reading
              : null;
            const totals = costs.get(vehicle._id) ?? [];
            return (
              <article
                key={vehicle._id}
                className={cn(
                  panel,
                  "relative flex cursor-pointer flex-col gap-4 p-4 hover:shadow-md sm:p-5",
                  due.has(vehicle._id) && "border-warning/20",
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                    <Icon className="size-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-semibold tracking-tight [overflow-wrap:anywhere]">
                      <button
                        className="text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-accent"
                        id={"vehicle-" + vehicle._id}
                        onClick={() => open(vehicle)}
                      >
                        {p.name}
                      </button>
                    </h3>
                    <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">
                      {[p.make, p.model, p.year].filter(Boolean).join(" ") ||
                        "Vehicle details"}
                    </p>
                  </div>
                  <ActionMenu
                    icon={MoreHorizontal}
                    label={"Actions for " + p.name}
                  >
                    <button
                      className={cn(subtle, "w-full justify-start")}
                      onClick={() => edit({ kind: "vehicle", vehicle })}
                    >
                      <Pencil className="size-4" />
                      Edit vehicle
                    </button>
                    <button
                      className={cn(subtle, "w-full justify-start")}
                      onClick={() => edit({ kind: "documents", vehicle })}
                    >
                      <FileText className="size-4" />
                      Add document
                    </button>
                    <button
                      className={cn(subtle, "w-full justify-start text-danger")}
                      onClick={() => remove({ kind: "vehicle", vehicle })}
                    >
                      <Trash2 className="size-4" />
                      Delete vehicle
                    </button>
                  </ActionMenu>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-300">
                  {p.registration_number && (
                    <span className="rounded-md border border-zinc-700 px-2 py-1 font-mono tracking-wide [overflow-wrap:anywhere]">
                      {p.registration_number}
                    </span>
                  )}
                  <span className="rounded-md bg-zinc-800/60 px-2 py-1">
                    {fuelTypes[p.fuel_type]}
                  </span>
                </div>
                <dl className="flex flex-wrap justify-between gap-2 border-t border-zinc-800 pt-3 text-xs text-zinc-400">
                  <div>
                    <dt className="flex items-center gap-1">
                      <Gauge className="size-3.5" />
                      Odometer
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-zinc-50">
                      {p.odometer_reading.toLocaleString()} {p.odometer_unit}
                    </dd>
                  </div>
                  {visible.length === 1 && (
                    <>
                      {[
                        ["Services", p.service_records.length],
                        ["Fuel fills", p.fuel_logs.length],
                        ["Documents", p.documents.length],
                      ].map(([key, count]) => (
                        <div key={key} className="hidden @2xl:block">
                          <dt>{key}</dt>
                          <dd className="mt-1 text-base font-semibold text-zinc-50">
                            {count}
                          </dd>
                        </div>
                      ))}
                    </>
                  )}
                  <div>
                    <dt>Total spend</dt>
                    <dd className="mt-1 text-base font-semibold text-zinc-50">
                      {totals
                        .map((t) => money(t.fuel + t.service, t.currency))
                        .join(" · ") || "—"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-auto text-sm text-zinc-300">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span>Next service</span>
                    <span className="font-medium text-zinc-100">
                      {remaining === null
                        ? dateLabel(p.next_service_due)
                        : remaining <= 0
                          ? "Mileage reached"
                          : remaining.toLocaleString() +
                            " " +
                            p.odometer_unit +
                            " left"}
                    </span>
                  </div>
                  {p.next_service_odometer != null &&
                    p.next_service_odometer > 0 && (
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            remaining !== null && remaining <= 0
                              ? "bg-warning"
                              : "bg-(--series-secondary)",
                          )}
                          style={{
                            width:
                              Math.min(
                                100,
                                (p.odometer_reading / p.next_service_odometer) *
                                  100,
                              ) + "%",
                          }}
                        />
                      </div>
                    )}
                </div>
                <div
                  className={cn(
                    "relative grid grid-cols-2 gap-2",
                    visible.length === 1 && "@2xl:w-80 @2xl:self-end",
                  )}
                >
                  <button
                    className={cn(subtle, "border border-zinc-800 px-1")}
                    onClick={() => edit({ kind: "fuel_logs", vehicle })}
                  >
                    <Fuel className="size-4" />
                    Log fuel
                  </button>
                  <button
                    className={cn(subtle, "border border-zinc-800 px-1")}
                    onClick={() => edit({ kind: "service_records", vehicle })}
                  >
                    <Wrench className="size-4" />
                    Log service
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
