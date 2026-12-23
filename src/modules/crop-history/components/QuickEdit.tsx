"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Equal, Pencil, Plus, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import type { AreaDef, SourceFieldDef } from "../AdminView";
import { formatNum, type PeriodData } from "../lib/period-data";
import { readRecordedNumber, usesAverage } from "../lib/source-aggregates";
import { useReaderViewport } from "./useReaderViewport";

export type RenderQuickEdit = (
  period: string,
  area: AreaDef,
  field: SourceFieldDef,
  compact?: boolean,
) => ReactNode;

interface Props {
  period: string;
  area: AreaDef;
  field: SourceFieldDef;
  record: PeriodData;
  compact?: boolean;
  busy: boolean;
  onSave: (value: number) => Promise<boolean>;
}

const tint =
  "border border-success/30 bg-success/10 text-[color-mix(in_srgb,var(--success)_55%,var(--zinc-50))]";

export function QuickEdit(props: Props) {
  const { field, period, area, compact, busy } = props;
  // A refresh (including a conflict) invalidates the displayed calculation.
  const [editing, setEditing] = useState<PeriodData | null>(null);
  const average = usesAverage(field);
  const Icon = average ? Pencil : Plus;
  const title = (average ? "Edit " : "Add to ") + field.name;
  return (
    <>
      <button
        type="button"
        title={title}
        aria-label={title + " · " + area.name + " · " + period}
        aria-haspopup="dialog"
        aria-disabled={busy}
        className={cn(
          "group/quick -mr-1.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl focus-visible:outline-2 focus-visible:outline-success aria-disabled:cursor-wait",
          compact && "@5xl:pointer-fine:size-8 @5xl:pointer-fine:-mr-1",
        )}
        onClick={(event) => {
          if (busy) return;
          event.currentTarget.focus({ preventScroll: true });
          setEditing(props.record);
        }}
      >
        <span
          className={cn(
            tint,
            "grid size-8 place-items-center rounded-[10px] transition-colors group-hover/quick:border-success/60 group-hover/quick:bg-success/20 group-active/quick:bg-success/30",
            compact && "@5xl:pointer-fine:size-6 @5xl:pointer-fine:rounded-lg",
          )}
        >
          <Icon
            aria-hidden="true"
            className={cn(
              average ? "size-4" : "size-5",
              compact &&
                (average
                  ? "@5xl:pointer-fine:size-3.5"
                  : "@5xl:pointer-fine:size-4"),
            )}
          />
        </span>
      </button>
      {editing === props.record && (
        <QuickEditDialog
          {...props}
          title={title}
          close={() => setEditing(null)}
        />
      )}
    </>
  );
}

function QuickEditDialog({
  title,
  area,
  period,
  field,
  record,
  busy,
  onSave,
  close,
}: Props & { title: string; close: () => void }) {
  const id = useId();
  const viewport = useReaderViewport();
  const input = useRef<HTMLInputElement>(null);
  const adding = !usesAverage(field);
  const Icon = adding ? Plus : Pencil;
  const current =
    readRecordedNumber(record.source_data[area.id]?.[field.id]) ??
    (adding ? 0 : null);
  const [text, setText] = useState(adding ? "" : String(current ?? ""));
  const trimmed = text.trim();
  const n = Number(trimmed);
  const valid =
    /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed) &&
    Number.isFinite(n) &&
    (!adding || n > 0);
  // Round decimal sums to the precision entered, e.g. 0.1 + 0.2.
  const next = adding ? addAmounts(current ?? 0, n) : n;
  const invalid = !valid || !Number.isFinite(next);
  const disabled = busy || invalid || next === current;
  const weight = field.unit === "kg";
  const label = adding
    ? weight
      ? "Weight to add"
      : "Amount to add"
    : "New " + field.name + " value";
  return createPortal(
    <div ref={viewport}>
      <Dialog
        isOpen
        onClose={() => {
          if (!busy) close();
        }}
        initialFocusRef={input}
        aria-labelledby={id}
        aria-describedby={id + "-context"}
        containerClassName="top-[var(--crop-reader-top,0px)] h-[var(--crop-reader-height,100dvh)]"
        className="max-h-full max-w-[25rem] overflow-y-auto rounded-[1.25rem]"
      >
        <form
          className="space-y-5 p-4 sm:p-6"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!disabled && (await onSave(next))) close();
          }}
        >
          <div className="flex items-center gap-3">
            <span
              className={cn(
                tint,
                "grid size-11 shrink-0 place-items-center rounded-xl",
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <h2
                id={id}
                className="text-lg font-semibold tracking-tight text-zinc-50"
              >
                {title}
              </h2>
              <p id={id + "-context"} className="text-[13px] text-zinc-400">
                {area.name} · {period}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close quick edit"
              className="-mr-2 ml-auto grid size-11 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-800"
              disabled={busy}
              onClick={close}
            >
              <X className="size-5" />
            </button>
          </div>
          <div>
            <label
              htmlFor={id + "-input"}
              className="block text-sm font-semibold text-zinc-100"
            >
              {label}
            </label>
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 focus-within:border-success focus-within:ring-3 focus-within:ring-success/15">
              <input
                ref={input}
                id={id + "-input"}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                aria-invalid={!!trimmed && invalid}
                className="h-13 min-w-0 flex-1 bg-transparent text-xl font-semibold text-zinc-50 tabular-nums outline-none"
                placeholder="0"
                value={text}
                readOnly={busy}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setText(e.target.value)}
              />
              {field.unit && (
                <span className="max-w-1/2 text-sm text-zinc-400 [overflow-wrap:anywhere]">
                  {field.unit}
                </span>
              )}
            </div>
            {trimmed && invalid && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {adding ? "Enter a positive number." : "Enter a valid number."}
              </p>
            )}
            <div
              aria-live="polite"
              className="mt-4 flex items-center gap-1 rounded-xl bg-zinc-900 px-2 py-3 text-center text-zinc-400 tabular-nums"
            >
              <Preview label="Current" value={current} />
              {adding && (
                <>
                  <Plus aria-hidden="true" className="size-4 shrink-0" />
                  <Preview label="Adding" value={invalid ? null : n} />
                </>
              )}
              {adding ? (
                <Equal aria-hidden="true" className="size-4 shrink-0" />
              ) : (
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              )}
              <Preview
                label={adding ? "New total" : "New value"}
                value={invalid ? null : next}
              />
            </div>
          </div>
          <div className="grid grid-cols-[1fr_1.35fr] gap-2.5 text-sm font-semibold">
            <button
              type="button"
              disabled={busy}
              onClick={close}
              className="min-h-11 rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={disabled}
              className="min-h-11 rounded-xl bg-[color-mix(in_srgb,var(--success)_50%,var(--zinc-50))] px-2 text-zinc-950 enabled:hover:opacity-90 disabled:opacity-50"
            >
              {busy
                ? "Saving…"
                : adding
                  ? weight
                    ? "Add weight"
                    : "Add amount"
                  : "Save changes"}
            </button>
          </div>
        </form>
      </Dialog>
    </div>,
    document.body,
  );
}

function addAmounts(current: number, amount: number) {
  const sum = current + amount;
  const decimals = (n: number) => String(n).split(".")[1]?.length ?? 0;
  if ([current, amount].some((n) => String(n).includes("e"))) return sum;
  return Number(sum.toFixed(Math.max(decimals(current), decimals(amount))));
}

function Preview({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="min-w-0 flex-1 text-xs last:[&>strong]:text-[color-mix(in_srgb,var(--success)_48%,var(--zinc-50))]">
      {label}
      <strong className="mt-0.5 block break-all text-base font-semibold text-zinc-100">
        {value === null ? "—" : formatNum(value, 10)}
      </strong>
    </div>
  );
}
