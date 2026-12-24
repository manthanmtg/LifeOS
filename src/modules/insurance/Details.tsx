"use client";
import { documentsOf } from "@/lib/insurance/documents";
import {
  Archive,
  FolderOpen,
  FileCheck2,
  Pencil,
  ReceiptText,
  Trash2,
} from "lucide-react";
import { nextDue, state, type Item, type Policy } from "@/lib/insurance/model";
import { LifeTimeline } from "./LifeTerms";
import { hasTerm } from "@/lib/insurance/terms";
import { cn } from "@/lib/utils";
import {
  dateLabel,
  money,
  primary,
  secondary,
  TypeIcon,
  type Open,
} from "./shared";

export function Details({
  item,
  open,
  today,
  save,
  busy,
}: {
  item: Item;
  open: Open;
  today: string;
  save: (item: Item, p: Policy) => void;
  busy: boolean;
}) {
  const p = item.payload;
  const due = nextDue(p);
  const price = (v: number) => money(v, p.currency);
  const details: [string, string | false][] = [
    ["Policy number", p.number],
    ["Policyholder", p.holder],
    ["Covered", p.insured],
    ["Agent or helpline", p.contact],
    ["Sum insured", p.cover ? price(p.cover) : "—"],
    [p.frequency + " premium", p.premium ? price(p.premium) : "—"],
    ["Next unpaid premium", due && dateLabel(due)],
    ["Last premium date", !hasTerm(p) && p.payUntil && dateLabel(p.payUntil)],
    ["Coverage starts", p.start && dateLabel(p.start)],
    ["Coverage expires", p.expiry && dateLabel(p.expiry)],
    ["Maturity", !hasTerm(p) && p.maturity && dateLabel(p.maturity)],
    ["Expected maturity value", p.benefit ? price(p.benefit) : ""],
    ["Reminders", p.archived ? "Paused" : p.notify ? "Enabled" : "Off"],
  ];
  return (
    <div className="space-y-6 p-5 text-sm sm:p-7">
      <div className="flex items-center gap-3">
        <TypeIcon category={p.category} />
        <div className="min-w-0 flex-1">
          <strong className="text-base">{p.insurer}</strong>
          <p className="text-zinc-300">
            {p.category} · {state(p, today)}
          </p>
        </div>
        <button
          className={secondary}
          onClick={() => open({ view: "edit", item })}
        >
          <Pencil size={15} />
          Edit
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {(!hasTerm(p) || due) && (
          <button
            className={primary}
            onClick={() => open({ view: "payment", item })}
          >
            <ReceiptText size={17} />
            Record payment
          </button>
        )}
        <button
          className={secondary}
          onClick={() => open({ view: "claim", item })}
        >
          <FileCheck2 size={17} />
          Add claim
        </button>
        <button
          className={secondary}
          onClick={() => open({ view: "documents", item })}
        >
          <FolderOpen size={17} /> Documents ({documentsOf(p).length})
        </button>
      </div>
      <LifeTimeline policy={p} today={today} />
      <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
        {details.map(
          ([label, value]) =>
            value && (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-zinc-400">{label}</dt>
                <dd
                  className={cn(
                    "mt-1 break-words font-medium",
                    label === "Next unpaid premium" &&
                      due < today &&
                      "text-danger",
                  )}
                >
                  {value}
                </dd>
              </div>
            ),
        )}
      </dl>
      {p.notes && (
        <p className="whitespace-pre-wrap text-zinc-300">{p.notes}</p>
      )}
      <section>
        <h3 className="mb-2 text-base font-semibold">Nominees</h3>
        {!p.nominees.length && (
          <p className="text-zinc-400">Edit this policy to add nominees.</p>
        )}
        {p.nominees.map((n, i) => (
          <div className="flex justify-between gap-3 py-2" key={i}>
            <span>
              {n.name} {n.relation && "· " + n.relation}
            </span>
            <strong>{n.share}%</strong>
          </div>
        ))}
      </section>
      <section>
        <h3 className="text-base font-semibold">Claims ({p.claims.length})</h3>
        {p.claims.map((c, index) => (
          <button
            className="flex w-full justify-between gap-3 border-b border-zinc-800 py-3 text-left hover:text-accent"
            key={index}
            onClick={() => open({ view: "claim", item, index })}
          >
            <span>
              {c.title}
              <span className="block text-xs text-zinc-400">
                {dateLabel(c.date)} · {c.status}
              </span>
            </span>
            <span>{price(c.amount)}</span>
          </button>
        ))}
      </section>
      <section>
        <h3 className="text-base font-semibold">
          Logged payments ·{" "}
          {price(p.payments.reduce((s, t) => s + t.amount, 0))}
        </h3>
        {p.payments
          .map((v, index) => ({ v, index }))
          .sort((a, b) => b.v.paid.localeCompare(a.v.paid))
          .map(({ v, index }) => (
            <button
              key={index}
              className="flex w-full justify-between gap-3 border-b border-zinc-800 py-3 text-left hover:text-accent"
              onClick={() => open({ view: "payment", item, index })}
            >
              <span>
                {dateLabel(v.paid)}
                <span className="block text-xs text-zinc-400">
                  Due {dateLabel(v.due)}
                  {v.reference && " · " + v.reference}
                </span>
              </span>
              <strong>{price(v.amount)}</strong>
            </button>
          ))}
      </section>
      <div className="flex flex-wrap justify-between gap-2 border-t border-zinc-800 pt-4">
        <button
          disabled={busy}
          className={secondary}
          onClick={() => save(item, { ...p, archived: !p.archived })}
        >
          <Archive size={16} />
          {p.archived ? "Restore" : "Archive"}
        </button>
        <button
          disabled={busy}
          className={cn(secondary, "text-danger")}
          onClick={() => open({ view: "delete", item })}
        >
          <Trash2 size={16} />
          Delete
        </button>
      </div>
    </div>
  );
}
