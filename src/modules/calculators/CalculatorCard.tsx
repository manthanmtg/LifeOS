"use client";

import { useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, ChevronDown, Info, RotateCcw, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { ToolIcon } from "./icons";
import type { CalculatorDefinition, CalculatorMetric } from "./types";

interface CalculatorCardProps {
  definition: CalculatorDefinition;
  categoryLabel: string;
  startExpanded?: boolean;
  onClose?: () => void;
}

function metricToneClass(tone: CalculatorMetric["tone"]) {
  if (tone === "good")
    return "text-[color-mix(in_srgb,var(--series-secondary)_58%,var(--zinc-50))]";
  if (tone === "warn")
    return "text-[color-mix(in_srgb,var(--warning)_54%,var(--zinc-50))]";
  if (tone === "bad")
    return "text-[color-mix(in_srgb,var(--danger)_62%,var(--zinc-50))]";
  return "text-zinc-100";
}

function display(value: string) {
  return value.replace(/\bRs /g, "₹").replaceAll(" | ", " · ");
}

type Field = CalculatorDefinition["inputs"][number];

function CalculatorField({
  input,
  value,
  onChange,
  invalid,
  errorId,
}: {
  input: Field;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  errorId: string;
}) {
  const id = useId();
  const props = {
    id,
    value,
    "aria-invalid": invalid || undefined,
    "aria-describedby":
      [
        input.kind === "number" && input.unit && id + "-unit",
        input.helper && id + "-hint",
        invalid && errorId,
      ]
        .filter(Boolean)
        .join(" ") || undefined,
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => onChange(event.target.value),
  };
  const fieldClass =
    "min-h-11 w-full min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-zinc-100 sm:text-sm";
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-1.5 block text-sm font-medium text-zinc-300"
      >
        {input.label}
      </label>
      {input.kind === "textarea" ? (
        <textarea
          {...props}
          rows={6}
          placeholder={input.placeholder}
          className={cn(fieldClass, "font-mono")}
        />
      ) : input.kind === "select" ? (
        <select {...props} className={fieldClass}>
          {input.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <>
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 pr-3 focus-within:border-accent">
            <input
              {...props}
              type="number"
              min={input.min}
              max={input.max}
              step={input.step}
              className="min-h-11 w-full min-w-0 rounded-xl bg-transparent pl-3 text-base font-semibold text-zinc-50"
            />
            {input.unit && (
              <span
                id={id + "-unit"}
                className="shrink-0 text-sm font-medium text-zinc-400"
              >
                {input.unit.replace("Rs", "₹")}
              </span>
            )}
          </div>
          {input.min !== undefined && input.max !== undefined && (
            <input
              type="range"
              aria-label={`Adjust ${input.label}`}
              min={input.min}
              max={input.max}
              step={input.step}
              value={value || input.min}
              onChange={props.onChange}
              style={{
                background: `linear-gradient(to right, var(--series-secondary) ${Math.min(100, Math.max(0, ((Number(value) - input.min) / (input.max - input.min)) * 100))}%, var(--zinc-800) 0) center / 100% 5px no-repeat`,
              }}
              className="mt-1 block h-8 w-full cursor-pointer appearance-none rounded-md accent-[var(--series-secondary)] [&::-webkit-slider-thumb]:size-[18px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-[var(--series-secondary)] [&::-webkit-slider-thumb]:bg-[var(--surface)] [&::-webkit-slider-thumb]:shadow-sm"
            />
          )}
        </>
      )}
      {input.helper && (
        <span
          id={id + "-hint"}
          className="mt-1 block text-[13px] text-zinc-400"
        >
          {input.helper}
        </span>
      )}
    </div>
  );
}

function CalculatorBody({
  definition,
  categoryLabel,
  startExpanded = false,
  onClose,
}: CalculatorCardProps) {
  const defaults = useMemo(
    () =>
      Object.fromEntries(
        definition.inputs.map((input) => [input.key, input.defaultValue]),
      ),
    [definition],
  );
  const errorId = useId();
  const [isExpanded, setExpanded] = useState(startExpanded);
  const [values, setValues] = useState<Record<string, string>>(defaults);

  const invalid = definition.inputs.find((input) => {
    if (input.kind !== "number") return false;
    const n = Number(values[input.key]);
    return (
      !values[input.key] ||
      !Number.isFinite(n) ||
      (input.min !== undefined && n < input.min) ||
      (input.max !== undefined && n > input.max)
    );
  });

  const result = invalid ? null : definition.compute(values);

  return (
    <>
      <header className="flex shrink-0 items-center gap-3 border-b border-[var(--hairline)] px-4 py-4 sm:px-6">
        <ToolIcon tool={definition} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-zinc-400">{categoryLabel}</p>
          <h2 className="mt-0.5 text-lg font-bold leading-tight tracking-tight sm:text-xl">
            {definition.name}
          </h2>
        </div>
        <button
          type="button"
          className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-300 hover:bg-zinc-800/60"
          aria-label={
            onClose
              ? "Close calculator"
              : `${isExpanded ? "Collapse" : "Expand"} ${definition.name}`
          }
          aria-expanded={onClose ? undefined : isExpanded}
          onClick={onClose ?? (() => setExpanded(!isExpanded))}
        >
          {onClose ? (
            <X className="size-5" />
          ) : (
            <ChevronDown className={cn("size-5", isExpanded && "rotate-180")} />
          )}
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <div
          className={cn(
            "grid items-start gap-5 p-4 tabular-nums [overflow-wrap:anywhere] sm:gap-6 sm:p-6",
            isExpanded && "md:grid-cols-2",
          )}
        >
          {isExpanded && (
            <div className="min-w-0 space-y-4">
              <div className="flex min-h-8 items-center justify-between gap-2">
                <h3 className="font-semibold">Inputs</h3>
                <div className="-my-1.5 flex flex-wrap justify-end gap-3 text-[13px] font-semibold text-zinc-300">
                  {definition.categoryId === "conversion" && (
                    <button
                      type="button"
                      aria-label="Swap units"
                      className="flex min-h-11 items-center gap-1.5 rounded-md hover:text-zinc-50"
                      onClick={() =>
                        setValues({
                          ...values,
                          fromUnit: values.toUnit,
                          toUnit: values.fromUnit,
                        })
                      }
                    >
                      <ArrowLeftRight className="size-4" />
                      Swap
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setValues(defaults)}
                    className="flex min-h-11 items-center gap-1.5 rounded-md hover:text-zinc-50"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset
                  </button>
                </div>
              </div>
              {definition.inputs.map((input) => (
                <CalculatorField
                  key={input.key}
                  input={input}
                  value={values[input.key] ?? ""}
                  invalid={invalid?.key === input.key}
                  errorId={errorId}
                  onChange={(value) =>
                    setValues((current) => ({ ...current, [input.key]: value }))
                  }
                />
              ))}
            </div>
          )}
          <div className="contents md:sticky md:top-6 md:block md:min-w-0 md:space-y-4">
            <div
              id={errorId}
              role="status"
              aria-atomic="true"
              className="order-first overflow-hidden rounded-2xl bg-[var(--ink-panel)] bg-[radial-gradient(ellipse_at_top_right,color-mix(in_srgb,var(--series-primary)_55%,transparent),transparent_80%)] p-5 text-[var(--ink-text)]"
            >
              {!result ? (
                <p className="text-sm">
                  Enter a valid value for {invalid?.label.toLowerCase()}
                  {invalid?.min !== undefined
                    ? ` (minimum ${invalid.min}${invalid.max === undefined ? "" : `, maximum ${invalid.max}`})`
                    : ""}
                  .
                </p>
              ) : (
                <>
                  <p className="text-sm font-medium text-[var(--ink-chart)]">
                    {result.primaryLabel}
                  </p>
                  <p className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                    {display(result.primaryValue)}
                  </p>
                  {result.secondaryValue && (
                    <p className="mt-3 text-[13px] leading-5 opacity-85">
                      {display(result.secondaryValue)}
                    </p>
                  )}
                </>
              )}
            </div>
            {result && isExpanded && result.metrics.length > 0 && (
              <dl className="divide-y divide-[var(--hairline)]">
                {result.metrics.map((metric) => (
                  <div
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-sm"
                    key={metric.label}
                  >
                    <dt className="text-zinc-400">{metric.label}</dt>
                    <dd
                      className={cn(
                        "font-semibold",
                        metricToneClass(metric.tone),
                      )}
                    >
                      {display(metric.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {result && isExpanded && !!result.notes?.length && (
              <ul className="space-y-2 rounded-xl bg-zinc-800/40 p-3">
                {result.notes.map((note) => (
                  <li
                    key={note}
                    className="flex gap-2 text-[13px] leading-5 text-zinc-300"
                  >
                    <Info
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    {display(note)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default function CalculatorCard(props: CalculatorCardProps) {
  const body = <CalculatorBody key={props.definition.id} {...props} />;
  if (!props.onClose) return <article className="surface">{body}</article>;
  return createPortal(
    <Dialog
      isOpen
      aria-label={props.definition.name}
      onClose={props.onClose}
      className="flex max-h-[calc(100dvh-2rem)] max-w-[52rem] flex-col rounded-2xl bg-[var(--surface)] text-zinc-50"
    >
      {body}
    </Dialog>,
    document.body,
  );
}
