"use client";

import {
  ArrowLeft,
  BellOff,
  Pencil,
  Plus,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { distance } from "@/lib/dashboard/period";
import { getCoverageStatus } from "@/lib/warranty/coverage";
import { ItemIcon } from "./Collection";
import Documents from "./Documents";
import type { EditorState } from "./Editor";
import {
  button,
  categories,
  coverageLabel,
  dateLabel,
  heading,
  identity,
  panel,
  serviceTypes,
  type Item,
} from "./inventory";

function money(value: number, currency: string) {
  return value.toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
}
export default function Details({
  item,
  today,
  edit,
  close,
}: {
  item: Item;
  today: string;
  edit: (s: EditorState) => void;
  close: () => void;
}) {
  const p = item.payload;
  const periods = p.coverages.filter((c) => !c.archived);
  const history = p.service_history
    .filter((s) => !s.archived)
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="min-w-0 space-y-4">
      <div className={cn(panel, "overflow-hidden")}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2">
          <button className={button} onClick={close}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Inventory
          </button>
          <button
            className={button}
            onClick={() => edit({ kind: "item", item })}
          >
            <Pencil className="size-4" aria-hidden="true" />
            Edit details
          </button>
        </div>
        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <ItemIcon item={item} />
            <div className="min-w-0">
              <h2
                id="warranty-title"
                tabIndex={-1}
                className="scroll-mt-40 text-xl font-semibold tracking-tight outline-none [overflow-wrap:anywhere]"
              >
                {p.name}
              </h2>
              <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">
                {[identity(p), categories[p.category]]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-medium text-zinc-300 [overflow-wrap:anywhere] [&>span]:rounded-lg [&>span]:bg-zinc-800/60 [&>span]:px-2 [&>span]:py-1.5">
            {p.ownership_status !== "owned" && (
              <span className="capitalize">{p.ownership_status}</span>
            )}
            {p.location && <span>{p.location}</span>}
            {p.purchase_date && <span>Purchased {p.purchase_date}</span>}
            {p.purchase_price != null && (
              <span>{money(p.purchase_price, p.currency)}</span>
            )}
            {p.seller && <span>{p.seller}</span>}
            {p.order_number && <span>Order {p.order_number}</span>}
            {p.serial_number && <span>Serial {p.serial_number}</span>}
          </div>
          {p.notes && (
            <p className="text-sm whitespace-pre-wrap text-zinc-300 [overflow-wrap:anywhere]">
              {p.notes}
            </p>
          )}
        </div>
      </div>
      <section
        aria-labelledby="warranty-coverage-heading"
        className={cn(panel, "px-4 py-3 sm:px-5")}
      >
        <h3
          id="warranty-coverage-heading"
          className={cn(heading, "flex items-center gap-2")}
        >
          <ShieldCheck className="size-5 text-accent" aria-hidden="true" />
          Coverage
        </h3>
        {!periods.length ? (
          <button
            className={button}
            onClick={() => edit({ kind: "item", item })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add coverage
          </button>
        ) : (
          <ul className="divide-y divide-zinc-800">
            {periods.map((c) => {
              const { status, daysRemaining } = getCoverageStatus(c, today);
              const hasRange = Boolean(
                daysRemaining !== null && c.start_date && c.end_date,
              );
              const remaining =
                daysRemaining !== null && c.start_date && c.end_date
                  ? Math.min(
                      100,
                      Math.max(
                        0,
                        (100 * daysRemaining) /
                          Math.max(1, distance(c.start_date, c.end_date)),
                      ),
                    )
                  : 0;
              return (
                <li
                  key={c.id}
                  className="space-y-2 py-3 text-sm [overflow-wrap:anywhere]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{c.label}</span>
                    <span
                      className={cn(
                        "rounded-lg px-2 py-1 text-xs font-medium",
                        status === "expiring"
                          ? "bg-warning/15"
                          : status === "expired"
                            ? "bg-danger/10"
                            : status === "active"
                              ? "bg-success/10"
                              : "bg-zinc-800/60",
                      )}
                    >
                      {coverageLabel(c, today)}
                    </span>
                  </div>
                  {c.provider && <p className="text-zinc-300">{c.provider}</p>}
                  {(status === "active" || status === "expiring") && (
                    <div
                      {...(hasRange
                        ? {
                            role: "progressbar",
                            "aria-label": c.label + " remaining",
                            "aria-valuemin": 0,
                            "aria-valuemax": 100,
                            "aria-valuenow": Math.round(remaining),
                          }
                        : { "aria-hidden": true })}
                      className="h-1.5 overflow-hidden rounded-full bg-zinc-800"
                    >
                      <div
                        className={cn(
                          "h-full rounded-full",
                          status === "expiring"
                            ? "bg-warning"
                            : "bg-(--series-secondary)",
                        )}
                        style={{ width: remaining + "%" }}
                      />
                    </div>
                  )}
                  <p className="flex flex-wrap justify-between gap-x-2 text-xs text-zinc-400">
                    <span>
                      {c.start_date
                        ? dateLabel(c.start_date)
                        : "Start date missing"}
                    </span>
                    <span>
                      {c.end_date ? dateLabel(c.end_date) : "End date missing"}
                    </span>
                  </p>
                  {c.policy_number && <p>Policy {c.policy_number}</p>}
                  {c.coverage_notes && <p>{c.coverage_notes}</p>}
                  {c.exclusions && <p>Exclusions · {c.exclusions}</p>}
                  {(c.reminder_enabled === false ||
                    p.ownership_status !== "owned" ||
                    status === "unknown") && (
                    <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                      <BellOff className="size-3.5" aria-hidden="true" />
                      {status === "unknown"
                        ? "Both dates are needed for reminders"
                        : "Reminders off"}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <Documents key={item._id} selected={item} />
      <section
        aria-labelledby="warranty-service-history-heading"
        className={cn(panel, "px-4 py-3 sm:px-5")}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="warranty-service-history-heading"
            className={cn(heading, "flex items-center gap-2")}
          >
            <Wrench className="size-5 text-accent" aria-hidden="true" />
            Service history
          </h3>
          <button
            className={button}
            disabled={p.service_history.length >= 200}
            onClick={() => edit({ kind: "service", item })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add service
          </button>
        </div>
        {!history.length ? (
          <p className="py-2 text-sm text-zinc-400">No service records yet.</p>
        ) : (
          <ul className="divide-y divide-zinc-800">
            {history.map((s) => (
              <li className="flex items-center gap-2 py-3 text-sm" key={s.id}>
                <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
                  <p className="font-medium">{s.description}</p>
                  <p className="text-xs text-zinc-400">
                    {[
                      dateLabel(s.date),
                      serviceTypes[s.type],
                      s.provider,
                      s.covered_by_warranty ? "Under warranty" : "",
                      s.cost != null ? money(s.cost, s.currency) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <button
                  aria-label={"Edit " + s.description}
                  className={button}
                  onClick={() => edit({ kind: "service", item, entry: s })}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
