"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Plus,
  X,
  ScanLine,
  ChartPie,
  Ruler,
  ClipboardCheck,
  PersonStanding,
  Activity,
  SlidersHorizontal,
  CloudUpload,
  ChevronDown,
  type LucideIcon,
} from "lucide-react";
import {
  bcaSections,
  bcaAttachmentTypes,
  BCA_ATTACHMENT_MAX_BYTES,
  regionKeys,
  regions,
  type Bca,
  type BcaAttachment,
} from "./model";
import { localFitnessDate } from "./history";
import {
  button,
  Field,
  FormActions,
  input,
  Notes,
  readNumber,
  readText,
} from "./ui";

const sectionIcons: Record<keyof typeof bcaSections, LucideIcon> = {
  "Scan details": ScanLine,
  "Body composition": ChartPie,
  "Indices and measurements": Ruler,
  "Device assessment": ClipboardCheck,
};
const accordion =
  "group rounded-2xl border border-(--hairline) bg-(--surface) px-4 open:pb-4 open:border-(--series-primary)/40";
function SectionTitle({
  icon: Icon,
  label,
}: {
  icon: LucideIcon;
  label: string;
}) {
  return (
    <summary className="flex cursor-pointer list-none items-center gap-3 py-3 text-sm font-semibold text-zinc-200">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-(--series-primary)/10 text-(--series-primary)">
        <Icon size={18} />
      </span>
      {label}
      <ChevronDown
        size={16}
        className="ml-auto transition-transform group-open:rotate-180"
      />
    </summary>
  );
}

const standardFrequencies = [5, 50, 250];

function metricValue(data: FormData, key: string, numeric: boolean) {
  return numeric ? readNumber(data, key) : readText(data, key);
}

async function readAttachment(file: File): Promise<BcaAttachment> {
  const mime = bcaAttachmentTypes.find((type) => type === file.type);
  if (!mime || file.size === 0 || file.size > BCA_ATTACHMENT_MAX_BYTES) {
    throw new Error("Choose a PDF, JPEG, PNG, or WebP file up to 5 MB.");
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Could not read the report file."));
    reader.readAsDataURL(file);
  });
  return { filename: file.name, content_type: mime, data };
}

export default function BcaForm({
  initial,
  save,
  close,
  busy,
}: {
  initial?: Bca;
  save: (value: Record<string, unknown>) => void;
  close: () => void;
  busy: boolean;
}) {
  const [frequencies, setFrequencies] = useState<
    Array<{ key: number; value?: number }>
  >(() =>
    [
      ...new Set([
        ...standardFrequencies,
        ...(initial?.impedance ?? []).map((row) => row.frequency_khz),
      ]),
    ]
      .sort((a, b) => a - b)
      .map((value, key) => ({ key, value })),
  );
  const [custom, setCustom] = useState<
    Array<{
      key: number;
      label: string;
      value?: string | number;
      unit?: string;
    }>
  >(() =>
    (initial?.custom_metrics ?? []).map((item, key) => ({
      key,
      label: item.label,
      value: item.value,
      unit: item.unit,
    })),
  );
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [readingFile, setReadingFile] = useState(false);
  const disabled = busy || readingFile;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const data = new FormData(event.currentTarget);
    const report = data.get("attachment");
    let attachment = removeAttachment ? null : initial?.attachment;
    if (report instanceof File && report.size) {
      setReadingFile(true);
      try {
        attachment = await readAttachment(report);
        if (!mounted.current) return;
        setFileError(undefined);
      } catch (error) {
        if (mounted.current)
          setFileError(
            error instanceof Error
              ? error.message
              : "Could not read the report file.",
          );
        return;
      } finally {
        if (mounted.current) setReadingFile(false);
      }
    }

    const fields = Object.entries(bcaSections).flatMap(([, section]) =>
      Object.entries(section).map(([key, field]) => [
        key,
        metricValue(data, key, field.schema.unwrap().type === "number"),
      ]),
    );
    const segments = Object.fromEntries(
      regionKeys.flatMap((region) => {
        const lean_kg = readNumber(data, `lean-${region}`);
        const fat_kg = readNumber(data, `fat-${region}`);
        return lean_kg === undefined && fat_kg === undefined
          ? []
          : [[region, { lean_kg, fat_kg }]];
      }),
    );
    const impedance = frequencies.flatMap(({ key }) => {
      const cells = Object.fromEntries(
        regionKeys.map((region) => [
          region,
          readNumber(data, `impedance-${key}-${region}`),
        ]),
      );
      if (Object.values(cells).every((value) => value === undefined)) return [];
      return [
        { frequency_khz: readNumber(data, `frequency-${key}`), ...cells },
      ];
    });
    const custom_metrics = custom.map(({ key }) => ({
      label: readText(data, `custom-label-${key}`),
      unit: readText(data, `custom-unit-${key}`),
      value:
        readText(data, `custom-type-${key}`) === "number"
          ? readNumber(data, `custom-value-${key}`)
          : readText(data, `custom-value-${key}`),
    }));
    save({
      date: readText(data, "date"),
      weight_kg: readNumber(data, "weight_kg"),
      device: readText(data, "device"),
      ...Object.fromEntries(fields),
      segments,
      impedance,
      custom_metrics,
      attachment,
      notes: readText(data, "notes"),
    });
  }

  return (
    <form
      onSubmit={submit}
      onInvalidCapture={(event) => {
        if (event.target instanceof HTMLElement) {
          const section = event.target.closest("details");
          if (section) section.open = true;
        }
      }}
      className="space-y-4"
    >
      <fieldset disabled={disabled} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Scan date"
            name="date"
            type="date"
            required
            defaultValue={initial?.date ?? localFitnessDate()}
          />
          <Field
            label="Weight (kg)"
            name="weight_kg"
            type="number"
            step="any"
            min="0.01"
            max="1000"
            required
            defaultValue={initial?.weight_kg}
          />
          <div className="sm:col-span-2">
            <Field
              label="Device or source"
              name="device"
              maxLength={160}
              defaultValue={initial?.device}
            />
          </div>
        </div>

        <p className="pt-3 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Optional measurements
        </p>
        {Object.entries(bcaSections).map(([section, fields]) => (
          <details key={section} className={accordion}>
            <SectionTitle
              icon={sectionIcons[section as keyof typeof bcaSections]}
              label={section}
            />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {Object.entries(fields).map(([key, field]) => {
                const numeric = field.schema.unwrap().type === "number";
                const value = initial?.[key as keyof Bca];
                return (
                  <Field
                    key={key}
                    label={
                      field.unit
                        ? `${field.label} (${field.unit})`
                        : field.label
                    }
                    name={key}
                    type={numeric ? "number" : "text"}
                    step={numeric ? "any" : undefined}
                    maxLength={numeric ? undefined : 160}
                    defaultValue={
                      typeof value === "number" || typeof value === "string"
                        ? value
                        : undefined
                    }
                  />
                );
              })}
            </div>
          </details>
        ))}

        <details className={accordion}>
          <SectionTitle
            icon={PersonStanding}
            label="Segmental lean and fat mass"
          />
          <div className="mt-4 grid gap-3">
            {regionKeys.map((region) => (
              <fieldset key={region} className="grid grid-cols-2 gap-2">
                <legend className="mb-1 text-sm font-medium text-zinc-100">
                  {regions[region]}
                </legend>
                <Field
                  label="Lean mass (kg)"
                  name={`lean-${region}`}
                  type="number"
                  step="any"
                  min="0"
                  defaultValue={initial?.segments?.[region]?.lean_kg}
                />
                <Field
                  label="Fat mass (kg)"
                  name={`fat-${region}`}
                  type="number"
                  step="any"
                  min="0"
                  defaultValue={initial?.segments?.[region]?.fat_kg}
                />
              </fieldset>
            ))}
          </div>
        </details>

        <details className={accordion}>
          <SectionTitle icon={Activity} label="Impedance by frequency" />
          <div className="mt-4 space-y-4">
            {frequencies.map(({ key, value }) => {
              const existing = initial?.impedance?.find(
                (row) => row.frequency_khz === value,
              );
              return (
                <fieldset
                  key={key}
                  className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-800 p-3 sm:grid-cols-3"
                >
                  <legend className="px-1 text-sm font-medium text-zinc-100">
                    {value ? `${value} kHz` : "Additional frequency"}
                  </legend>
                  <Field
                    label="Frequency (kHz)"
                    name={`frequency-${key}`}
                    type="number"
                    step="any"
                    min="0.001"
                    defaultValue={value}
                  />
                  {regionKeys.map((region) => (
                    <Field
                      key={region}
                      label={`${regions[region]} (Ω)`}
                      name={`impedance-${key}-${region}`}
                      type="number"
                      step="any"
                      min="0"
                      defaultValue={existing?.[region]}
                    />
                  ))}
                  <button
                    type="button"
                    className={button}
                    onClick={() =>
                      setFrequencies((rows) =>
                        rows.filter((row) => row.key !== key),
                      )
                    }
                  >
                    <X size={16} /> Remove frequency
                  </button>
                </fieldset>
              );
            })}
            <button
              type="button"
              className={button}
              disabled={frequencies.length >= 30}
              onClick={() =>
                setFrequencies((rows) => [
                  ...rows,
                  { key: (rows.at(-1)?.key ?? -1) + 1, value: undefined },
                ])
              }
            >
              <Plus size={16} /> Add frequency
            </button>
          </div>
        </details>

        <details className={accordion}>
          <SectionTitle icon={SlidersHorizontal} label="Custom metrics" />
          <div className="mt-4 space-y-3">
            {custom.map(({ key, label, value, unit }, index) => (
              <fieldset
                key={key}
                className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-800 p-3"
              >
                <legend className="px-1 text-sm text-zinc-300">
                  Metric {index + 1}
                </legend>
                <Field
                  label="Name"
                  name={`custom-label-${key}`}
                  defaultValue={label}
                  maxLength={160}
                />
                <Field
                  label="Unit"
                  name={`custom-unit-${key}`}
                  defaultValue={unit}
                  maxLength={40}
                />
                <Field
                  label="Value"
                  name={`custom-value-${key}`}
                  defaultValue={value}
                  maxLength={160}
                />
                <label className="grid gap-1.5 text-sm text-zinc-300">
                  Value type
                  <select
                    name={`custom-type-${key}`}
                    defaultValue={typeof value === "string" ? "text" : "number"}
                    className={input}
                  >
                    <option value="number">Number</option>
                    <option value="text">Text</option>
                  </select>
                </label>
                <button
                  type="button"
                  className={button}
                  onClick={() =>
                    setCustom((rows) => rows.filter((row) => row.key !== key))
                  }
                >
                  <X size={16} /> Remove metric
                </button>
              </fieldset>
            ))}
            <button
              type="button"
              className={button}
              disabled={custom.length >= 60}
              onClick={() =>
                setCustom((rows) => [
                  ...rows,
                  {
                    key: (rows.at(-1)?.key ?? -1) + 1,
                    label: "",
                    value: undefined,
                    unit: undefined,
                  },
                ])
              }
            >
              <Plus size={16} /> Add metric
            </button>
          </div>
        </details>

        <Notes value={initial?.notes} />
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-(--series-primary)/50 bg-(--series-primary)/5 p-4 text-center">
          <CloudUpload size={24} className="text-(--series-primary)" />
          <span className="text-sm font-semibold">Attach report</span>
          <span className="text-xs text-zinc-400">
            PDF, JPEG, PNG or WebP · up to 5 MB
          </span>
          <input
            type="file"
            name="attachment"
            accept={bcaAttachmentTypes.join(",")}
            className="max-w-full text-xs text-zinc-300 file:mr-2 file:cursor-pointer file:rounded-xl file:border file:border-zinc-800 file:bg-(--surface) file:px-3 file:py-2 file:text-sm file:font-medium"
          />
        </label>
        {initial?.attachment && (
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={removeAttachment}
              onChange={(event) => setRemoveAttachment(event.target.checked)}
            />
            Remove {initial.attachment.filename}
          </label>
        )}
        {fileError && (
          <p role="alert" className="text-sm text-danger">
            {fileError}
          </p>
        )}
      </fieldset>
      <FormActions close={close} busy={disabled} />
    </form>
  );
}
