"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  Lock,
  LockOpen,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import type { AreaDef, CropConfig, FieldDef } from "../AdminView";
import { aggregateSourceValues, usesAverage } from "../lib/source-aggregates";
import {
  emptyPeriod,
  formatCalcValue,
  formatNum,
  withSourceValue,
  type PeriodData,
} from "../lib/period-data";

const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-success disabled:opacity-50";
const secondary = `${button} border border-zinc-800 bg-zinc-900 text-zinc-200 active:bg-zinc-800`;
const primary = `${button} bg-success/15 text-zinc-50 ring-1 ring-inset ring-success/25 active:bg-success/25`;
const input =
  "min-h-11 min-w-0 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100 focus-visible:outline-2 focus-visible:outline-success disabled:opacity-60";

interface Props {
  crop: CropConfig;
  crops: CropConfig[];
  areas: AreaDef[];
  periods: string[];
  data: Record<string, PeriodData>;
  lockedPeriods: Set<string>;
  lockStatus: "loading" | "error" | "ready";
  changingLock: boolean;
  saving: boolean;
  recordsError?: string | null;
  orderSaving?: boolean;
  selectCrop: (id: string) => void;
  navigation: {
    period: string | null;
    openPeriod: (period: string) => void;
    closePeriod: () => void;
  };
  calculate: (data?: PeriodData) => Record<string, number>;
  onSave: (period: string, data: PeriodData) => Promise<boolean>;
  onDelete: (period: string, onDeleted: () => void) => void;
  onLock: (period: string) => void;
  onRetryLocks: () => void;
  onReorder: (periods: string[]) => void;
  renderDownload: (hasDrafts: boolean) => ReactNode;
}

export function MobileSpreadsheet({
  crop,
  crops,
  areas,
  periods,
  data,
  lockedPeriods,
  lockStatus,
  changingLock,
  saving,
  recordsError,
  orderSaving,
  selectCrop,
  navigation,
  calculate,
  onSave,
  onDelete,
  onLock,
  onRetryLocks,
  onReorder,
  renderDownload,
}: Props) {
  const periodListId = useId();
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newPeriod, setNewPeriod] = useState("");
  const [drafts, setDrafts] = useState(() => new Map<string, PeriodData>());
  const addButton = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);

  const ordered = [...new Set([...periods, ...drafts.keys()])].reverse();
  const shown = ordered.filter((period) =>
    period.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const selected = navigation.period;
  const selectedDraft = selected ? drafts.get(selected) : undefined;
  const primaryField =
    crop.sourceFields.find(
      ({ id }) => id === crop.analyticsConfig?.yieldFieldId,
    ) ?? crop.sourceFields[0];
  const areaIds = areas.map(({ id }) => id);
  const duplicate = ordered.includes(newPeriod.trim());

  const updateDraft = (period: string, draft?: PeriodData) => {
    setDrafts((current) => {
      const next = new Map(current);
      if (draft) next.set(period, draft);
      else next.delete(period);
      return next;
    });
  };

  const addPeriod = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const period = newPeriod.trim();
    if (!period || duplicate) return;
    setAddOpen(false);
    setNewPeriod("");
    setQuery("");
    addButton.current?.focus();
    updateDraft(period, emptyPeriod());
    navigation.openPeriod(period);
  };

  const movePeriod = (period: string, direction: -1 | 1) => {
    const index = periods.indexOf(period);
    const other = index + direction;
    if (index < 0 || other < 0 || other >= periods.length) return;
    const next = [...periods];
    [next[index], next[other]] = [next[other], next[index]];
    onReorder(next);
  };

  return (
    <>
      <section
        aria-label="Crop and period controls"
        className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-3"
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <label className="grid min-w-0 gap-1 text-xs font-semibold text-zinc-400">
            Crop
            <select
              className={input}
              value={crop.id}
              onChange={(event) => selectCrop(event.target.value)}
            >
              {crops.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button
            ref={addButton}
            type="button"
            aria-expanded={addOpen}
            className={primary}
            onClick={() => setAddOpen(!addOpen)}
          >
            <Plus className="size-4" aria-hidden="true" /> Add period
          </button>
        </div>
        {addOpen && (
          <form
            onSubmit={addPeriod}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 border-t border-zinc-800 pt-3"
          >
            <label className="grid gap-1 text-xs font-semibold text-zinc-400">
              Period name
              <input
                className={input}
                value={newPeriod}
                onChange={(event) => setNewPeriod(event.target.value)}
                placeholder="e.g. 2026–27"
                maxLength={100}
                required
                autoFocus
              />
            </label>
            <button
              type="submit"
              className={primary}
              disabled={duplicate || !newPeriod.trim()}
            >
              Continue
            </button>
            {duplicate && (
              <p className="col-span-2 text-sm text-warning">
                This period already exists.
              </p>
            )}
          </form>
        )}
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            ref={search}
            type="search"
            aria-label="Find a period"
            placeholder="Find a period"
            className={cn(
              input,
              "pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden",
            )}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute inset-y-0 right-0 grid min-w-11 place-items-center rounded-xl text-zinc-400 focus-visible:outline-2 focus-visible:outline-success"
              onClick={() => {
                setQuery("");
                search.current?.focus();
              }}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {lockStatus === "error" && (
        <button
          type="button"
          className={cn(secondary, "text-warning")}
          onClick={onRetryLocks}
        >
          Retry loading period locks
        </button>
      )}

      <section aria-label="Periods">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-2 px-1">
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
              Periods
            </h2>
            <span role="status" className="text-xs tabular-nums text-zinc-400">
              {query.trim()
                ? `${shown.length} of ${ordered.length}`
                : ordered.length}
            </span>
          </div>
          {renderDownload(drafts.size > 0)}
        </div>
        {shown.length ? (
          <ul className="space-y-2">
            {shown.map((period, index) => {
              const descriptionId = `${periodListId}-${index}`;
              const saved = data[period];
              const draft = drafts.get(period);
              const value =
                primaryField &&
                aggregateSourceValues(
                  primaryField,
                  areaIds,
                  (draft ?? saved)?.source_data,
                ).value;
              return (
                <li key={period}>
                  <button
                    type="button"
                    aria-label={`Open period ${period}`}
                    aria-describedby={descriptionId}
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      navigation.openPeriod(period);
                    }}
                    className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-success active:border-success/40 active:bg-zinc-800"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success/10 text-success">
                      <CalendarDays className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold text-zinc-100 [overflow-wrap:anywhere]">
                        {period}
                      </span>
                      <span
                        id={descriptionId}
                        className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400"
                      >
                        {draft && (
                          <span className="font-medium text-zinc-300">
                            Unsaved
                          </span>
                        )}
                        {lockedPeriods.has(period) && (
                          <span className="inline-flex items-center gap-1 text-zinc-300">
                            <Lock className="size-3" aria-hidden="true" />{" "}
                            Locked
                          </span>
                        )}
                        {primaryField && value != null ? (
                          <span className="min-w-0 break-words tabular-nums [overflow-wrap:anywhere]">
                            {primaryField.name} ·{" "}
                            {formatCalcValue(
                              value,
                              undefined,
                              primaryField.unit,
                            )}
                          </span>
                        ) : saved?.notes ? (
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare
                              className="size-3"
                              aria-hidden="true"
                            />{" "}
                            Has notes
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-zinc-400"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-5 text-center">
            <p className="font-medium text-zinc-200">
              {query.trim() ? "No matching periods" : "No periods yet"}
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              {query.trim()
                ? "Try another period name."
                : "Add a period to start recording your harvest."}
            </p>
          </div>
        )}
      </section>

      {selected && (periods.includes(selected) || selectedDraft) && (
        <PeriodReader
          key={selected}
          period={selected}
          crop={crop}
          areas={areas}
          saved={data[selected]}
          draft={selectedDraft}
          lockStatus={lockStatus}
          changingLock={changingLock}
          locked={lockedPeriods.has(selected)}
          saving={saving}
          recordsError={recordsError}
          orderSaving={orderSaving}
          canMoveUp={
            periods.includes(selected) &&
            periods.indexOf(selected) < periods.length - 1
          }
          canMoveDown={periods.indexOf(selected) > 0}
          onClose={navigation.closePeriod}
          onDraft={(draft) => updateDraft(selected, draft)}
          onSave={async (draft) => {
            const saved = await onSave(selected, {
              ...draft,
              _id: data[selected]?._id ?? draft._id,
            });
            if (saved) updateDraft(selected);
            return saved;
          }}
          onDelete={() =>
            onDelete(selected, () => {
              updateDraft(selected);
              if (
                new URLSearchParams(window.location.search).get("period") ===
                selected
              ) {
                addButton.current?.focus();
                navigation.closePeriod();
              }
            })
          }
          onLock={() => onLock(selected)}
          onMove={(direction) => movePeriod(selected, direction)}
          calculate={calculate}
        />
      )}
    </>
  );
}

function PeriodReader({
  period,
  crop,
  areas,
  saved,
  draft,
  lockStatus,
  changingLock,
  locked,
  saving,
  recordsError,
  orderSaving,
  canMoveUp,
  canMoveDown,
  onClose,
  onDraft,
  onSave,
  onDelete,
  onLock,
  onMove,
  calculate,
}: {
  period: string;
  crop: CropConfig;
  areas: AreaDef[];
  saved?: PeriodData;
  draft?: PeriodData;
  lockStatus: Props["lockStatus"];
  changingLock: boolean;
  locked: boolean;
  saving: boolean;
  recordsError?: string | null;
  orderSaving?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onClose: () => void;
  onDraft: (draft?: PeriodData) => void;
  onSave: (draft: PeriodData) => Promise<boolean>;
  onDelete: () => void;
  onLock: () => void;
  onMove: (direction: -1 | 1) => void;
  calculate: Props["calculate"];
}) {
  const title = useId();
  const actionsId = useId();
  const back = useRef<HTMLButtonElement>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const viewportStyles = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const syncViewport = () => {
      const style = viewportStyles.current?.style;
      if (!style) return;
      if (viewport.scale !== 1) {
        style.removeProperty("--crop-reader-height");
        style.removeProperty("--crop-reader-top");
        return;
      }
      style.setProperty("--crop-reader-height", `${viewport.height}px`);
      style.setProperty("--crop-reader-top", `${viewport.offsetTop}px`);
    };
    syncViewport();
    viewport.addEventListener("resize", syncViewport);
    viewport.addEventListener("scroll", syncViewport);
    return () => {
      viewport.removeEventListener("resize", syncViewport);
      viewport.removeEventListener("scroll", syncViewport);
    };
  }, []);

  const current = draft ?? saved ?? emptyPeriod();
  const editing = Boolean(draft) && !locked;
  const busy = saving || changingLock;
  const results = calculate(current);
  const areaIds = areas.map(({ id }) => id);

  return createPortal(
    <div ref={viewportStyles}>
      <Dialog
        isOpen
        aria-labelledby={title}
        initialFocusRef={back}
        onClose={onClose}
        containerClassName="z-[90] top-[var(--crop-reader-top,0px)] items-start p-0 [padding-top:0px] [padding-right:0px] [padding-bottom:0px] [padding-left:0px]"
        className="flex h-[var(--crop-reader-height,100dvh)] max-w-none flex-col rounded-none border-0"
      >
        <header className="shrink-0 border-b border-zinc-800 bg-zinc-950 [padding-top:env(safe-area-inset-top)] [padding-left:env(safe-area-inset-left)] [padding-right:env(safe-area-inset-right)]">
          <div className="mx-auto flex max-w-xl items-center gap-2 px-3 py-3">
            <button
              ref={back}
              type="button"
              aria-label="Back to periods"
              onClick={onClose}
              className={cn(secondary, "min-w-11 shrink-0 px-0")}
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-zinc-400">
                {crop.name}
              </p>
              <h2
                id={title}
                className="break-words text-xl font-semibold tracking-tight text-zinc-50 [overflow-wrap:anywhere]"
              >
                {period}
              </h2>
            </div>
            {saved?._id && (
              <button
                type="button"
                aria-label="Period actions"
                aria-expanded={actionsOpen}
                aria-controls={actionsId}
                onClick={() => setActionsOpen(!actionsOpen)}
                className={cn(secondary, "min-w-11 shrink-0 px-0")}
              >
                <Ellipsis className="size-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [padding-left:env(safe-area-inset-left)] [padding-right:env(safe-area-inset-right)]">
          <div className="mx-auto max-w-xl space-y-3 px-4 py-4">
            {actionsOpen && (
              <div
                id={actionsId}
                className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-2"
              >
                <button
                  type="button"
                  className={cn(secondary, "col-span-2 justify-start")}
                  disabled={
                    busy || lockStatus !== "ready" || (!locked && editing)
                  }
                  onClick={onLock}
                >
                  {locked ? (
                    <LockOpen className="size-4" aria-hidden="true" />
                  ) : (
                    <Lock className="size-4" aria-hidden="true" />
                  )}{" "}
                  {locked ? "Unlock period" : "Lock period"}
                </button>
                <button
                  type="button"
                  className={secondary}
                  disabled={!canMoveUp || busy || orderSaving}
                  onClick={() => onMove(1)}
                >
                  <ArrowUp className="size-4 shrink-0" aria-hidden="true" />{" "}
                  Move up
                </button>
                <button
                  type="button"
                  className={secondary}
                  disabled={!canMoveDown || busy || orderSaving}
                  onClick={() => onMove(-1)}
                >
                  <ArrowDown className="size-4 shrink-0" aria-hidden="true" />{" "}
                  Move down
                </button>
                <button
                  type="button"
                  className={cn(
                    secondary,
                    "col-span-2 justify-start text-danger",
                  )}
                  disabled={
                    locked ||
                    busy ||
                    Boolean(recordsError) ||
                    lockStatus !== "ready"
                  }
                  onClick={onDelete}
                >
                  <Trash2 className="size-4" aria-hidden="true" /> Delete period
                </button>
              </div>
            )}
            {recordsError && (
              <p
                role="alert"
                className="rounded-xl border border-danger/25 p-3 text-sm text-zinc-200"
              >
                Records could not be reloaded. Return to Periods and retry.
              </p>
            )}
            {locked && (
              <p className="flex items-center gap-2 rounded-xl border border-warning/25 bg-warning/10 px-3 py-2 text-sm text-zinc-200">
                <Lock className="size-4 text-warning" aria-hidden="true" />{" "}
                Locked · read only
              </p>
            )}

            {crop.summaryFields.length > 0 && (
              <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                <h3 className="mb-1 font-semibold text-zinc-100">
                  Period inputs
                </h3>
                {crop.summaryFields.map((field) => (
                  <MetricRow
                    key={field.id}
                    field={field}
                    value={current.summary_data[field.id]}
                    onChange={
                      editing
                        ? (value) =>
                            onDraft({
                              ...current,
                              summary_data: {
                                ...current.summary_data,
                                [field.id]: value === "" ? "" : Number(value),
                              },
                            })
                        : undefined
                    }
                    disabled={busy}
                  />
                ))}
              </section>
            )}

            {areas.length > 0 && crop.sourceFields.length > 0 && (
              <section aria-label="Per-area records" className="space-y-2">
                <h3 className="px-1 text-sm font-semibold text-zinc-300">
                  Areas
                </h3>
                {areas.map((area, index) => (
                  <details
                    key={area.id}
                    open={index === 0}
                    className="group rounded-2xl border border-zinc-800 bg-zinc-900"
                  >
                    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-2 font-semibold text-zinc-100 focus-visible:outline-2 focus-visible:outline-success [&::-webkit-details-marker]:hidden">
                      <MapPin
                        className="size-4 shrink-0 text-success"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                        {area.name}
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-zinc-400 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="border-t border-zinc-800 px-4 pb-2">
                      {crop.sourceFields.map((field) => (
                        <MetricRow
                          key={field.id}
                          field={field}
                          value={current.source_data[area.id]?.[field.id]}
                          onChange={
                            editing
                              ? (value) =>
                                  onDraft(
                                    withSourceValue(
                                      current,
                                      area.id,
                                      field,
                                      value,
                                    ),
                                  )
                              : undefined
                          }
                          disabled={busy}
                        />
                      ))}
                    </div>
                  </details>
                ))}
              </section>
            )}

            {(crop.sourceFields.length > 0 ||
              crop.calculatedFields.length > 0) && (
              <section className="rounded-2xl border border-success/20 bg-success/5 p-4">
                <h3 className="mb-1 font-semibold text-zinc-100">
                  Totals and calculations
                </h3>
                {crop.sourceFields.map((field) => {
                  const value = aggregateSourceValues(
                    field,
                    areaIds,
                    current.source_data,
                  ).value;
                  return (
                    <MetricRow
                      key={`source-${field.id}`}
                      field={{
                        ...field,
                        name: `${usesAverage(field) ? "Average" : "Total"} ${field.name}`,
                      }}
                      value={value ?? (usesAverage(field) ? undefined : 0)}
                    />
                  );
                })}
                {crop.calculatedFields.map((field) => (
                  <MetricRow
                    key={`calc-${field.id}`}
                    field={field}
                    value={results[field.id]}
                    format={field.format}
                  />
                ))}
              </section>
            )}

            <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
              {editing ? (
                <label className="grid gap-2 font-semibold text-zinc-100">
                  Notes
                  <textarea
                    value={current.notes ?? ""}
                    onChange={(event) =>
                      onDraft({ ...current, notes: event.target.value })
                    }
                    disabled={busy}
                    maxLength={2000}
                    rows={3}
                    className={cn(input, "resize-y py-2 font-normal")}
                  />
                </label>
              ) : (
                <>
                  <h3 className="font-semibold text-zinc-100">Notes</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300 [overflow-wrap:anywhere]">
                    {current.notes || "No notes recorded."}
                  </p>
                </>
              )}
            </section>
          </div>
        </div>

        <footer className="shrink-0 border-t border-zinc-800 bg-zinc-950 [padding-bottom:env(safe-area-inset-bottom)] [padding-left:env(safe-area-inset-left)] [padding-right:env(safe-area-inset-right)]">
          <div className="mx-auto flex max-w-xl gap-2 px-4 py-3">
            {draft && editing ? (
              <>
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={() => {
                    onDraft();
                    if (!saved?._id) onClose();
                    else back.current?.focus();
                  }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  className={cn(primary, "flex-1")}
                  disabled={
                    busy || Boolean(recordsError) || lockStatus !== "ready"
                  }
                  onClick={async () => {
                    if (await onSave(draft)) back.current?.focus();
                  }}
                >
                  <Save className="size-4" aria-hidden="true" />{" "}
                  {saving ? "Saving…" : "Save period"}
                </button>
              </>
            ) : locked ? (
              <button
                type="button"
                className={cn(secondary, "w-full")}
                onClick={onClose}
              >
                Done
              </button>
            ) : (
              <button
                type="button"
                className={cn(primary, "w-full")}
                disabled={busy || lockStatus !== "ready"}
                onClick={() => {
                  onDraft(current);
                  back.current?.focus();
                }}
              >
                <Pencil className="size-4" aria-hidden="true" /> Edit period
              </button>
            )}
          </div>
        </footer>
      </Dialog>
    </div>,
    document.body,
  );
}

function MetricRow({
  field,
  value,
  format,
  disabled,
  onChange,
}: {
  field: Pick<FieldDef, "name" | "unit">;
  value?: number | string;
  format?: string;
  disabled?: boolean;
  onChange?: (value: string) => void;
}) {
  const displayValue =
    value === undefined || value === ""
      ? "—"
      : format
        ? formatCalcValue(Number(value), format)
        : formatNum(Number(value));

  return (
    <label className="flex min-h-11 items-center justify-between gap-3 border-b border-zinc-800/70 py-2 text-sm last:border-b-0">
      <span className="min-w-0 break-words text-zinc-300 [overflow-wrap:anywhere]">
        {field.name}
        {field.unit && (
          <span className="ml-1 text-xs text-zinc-400">({field.unit})</span>
        )}
      </span>
      {onChange ? (
        <input
          type="number"
          inputMode="decimal"
          step="any"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className={cn(input, "w-24 shrink-0 text-right tabular-nums")}
        />
      ) : (
        <span className="min-w-0 break-all text-right font-semibold tabular-nums text-zinc-100">
          {displayValue}
        </span>
      )}
    </label>
  );
}
