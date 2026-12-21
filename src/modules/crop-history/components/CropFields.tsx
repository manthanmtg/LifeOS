"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  CalendarDays,
  Hash,
  IndianRupee,
  Percent,
  Type,
  Weight,
  Calculator,
  ChevronDown,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Variable,
} from "lucide-react";
import { confirmDiscard } from "@/hooks/useUnsavedChanges";
import { cn } from "@/lib/utils";
import type {
  CalcFieldDef,
  ConstantDef,
  CropConfig,
  FieldDef,
  SourceFieldDef,
} from "../AdminView";
import { CropCover, CropIcon } from "./CropArtwork";
import { FormulaBuilder } from "./SettingsFieldHelpers";

const sections = [
  {
    key: "sourceFields",
    title: "Per-area fields",
    icon: MapPin,
    hint: "Enter a value for each plot.",
  },
  {
    key: "summaryFields",
    title: "Period fields",
    icon: CalendarDays,
    hint: "Enter once for all plots each period.",
  },
  {
    key: "constants",
    title: "Constants",
    icon: Variable,
    hint: "Reuse fixed values in formulas.",
  },
  {
    key: "calculatedFields",
    title: "Calculated fields",
    icon: Calculator,
    hint: "Build formulas from your fields and constants. Later formulas can use earlier results.",
  },
] as const;

export type FieldEditorTarget = {
  key: (typeof sections)[number]["key"];
  index: number;
  focusValue?: boolean;
};
type Format = CalcFieldDef["format"];
const input =
  "mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100 focus:border-accent";
const action =
  "grid size-11 shrink-0 place-items-center rounded-lg text-zinc-400 disabled:opacity-40";

function FormatOptions() {
  return (
    <>
      <option value="number">Number</option>
      <option value="percentage">Percentage</option>
      <option value="currency">Currency (₹)</option>
    </>
  );
}

// A literal % unit would still display as a percentage in charts after switching to Number.
function unitForFormat(unit: string | undefined, format: Format) {
  if (
    (unit === "%" && format !== "percentage") ||
    (unit === "₹" && format !== "currency")
  )
    return undefined;
  return unit;
}

function replaceAt<T>(items: T[], index: number, item: T) {
  const next = [...items];
  next[index] = item;
  return next;
}

function FieldEditor({
  crop,
  target,
  onSave,
  onCancel,
  onDirtyChange,
}: {
  onDirtyChange: (dirty: boolean) => void;
  crop: CropConfig;
  target: FieldEditorTarget;
  onSave: (crop: CropConfig) => void;
  onCancel: () => void;
}) {
  const { key, index } = target;
  const original = crop[key]?.[index];
  const constant = key === "constants";
  const calculated = key === "calculatedFields";
  const initial = {
    name: original?.name ?? "",
    unit: original && "unit" in original ? (original.unit ?? "") : "",
    type: original && "type" in original ? original.type : ("number" as const),
    format:
      original && "format" in original ? original.format : ("number" as const),
    formula: original && "formula" in original ? original.formula : "",
    value: original && "value" in original ? String(original.value) : "",
  };
  const [name, setName] = useState(initial.name);
  const [unit, setUnit] = useState(initial.unit);
  const [type, setType] = useState<FieldDef["type"]>(initial.type);
  const [format, setFormat] = useState<Format>(initial.format);
  const [formula, setFormula] = useState(initial.formula);
  const [value, setValue] = useState(initial.value);
  const form = useRef<HTMLFormElement>(null);
  const valueInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (target.focusValue && valueInput.current) {
      valueInput.current.focus({ preventScroll: true });
      valueInput.current.select();
    } else {
      form.current?.focus({ preventScroll: true });
    }
    form.current?.scrollIntoView?.({ block: "nearest" });
  }, [target.focusValue]);

  const label = name.trim();
  const id =
    original?.id ??
    (constant ? label : label.toLowerCase().replace(/[^a-z0-9]/g, "_"));
  const duplicate =
    !original && !!id && crop[key]?.some((item) => item.id === id);
  const changed =
    label !== initial.name.trim() ||
    unit.trim() !== initial.unit.trim() ||
    type !== initial.type ||
    formula.trim() !== initial.formula.trim() ||
    format !== initial.format ||
    (initial.value
      ? !value || Number(value) !== Number(initial.value)
      : Boolean(value));
  useEffect(() => {
    onDirtyChange(changed);
  }, [changed, onDirtyChange]);
  const cancel = () => {
    if (!changed || confirmDiscard()) onCancel();
  };
  const valid =
    changed &&
    label &&
    !duplicate &&
    (!calculated || formula.trim()) &&
    (!constant || (value.trim() && Number.isFinite(Number(value))));
  const noun = constant ? "constant" : "field";
  function save() {
    if (!valid) return;
    const base = { id, name: label };
    if (key === "constants") {
      onSave({
        ...crop,
        constants: replaceAt(crop.constants ?? [], index, {
          ...crop.constants?.[index],
          ...base,
          value: Number(value),
        }),
      });
    } else if (key === "calculatedFields") {
      onSave({
        ...crop,
        calculatedFields: replaceAt(crop.calculatedFields, index, {
          ...crop.calculatedFields[index],
          ...base,
          formula: formula.trim(),
          format,
          unit: unit.trim() || undefined,
        }),
      });
    } else {
      const field = {
        ...crop[key][index],
        ...base,
        type,
        unit: unit.trim() || undefined,
      };
      onSave({ ...crop, [key]: replaceAt(crop[key], index, field) });
    }
  }

  return (
    <form
      ref={form}
      tabIndex={-1}
      aria-label={original ? `Edit ${original.name}` : `Add ${noun}`}
      id="crop-field-editor"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") cancel();
      }}
      className="outline-none min-w-0 scroll-mt-20 scroll-mb-40 space-y-3 rounded-xl border border-accent/40 bg-accent/5 p-3 sm:p-4"
    >
      <div
        className={cn(
          "grid grid-cols-2 gap-3 text-xs font-medium text-zinc-300",
          constant
            ? "@md:grid-cols-[1fr_10rem]"
            : "@lg:grid-cols-[minmax(0,1fr)_10rem_7rem]",
        )}
      >
        <label
          className={cn(
            "col-span-2 min-w-0",
            constant ? "@md:col-span-1" : "@lg:col-span-1",
          )}
        >
          {constant ? "Constant name" : "Field name"}
          <input
            className={input}
            value={name}
            onChange={(e) =>
              setName(
                constant && !original
                  ? e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_")
                  : e.target.value,
              )
            }
            placeholder={
              constant
                ? "BAG_SIZE"
                : calculated
                  ? "Average OT"
                  : key === "sourceFields"
                    ? "Undried"
                    : "Average price"
            }
          />
        </label>
        {constant ? (
          <label className="col-span-2 min-w-0 @md:col-span-1">
            Value
            <input
              ref={valueInput}
              className={input}
              type="number"
              step="any"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="120"
            />
          </label>
        ) : (
          <>
            {calculated ? (
              <label className="min-w-0">
                Display as
                <select
                  className={input}
                  value={format}
                  onChange={(e) => {
                    const next = e.target.value as Format;
                    setFormat(next);
                    setUnit(
                      next === initial.format &&
                        !unit &&
                        (initial.unit === "%" || initial.unit === "₹")
                        ? initial.unit
                        : (unitForFormat(unit.trim(), next) ?? ""),
                    );
                  }}
                >
                  <FormatOptions />
                </select>
              </label>
            ) : (
              <label className="min-w-0">
                Field type
                <select
                  className={input}
                  value={type}
                  onChange={(e) => setType(e.target.value as FieldDef["type"])}
                >
                  <option value="number">Number</option>
                  <option value="text">Text</option>
                </select>
              </label>
            )}
            <label className="min-w-0">
              Unit
              <input
                className={input}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="kg, %"
              />
            </label>
          </>
        )}
      </div>
      {duplicate && (
        <p role="alert" className="text-xs text-danger">
          That {noun} ID is already in use. Choose another name.
        </p>
      )}
      {original && (
        <p className="text-xs text-zinc-400 [overflow-wrap:anywhere]">
          The ID <code className="text-zinc-200">{original.id}</code> stays the
          same when you rename this {noun}.
        </p>
      )}
      {calculated && (
        <FormulaBuilder
          formula={formula}
          onFormulaChange={setFormula}
          sourceFields={crop.sourceFields}
          summaryFields={crop.summaryFields}
          calculatedFields={crop.calculatedFields.slice(0, index)}
          constants={crop.constants}
        />
      )}
      <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-zinc-800 bg-zinc-900/95 p-1.5 text-sm font-medium shadow-sm backdrop-blur lg:bottom-2">
        <button
          type="button"
          onClick={cancel}
          className="min-h-11 rounded-lg px-3 text-zinc-300 hover:bg-zinc-800"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!valid}
          className="min-h-11 rounded-lg bg-zinc-50 px-4 text-zinc-950 disabled:opacity-40"
        >
          {original ? "Save" : "Add"} {noun}
        </button>
      </div>
    </form>
  );
}

function SectionHeading({
  section,
  count,
  cropName,
}: {
  section: (typeof sections)[number];
  count: number;
  cropName: string;
}) {
  const { title, hint, icon: Icon } = section;
  const perArea = section.key === "sourceFields";
  const constant = section.key === "constants";
  return section.key !== "calculatedFields" ? (
    <header
      className={cn(
        "relative overflow-hidden rounded-t-2xl border-b border-zinc-800 px-4 py-4 @sm:px-5",
        constant ? "bg-warning/7" : perArea ? "bg-success/7" : "bg-accent/6",
      )}
    >
      <div
        className="pointer-events-none absolute inset-y-0 right-0 w-[30%] max-w-48"
        aria-hidden="true"
      >
        {perArea || constant ? (
          <div className="absolute -inset-x-1/4 inset-y-0 [&>div]:inset-0!">
            <CropCover name={cropName} />
          </div>
        ) : (
          <div className="absolute inset-0 grid place-items-center [&>span]:w-16! [&>svg]:size-10">
            <CropIcon name={cropName} />
          </div>
        )}
      </div>
      <div className="relative w-[76%]">
        <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold tracking-tight text-zinc-100">
          <Icon
            aria-hidden="true"
            className={cn(
              "size-5",
              constant
                ? "text-warning"
                : perArea
                  ? "text-success"
                  : "text-accent",
            )}
          />
          {title}
          <span className="rounded-md bg-zinc-900/90 px-1.5 text-xs font-medium tabular-nums text-zinc-300">
            {count}
          </span>
        </h3>
        <p className="mt-1 text-[13px] text-zinc-300">{hint}</p>
      </div>
    </header>
  ) : (
    <>
      <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
        <Icon className="size-5 text-success" />
        {title}
      </h3>
      <p className="mb-3 mt-1 text-sm text-zinc-400">{hint}</p>
    </>
  );
}

function ConstantInfo({
  field,
  formulas,
}: {
  field: ConstantDef;
  formulas: CalcFieldDef[];
}) {
  // Match whole identifiers so BAG does not also match BAG_SIZE.
  const references = formulas
    .filter(({ formula }) => formula.split(/\W+/).includes(field.id))
    .map(({ name }) => name);
  return (
    <div className="col-span-2 flex min-w-0 items-center gap-3 @sm:col-span-1">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning/10 text-warning">
        <Variable aria-hidden="true" className="size-[18px]" />
      </span>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="text-sm font-semibold text-zinc-100">{field.name}</p>
        <p className="mt-0.5 text-xs leading-5 text-zinc-400">
          {field.id !== field.name && (
            <>
              <code>{field.id}</code> ·{" "}
            </>
          )}
          {references.length
            ? "Used in " + references.join(", ")
            : "No formulas use this yet"}
        </p>
      </div>
    </div>
  );
}

function InputFieldInfo({ field }: { field: FieldDef }) {
  const Icon =
    field.type === "text"
      ? Type
      : field.unit?.includes("₹")
        ? IndianRupee
        : field.unit === "%"
          ? Percent
          : /^(kg|g|lb|t|tonnes?)$/i.test(field.unit ?? "")
            ? Weight
            : Hash;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-800/70 text-zinc-300">
        <Icon aria-hidden="true" className="size-[18px]" />
      </span>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="text-sm font-semibold text-zinc-100">{field.name}</p>
        <p className="mt-0.5 text-xs text-zinc-400">
          {field.type === "text" ? "Text" : "Number"}
          {field.unit && (
            <>
              {" "}
              <span className="mx-1" aria-hidden="true">
                ·
              </span>{" "}
              {field.unit}
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function FormatBadge({
  field,
  disabled,
  onChange,
}: {
  field: CalcFieldDef;
  disabled: boolean;
  onChange: (field: CalcFieldDef) => void;
}) {
  return (
    <div
      className={cn(
        "relative inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium lg:min-h-9",
        field.format === "percentage"
          ? "bg-warning/10 text-warning"
          : field.format === "currency"
            ? "bg-success/10 text-success"
            : "bg-accent/10 text-accent",
        "focus-within:ring-2 focus-within:ring-accent",
      )}
    >
      {field.format === "percentage"
        ? "Percentage"
        : field.format === "currency"
          ? "Currency (₹)"
          : "Number"}
      <ChevronDown className="size-4" />
      <select
        aria-label={`Display format for ${field.name}`}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        disabled={disabled}
        value={field.format ?? "number"}
        onChange={(e) => {
          const format = e.target.value as Format;
          onChange({
            ...field,
            format,
            unit: unitForFormat(field.unit, format),
          });
        }}
      >
        <FormatOptions />
      </select>
    </div>
  );
}

function TotalsControl({
  field,
  disabled,
  onChange,
}: {
  field: SourceFieldDef;
  disabled: boolean;
  onChange: (mode: "sum" | "average") => void;
}) {
  const group = useId();
  return (
    <div
      role="radiogroup"
      aria-label={`Totals calculation for ${field.name}`}
      className="flex flex-wrap items-center justify-between gap-2"
    >
      <span className="text-xs text-zinc-400 @sm:hidden @lg:inline">
        Totals
      </span>
      <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-0.5">
        {(["sum", "average"] as const).map((mode) => (
          <label key={mode} className="relative cursor-pointer">
            <input
              type="radio"
              name={group}
              checked={(field.totalsAggregation ?? "sum") === mode}
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
              disabled={disabled}
              onChange={() => onChange(mode)}
            />
            <span className="flex min-h-11 min-w-14 items-center justify-center rounded-[9px] border border-transparent px-3 text-xs font-medium text-zinc-400 transition-colors peer-checked:border-success/40 peer-checked:bg-success/15 peer-checked:font-semibold peer-checked:text-zinc-50 peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-disabled:opacity-50 lg:min-h-9">
              {mode === "sum" ? "Sum" : "Average"}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function CropFields({
  crop,
  onChange,
  editor,
  setEditor,
  onDirtyChange,
}: {
  onDirtyChange: (dirty: boolean) => void;
  crop: CropConfig;
  onChange: (crop: CropConfig) => void;
  editor: FieldEditorTarget | null;
  setEditor: (target: FieldEditorTarget | null) => void;
}) {
  const form = editor && (
    <FieldEditor
      target={editor}
      crop={crop}
      onDirtyChange={onDirtyChange}
      onSave={(next) => {
        onDirtyChange(false);
        onChange(next);
        setEditor(null);
      }}
      onCancel={() => {
        onDirtyChange(false);
        setEditor(null);
      }}
    />
  );
  return (
    <div className="@container">
      <div className="grid gap-3 @4xl:grid-cols-[1.2fr_1fr]">
        {sections.map((section) => {
          const { key, title } = section;
          const constant = key === "constants";
          const inputSection = key !== "calculatedFields";
          const fields = crop[key] ?? [];
          const active = editor?.key === key ? editor.index : null;
          return (
            <section
              key={key}
              aria-label={title}
              className={cn(
                "@container min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900",
                constant && "col-span-full",
                inputSection
                  ? "flex flex-col shadow-sm"
                  : "col-span-full p-4 sm:p-5",
              )}
            >
              <SectionHeading
                section={section}
                count={fields.length}
                cropName={crop.name}
              />
              <div
                className={
                  inputSection
                    ? "flex flex-1 flex-col px-3 pb-3 @sm:px-4 @sm:pb-4"
                    : "space-y-2"
                }
              >
                {fields.map((field, index) => {
                  if (active === index)
                    return (
                      <div
                        key={index}
                        className={inputSection ? "py-3" : undefined}
                      >
                        {form}
                      </div>
                    );
                  const source =
                    key === "sourceFields" ? crop.sourceFields[index] : null;
                  const noun = key === "constants" ? "constant" : "field";
                  return (
                    <div
                      key={index}
                      className={cn(
                        "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 @sm:grid-cols-[minmax(0,1fr)_auto_auto]",
                        inputSection
                          ? "gap-y-2 border-zinc-800 py-3 [&+&]:border-t"
                          : "rounded-xl border border-zinc-800 bg-zinc-950/50 py-1 pl-3 pr-1",
                      )}
                    >
                      {"value" in field ? (
                        <ConstantInfo
                          field={field}
                          formulas={crop.calculatedFields}
                        />
                      ) : "type" in field ? (
                        <InputFieldInfo field={field} />
                      ) : (
                        <div className="min-w-0 py-1.5 [overflow-wrap:anywhere]">
                          <div className="text-sm font-medium text-zinc-100">
                            {field.name}
                            {field.unit && (
                              <span className="ml-1.5 text-xs text-zinc-400">
                                ({field.unit})
                              </span>
                            )}
                          </div>
                          <code className="mt-0.5 block text-xs leading-5 text-zinc-400">
                            {field.formula}
                          </code>
                        </div>
                      )}
                      <div
                        className={cn(
                          "min-w-0 col-start-1 row-start-2 empty:hidden @sm:col-span-1 @sm:col-start-2 @sm:row-start-1",
                          !constant && "col-span-2",
                        )}
                      >
                        {"value" in field && (
                          <button
                            type="button"
                            aria-label={`Edit value for ${field.name}, currently ${field.value}`}
                            onClick={() =>
                              setEditor({ key, index, focusValue: true })
                            }
                            disabled={!!editor}
                            className="inline-flex min-h-11 max-w-full flex-wrap items-center gap-x-2 rounded-xl border border-warning/20 bg-warning/10 px-3 py-1 hover:bg-warning/20 disabled:opacity-50 lg:min-h-9"
                          >
                            <span className="text-xs text-zinc-300">Value</span>
                            <span className="min-w-0 text-sm font-semibold tabular-nums text-zinc-100 [overflow-wrap:anywhere]">
                              {field.value}
                            </span>
                          </button>
                        )}

                        {source?.type === "number" && (
                          <TotalsControl
                            field={source}
                            disabled={!!editor}
                            onChange={(totalsAggregation) =>
                              onChange({
                                ...crop,
                                sourceFields: replaceAt(
                                  crop.sourceFields,
                                  index,
                                  { ...source, totalsAggregation },
                                ),
                              })
                            }
                          />
                        )}
                        {"formula" in field && (
                          <FormatBadge
                            field={field}
                            disabled={!!editor}
                            onChange={(next) =>
                              onChange({
                                ...crop,
                                calculatedFields: replaceAt(
                                  crop.calculatedFields,
                                  index,
                                  next,
                                ),
                              })
                            }
                          />
                        )}
                      </div>
                      <div
                        className={cn(
                          "col-start-2 flex self-start @sm:col-start-3 @sm:row-start-1 @sm:self-center",
                          constant ? "row-start-2" : "row-start-1",
                        )}
                      >
                        <button
                          type="button"
                          aria-label={`Edit ${noun} ${field.name}`}
                          disabled={!!editor}
                          onClick={() => setEditor({ key, index })}
                          className={cn(
                            action,
                            "hover:bg-accent/10 hover:text-accent",
                          )}
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${noun} ${field.name}`}
                          disabled={!!editor}
                          onClick={() =>
                            onChange({
                              ...crop,
                              [key]: fields.filter((_, i) => i !== index),
                            })
                          }
                          className={cn(
                            action,
                            "hover:bg-danger/10 hover:text-danger",
                          )}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div className={inputSection ? "mt-auto pt-2" : undefined}>
                  {active === fields.length ? (
                    form
                  ) : (
                    <button
                      type="button"
                      disabled={!!editor}
                      onClick={() => setEditor({ key, index: fields.length })}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-zinc-700 px-3 text-sm font-medium text-accent hover:border-accent/60 hover:bg-accent/5 disabled:opacity-40",
                        inputSection && "justify-center",
                        constant &&
                          "text-zinc-200 hover:border-warning/60 hover:bg-warning/5",
                        key === "sourceFields" &&
                          "text-success hover:border-success/60 hover:bg-success/5",
                      )}
                    >
                      <Plus className="size-4" />
                      {key === "constants" ? "Add constant" : "Add field"}
                    </button>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
