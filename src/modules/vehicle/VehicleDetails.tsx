"use client";

import { useState, useMemo, type ReactNode } from "react";
import {
  ArrowLeft,
  FileText,
  Fuel,
  Gauge,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  dateLabel,
  documents,
  efficiency,
  fuelTypes,
  money,
  schedule,
  services,
  timing,
  type Editor,
  type Section,
  type Vehicle,
} from "./garage";
import {
  Expenses,
  Schedule,
  panel,
  primary,
  subtle,
  title,
  type Actions,
} from "./GarageView";

const sections = {
  overview: { name: "Overview", Icon: Gauge },
  service_records: { name: "Service History", Icon: Wrench },
  fuel_logs: { name: "Fuel Log", Icon: Fuel },
  documents: { name: "Documents", Icon: FileText },
};

function EntryRow({
  editor,
  heading,
  detail,
  notes,
  value,
  edit,
  remove,
}: Actions & {
  editor: Editor;
  heading: string;
  detail: string;
  notes?: string;
  value?: ReactNode;
}) {
  const Icon = editor.kind === "vehicle" ? Gauge : sections[editor.kind].Icon;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
      <div className="hidden size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent sm:grid">
        <Icon className="size-5" />
      </div>
      <div className="min-w-0 basis-full space-y-1 [overflow-wrap:anywhere] @xl:flex-1">
        <h3 className="text-sm font-semibold">{heading}</h3>
        <p className="text-sm text-zinc-400">{detail}</p>
        {notes && (
          <p className="whitespace-pre-wrap text-sm text-zinc-300">{notes}</p>
        )}
      </div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
      <div className="ml-auto flex">
        <button
          className={subtle}
          aria-label={"Edit " + heading}
          onClick={() => edit(editor)}
        >
          <Pencil className="size-4" />
        </button>
        <button
          className={cn(subtle, "hover:text-danger")}
          aria-label={"Delete " + heading}
          onClick={() => remove(editor)}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </li>
  );
}
function Efficiency({ vehicle }: { vehicle: Vehicle }) {
  const stats = useMemo(() => efficiency(vehicle.payload), [vehicle]);
  const recent = stats?.values.slice(-16) ?? [];
  const max = Math.max(...recent.map((v) => v.rate));
  return (
    <div className={cn(panel, "flex flex-wrap items-center gap-4 p-5")}>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-medium text-zinc-300">
          Average fuel efficiency
        </h2>
        {stats ? (
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {stats.average.toFixed(1)}{" "}
            <span className="text-sm text-zinc-400">{stats.unit}</span>
          </p>
        ) : (
          <p className="mt-1 text-sm text-zinc-400">
            Log two full tanks with odometer readings to see mileage.
          </p>
        )}
      </div>
      {stats && recent.length > 1 && (
        <div
          className="flex h-16 w-36 items-end justify-end gap-1"
          role="img"
          aria-label={
            "Recent fuel efficiency in " +
            stats.unit +
            " · " +
            recent.map((i) => i.rate.toFixed(1)).join(", ")
          }
        >
          {recent.map(({ rate, date }, i) => (
            <span
              key={i}
              className="max-w-5 flex-1 rounded-t bg-(--series-secondary)/60 last:bg-(--series-secondary)"
              style={{ height: (rate / max) * 100 + "%" }}
              title={
                dateLabel(date) + " · " + rate.toFixed(1) + " " + stats.unit
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
export default function VehicleDetails({
  vehicle,
  today,
  edit,
  remove,
  back,
}: Actions & { vehicle: Vehicle; today: string; back: () => void }) {
  const [tab, setTab] = useState<Section | "overview">("overview");
  const p = vehicle.payload;
  const actions = { edit, remove };
  const tabs = Object.keys(sections) as (keyof typeof sections)[];
  const distance = (n?: number) =>
    n == null ? "" : n.toLocaleString() + " " + p.odometer_unit;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <button
          aria-label="Back to garage"
          onClick={back}
          className={cn(subtle, panel)}
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <h1
            tabIndex={-1}
            id="vehicle-title"
            className="scroll-mt-24 text-2xl font-bold tracking-tight outline-none sm:text-3xl"
          >
            {p.name}
          </h1>
          <p className="text-sm text-zinc-400">
            {[
              [p.make, p.model, p.year].filter(Boolean).join(" "),
              p.registration_number,
              p.color,
              fuelTypes[p.fuel_type],
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <button
          aria-label="Edit vehicle"
          onClick={() => edit({ kind: "vehicle", vehicle })}
          className={cn(subtle, panel)}
        >
          <Pencil className="size-4" />
          <span className="hidden sm:inline">Edit vehicle</span>
        </button>
        <button
          aria-label="Delete vehicle"
          onClick={() => remove({ kind: "vehicle", vehicle })}
          className={cn(subtle, "hover:text-danger")}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-[1fr_1fr_.8fr_1.2fr] gap-1 border-b border-zinc-800 @2xl:flex @2xl:gap-4">
        {tabs.map((key) => {
          const { Icon, name } = sections[key];
          return (
            <button
              key={key}
              aria-label={name}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className="flex min-h-12 flex-col items-center justify-center gap-1 border-b-2 border-transparent py-2 text-xs text-zinc-400 hover:text-zinc-100 aria-pressed:border-accent aria-pressed:font-semibold aria-pressed:text-zinc-50 @2xl:flex-row @2xl:gap-2 @2xl:px-3 @2xl:text-sm"
            >
              <Icon className="size-4" />
              <span className="hidden @2xl:inline">{name}</span>
              <span className="@2xl:hidden">{name.split(" ")[0]}</span>
              {key !== "overview" && (
                <span className="hidden rounded-md bg-zinc-800 px-1.5 text-xs @2xl:inline">
                  {p[key].length}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {tab === "overview" ? (
        <>
          <div className="grid gap-4 @4xl:grid-cols-[1.12fr_1fr]">
            <Expenses vehicles={[vehicle]} edit={edit} />
            <Schedule
              items={schedule(vehicle, today)}
              today={today}
              edit={edit}
              overview
            />
          </div>
          <div className="grid gap-4 @4xl:grid-cols-2">
            <div className={cn(panel, "space-y-4 p-5")}>
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="text-sm text-zinc-300">Odometer</p>
                  <p className="mt-1 text-2xl font-semibold">
                    {distance(p.odometer_reading)}
                  </p>
                </div>
                <div className="text-sm">
                  <p className="text-zinc-400">Next service</p>
                  <p className="mt-1 font-medium">
                    {[
                      distance(p.next_service_odometer),
                      p.next_service_due && dateLabel(p.next_service_due),
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Not set"}
                  </p>
                </div>
              </div>
              <button
                className={cn(subtle, "w-full border border-zinc-800")}
                onClick={() => edit({ kind: "service_records", vehicle })}
              >
                <Plus className="size-4" />
                Log service
              </button>
            </div>
            <div className="grid gap-2">
              <Efficiency vehicle={vehicle} />
              <button
                className={cn(subtle, panel)}
                onClick={() => edit({ kind: "fuel_logs", vehicle })}
              >
                <Plus className="size-4" />
                Log fuel
              </button>
            </div>
          </div>
          {p.notes && (
            <section className={cn(panel, "p-5")}>
              <h2 className={title}>Notes</h2>
              <p className="mt-2 text-sm whitespace-pre-wrap text-zinc-300 [overflow-wrap:anywhere]">
                {p.notes}
              </p>
            </section>
          )}
        </>
      ) : (
        <>
          {tab === "fuel_logs" && <Efficiency vehicle={vehicle} />}
          <section className={cn(panel, "px-4 py-3 sm:px-5")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className={title}>
                {sections[tab].name} · {p[tab].length}
              </h2>
              <button
                className={primary}
                onClick={() => edit({ kind: tab, vehicle })}
              >
                <Plus className="size-4" />
                {tab === "service_records"
                  ? "Add service"
                  : tab === "fuel_logs"
                    ? "Log fuel"
                    : "Add document"}
              </button>
            </div>
            {p[tab].length === 0 ? (
              <p className="py-12 text-center text-sm text-zinc-400">
                {tab === "service_records"
                  ? "No service records yet."
                  : tab === "fuel_logs"
                    ? "No fuel fills logged yet."
                    : "No documents saved yet."}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-800 border-t border-zinc-800">
                {tab === "service_records" &&
                  [...p.service_records]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((record) => (
                      <EntryRow
                        key={record.id}
                        {...actions}
                        editor={{ kind: tab, vehicle, record }}
                        heading={record.description}
                        detail={[
                          dateLabel(record.date),
                          services[record.type],
                          distance(record.odometer),
                          record.garage,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        notes={record.notes}
                        value={
                          record.cost != null
                            ? money(record.cost, record.currency)
                            : undefined
                        }
                      />
                    ))}
                {tab === "fuel_logs" &&
                  [...p.fuel_logs]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((record) => {
                      const unit = record.fuel_unit === "liters" ? "L" : "gal";
                      return (
                        <EntryRow
                          key={record.id}
                          {...actions}
                          editor={{ kind: tab, vehicle, record }}
                          heading={
                            record.quantity +
                            " " +
                            unit +
                            " · " +
                            (record.full_tank ? "Full tank" : "Partial fill")
                          }
                          detail={[
                            dateLabel(record.date),
                            distance(record.odometer),
                            record.station,
                            money(
                              record.cost / record.quantity,
                              record.currency,
                            ) +
                              "/" +
                              unit,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                          value={money(record.cost, record.currency)}
                        />
                      );
                    })}
                {tab === "documents" &&
                  [...p.documents]
                    .sort((a, b) =>
                      (a.expiry_date ?? "~").localeCompare(
                        b.expiry_date ?? "~",
                      ),
                    )
                    .map((record) => (
                      <EntryRow
                        key={record.id}
                        {...actions}
                        editor={{ kind: tab, vehicle, record }}
                        heading={record.title}
                        detail={
                          documents[record.type] +
                          " · " +
                          (record.expiry_date
                            ? dateLabel(record.expiry_date)
                            : "No expiry date")
                        }
                        notes={record.notes}
                        value={
                          record.expiry_date && (
                            <span
                              className={cn(
                                "rounded-lg px-2 py-1",
                                record.expiry_date.slice(0, 10) < today
                                  ? "bg-danger/10"
                                  : "bg-accent/10",
                              )}
                            >
                              {timing(record.expiry_date.slice(0, 10), today)}
                            </span>
                          )
                        }
                      />
                    ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}
