"use client";

import { useRef, type ReactNode } from "react";
import {
  CalendarDays,
  ChevronDown,
  MapPin,
  Pencil,
  Plus,
  Sprout,
  Trash2,
  Variable,
  type LucideIcon,
} from "lucide-react";
import type { CropConfig, ModuleSettings } from "../AdminView";
import { CropIcon } from "./CropArtwork";

function FieldLine({
  icon: Icon,
  title,
  values,
}: {
  icon: LucideIcon;
  title: string;
  values: string[];
}) {
  if (!values.length) return null;
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-2 text-sm sm:grid-cols-[7rem_1fr]">
      <dt className="flex items-start gap-2 text-zinc-400">
        <Icon className="mt-0.5 size-4 shrink-0" />
        {title}
      </dt>
      <dd className="font-medium text-zinc-200">{values.join(" · ")}</dd>
    </div>
  );
}

function CropCard({
  crop,
  edit,
  remove,
}: {
  crop: CropConfig;
  edit: () => void;
  remove?: () => void;
}) {
  const fields = (values: CropConfig["summaryFields"]) =>
    values.map(
      (f) =>
        f.name +
        (f.unit ? " (" + f.unit + ")" : "") +
        (f.type === "text" ? " · text" : ""),
    );
  const formulas = crop.calculatedFields;
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-sm">
      <div className="flex items-center gap-3 bg-linear-to-r from-success/12 via-success/5 to-transparent p-3 sm:gap-4 sm:px-5 sm:py-4">
        <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-zinc-900/80 sm:size-16 [&>*]:w-11! sm:[&>*]:w-14!">
          <CropIcon name={crop.name} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold tracking-tight text-zinc-50 sm:text-xl">
            {crop.name}
          </h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-300">
            <span className="capitalize">{crop.scheduleType}</span>
            <span aria-hidden="true">·</span>
            <code>{crop.id}</code>
          </div>
        </div>
        <button
          type="button"
          onClick={edit}
          aria-label={`Edit ${crop.name}`}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm font-semibold text-zinc-100 hover:border-success hover:bg-success/10"
        >
          <Pencil className="size-4" />
          Edit fields
        </button>
      </div>
      <dl className="space-y-3 p-4 sm:px-5">
        <FieldLine
          icon={MapPin}
          title="Per area"
          values={fields(crop.sourceFields)}
        />
        <FieldLine
          icon={CalendarDays}
          title="Per period"
          values={fields(crop.summaryFields)}
        />
        <FieldLine
          icon={Variable}
          title="Constants"
          values={(crop.constants ?? []).map((c) => c.name + " = " + c.value)}
        />
        {!crop.sourceFields.length &&
          !crop.summaryFields.length &&
          !crop.constants?.length && (
            <div className="text-sm text-zinc-400">
              Choose Edit fields to add harvest inputs.
            </div>
          )}
      </dl>
      <details className="group mx-4 border-t border-zinc-800 sm:mx-5">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-medium text-zinc-200 hover:text-success [&::-webkit-details-marker]:hidden">
          <span
            className="font-serif text-lg italic text-success"
            aria-hidden="true"
          >
            ƒx
          </span>
          {formulas.length} {formulas.length === 1 ? "formula" : "formulas"}{" "}
          &amp; details
          <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-2 pb-3">
          {formulas.map((f) => (
            <div
              key={f.id}
              className="rounded-xl bg-zinc-950 p-3 text-sm text-zinc-200"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <strong className="font-medium">{f.name}</strong>
                <span className="text-xs text-zinc-400">
                  {[f.format, f.unit].filter(Boolean).join(" · ")}
                </span>
              </div>
              <code className="mt-1 block text-xs leading-5 text-zinc-300">
                {f.formula}
              </code>
            </div>
          ))}
          <p className="text-xs leading-5 text-zinc-400">
            Primary yield ·{" "}
            {crop.sourceFields.find(
              (f) => f.id === crop.analyticsConfig?.yieldFieldId,
            )?.name ??
              crop.sourceFields[0]?.name ??
              "Unset"}
            <br />
            Income ·{" "}
            {crop.calculatedFields.find(
              (f) => f.id === crop.analyticsConfig?.revenueFieldId,
            )?.name ??
              formulas.find((f) => f.format === "currency")?.name ??
              "Unset"}
          </p>
          {remove && (
            <button
              onClick={remove}
              className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-danger hover:bg-danger/10"
            >
              <Trash2 className="size-4" />
              Delete {crop.name}
            </button>
          )}
        </div>
      </details>
    </section>
  );
}

export function CropLibrary({
  settings,
  onAdd,
  onEdit,
  onDelete,
  onArea,
  onDeleteArea,
  areaForm,
}: {
  settings: ModuleSettings;
  onAdd: () => void;
  onEdit: (crop: CropConfig) => void;
  onDelete?: (id: string) => void;
  onArea: () => void;
  onDeleteArea?: (id: string) => void;
  areaForm?: ReactNode;
}) {
  const areas = useRef<HTMLElement>(null);
  return (
    <div className="@container [overflow-wrap:anywhere]">
      <div className="grid items-start gap-4 @2xl:grid-cols-[1.9fr_minmax(17rem,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1 py-1">
            <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-zinc-50">
              Crops{" "}
              <span className="rounded-lg bg-zinc-800 px-2 py-1 text-xs text-zinc-300">
                {settings.crops.length}
              </span>
            </h2>
            <div className="flex items-center gap-2">
              <button
                className="flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm text-zinc-200 hover:bg-zinc-800 @2xl:hidden"
                onClick={() => areas.current?.focus()}
              >
                <MapPin className="size-4" />
                Areas
              </button>
              <button
                onClick={onAdd}
                aria-label="Create new crop type"
                className="flex min-h-11 items-center gap-1.5 rounded-xl bg-zinc-50 px-3 text-sm font-semibold text-zinc-950 hover:opacity-85"
              >
                <Plus className="size-4" />
                Add crop
              </button>
            </div>
          </div>
          {settings.crops.map((c) => (
            <CropCard
              key={c.id}
              crop={c}
              edit={() => onEdit(c)}
              remove={onDelete ? () => onDelete(c.id) : undefined}
            />
          ))}
          {!settings.crops.length && (
            <div className="rounded-2xl border border-dashed border-zinc-700 p-8 text-center text-sm text-zinc-300">
              <Sprout className="mx-auto mb-3 size-9 text-success" />
              Add your first crop to set up a harvest sheet.
            </div>
          )}
        </div>
        <section
          tabIndex={-1}
          ref={areas}
          className="min-w-0 scroll-mt-20 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-sm focus:outline-success"
        >
          <div className="relative isolate overflow-hidden bg-success/8 p-4 sm:p-5">
            <svg
              viewBox="0 0 174 130"
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -top-2 -z-10 h-36 w-auto text-success/25"
              fill="none"
              stroke="currentColor"
            >
              {Array.from({ length: 15 }, (_, i) => (
                <path
                  key={i}
                  transform={`translate(${i * 7} ${-i * 3})`}
                  d="M8 -20 Q-4 24 55 38 C132 55 15 105 93 164"
                />
              ))}
            </svg>
            <MapPin className="mb-3 size-6 text-success" />
            <h2 className="text-lg font-semibold tracking-tight text-zinc-50">
              Growing areas
            </h2>
            <p className="mt-1 text-sm text-zinc-300">
              Shared across all crops
            </p>
          </div>
          <ul className="divide-y divide-zinc-800 px-4">
            {settings.sources.map((src, i) => (
              <li key={src.id} className="flex items-center gap-3 py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-zinc-950 font-mono text-xs text-zinc-400">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-zinc-100">
                    {src.name}
                  </p>
                  <code className="text-xs text-zinc-400">{src.id}</code>
                </div>
                {onDeleteArea && (
                  <button
                    aria-label={`Delete ${src.name}`}
                    onClick={() => onDeleteArea(src.id)}
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="p-4">
            {areaForm || (
              <button
                onClick={onArea}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 text-sm font-semibold text-zinc-200 hover:bg-success/10"
              >
                <Plus className="size-4" />
                {onDeleteArea ? "Add area" : "Manage areas"}
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
