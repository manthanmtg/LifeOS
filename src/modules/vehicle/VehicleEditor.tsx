"use client";

import { useRef, type FormEvent, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { Car, Check, FileText, Fuel, Wrench, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import {
  documents,
  fuelTypes,
  services,
  singular,
  type Editor,
  type Payload,
  type Service,
  type Fill,
  type DocumentRecord,
} from "./garage";

const control =
  "mt-1.5 block min-h-11 min-w-0 w-full rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base font-normal text-zinc-50 placeholder:text-zinc-400 hover:border-zinc-500 focus:border-accent sm:text-sm [html:not(.light)_&]:scheme-dark";
const label = "block min-w-0 text-sm font-medium text-zinc-200";
const group = "grid min-w-0 grid-cols-2 gap-4";
function Field({
  title,
  wide,
  ...props
}: ComponentProps<"input"> & { title: string; wide?: boolean }) {
  return (
    <label className={cn(label, wide && "col-span-full")}>
      {title}
      {props.required && (
        <span aria-hidden="true" className="text-accent">
          {" "}
          *
        </span>
      )}
      <input
        className={control}
        maxLength={100}
        min={props.type === "number" ? 0 : undefined}
        max={props.type === "date" ? "9999-12-31" : undefined}
        pattern={props.required && !props.type ? ".*\\S.*" : undefined}
        {...props}
      />
    </label>
  );
}
function Choice({
  title,
  name,
  options,
  value,
}: {
  title: string;
  name: string;
  options: Record<string, string>;
  value: string;
}) {
  return (
    <label className={label}>
      {title}
      <select className={control} name={name} defaultValue={value}>
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
function Notes({ value, limit = 2000 }: { value?: string; limit?: number }) {
  return (
    <label className={cn(label, "col-span-full")}>
      Notes <span className="font-normal text-zinc-400">(optional)</span>
      <textarea
        name="notes"
        className={cn(control, "py-2")}
        rows={2}
        defaultValue={value}
        maxLength={limit}
      />
    </label>
  );
}
function VehicleFields({
  p,
  nameRef,
}: {
  p?: Payload;
  nameRef: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <>
      <div className={group}>
        <Field
          wide
          title="Vehicle name"
          name="name"
          required
          ref={nameRef}
          defaultValue={p?.name}
          placeholder="e.g., My Creta, Dad's Activa"
        />
        <Field
          title="Make"
          name="make"
          defaultValue={p?.make}
          placeholder="Hyundai"
        />
        <Field
          title="Model"
          name="model"
          defaultValue={p?.model}
          placeholder="Creta"
        />
        <Field
          title="Year"
          type="number"
          name="year"
          min={1886}
          max={new Date().getFullYear() + 1}
          defaultValue={p?.year}
        />
        <Field
          title="Color"
          name="color"
          maxLength={50}
          defaultValue={p?.color}
        />
        <Field
          title="Registration"
          name="registration_number"
          maxLength={50}
          defaultValue={p?.registration_number}
        />
        <Choice
          title="Fuel type"
          name="fuel_type"
          value={p?.fuel_type ?? "petrol"}
          options={fuelTypes}
        />
        <Field
          title="Odometer"
          type="number"
          name="odometer_reading"
          defaultValue={p?.odometer_reading ?? 0}
          required
        />
        <Choice
          title="Distance unit"
          name="odometer_unit"
          value={p?.odometer_unit ?? "km"}
          options={{ km: "Kilometres", mi: "Miles" }}
        />
      </div>
      <div className={cn(group, "mt-5 border-t border-zinc-800 pt-5")}>
        <h3 className="col-span-full flex items-center gap-2 font-semibold">
          <Wrench className="size-4 text-accent" />
          Service & renewals
        </h3>
        <Field
          title="Next service"
          name="next_service_due"
          type="date"
          defaultValue={p?.next_service_due?.slice(0, 10)}
        />
        <Field
          title="Service odometer"
          name="next_service_odometer"
          type="number"
          defaultValue={p?.next_service_odometer}
        />
        <Field
          title="Insurance expiry"
          name="insurance_expiry"
          type="date"
          defaultValue={p?.insurance_expiry?.slice(0, 10)}
        />
        <Field
          title="Emissions expiry"
          name="pollution_certificate_expiry"
          type="date"
          defaultValue={p?.pollution_certificate_expiry?.slice(0, 10)}
        />
        <Notes value={p?.notes} limit={5000} />
      </div>
    </>
  );
}

function replaceRecord<T extends { id: string }>(items: T[], record: T) {
  return items.some((v) => v.id === record.id)
    ? items.map((v) => (v.id === record.id ? record : v))
    : [...items, record];
}
function readForm(editor: Editor, data: FormData): Payload {
  const str = (key: string) => String(data.get(key) ?? "").trim();
  const num = (key: string) => (str(key) ? Number(str(key)) : undefined);
  const date = (key: string, existing?: string) => {
    const value = str(key);
    return !value
      ? undefined
      : existing?.slice(0, 10) === value
        ? existing
        : value + "T00:00:00.000Z";
  };
  const notes = str("notes") || undefined;
  if (editor.kind === "vehicle") {
    const p = editor.vehicle?.payload;
    return {
      ...(p ?? { service_records: [], fuel_logs: [], documents: [] }),
      name: str("name"),
      make: str("make") || undefined,
      model: str("model") || undefined,
      year: num("year"),
      registration_number: str("registration_number") || undefined,
      color: str("color") || undefined,
      fuel_type: str("fuel_type") as Payload["fuel_type"],
      odometer_unit: str("odometer_unit") as Payload["odometer_unit"],
      odometer_reading: Number(str("odometer_reading")),
      next_service_due: date("next_service_due", p?.next_service_due),
      next_service_odometer: num("next_service_odometer"),
      insurance_expiry: date("insurance_expiry", p?.insurance_expiry),
      pollution_certificate_expiry: date(
        "pollution_certificate_expiry",
        p?.pollution_certificate_expiry,
      ),
      notes,
    };
  }
  const p = editor.vehicle.payload;
  const id = editor.record?.id ?? crypto.randomUUID();
  if (editor.kind === "documents") {
    const doc: DocumentRecord = {
      id,
      title: str("title"),
      type: str("type") as DocumentRecord["type"],
      expiry_date: date("expiry_date", editor.record?.expiry_date),
      notes,
    };
    return { ...p, documents: replaceRecord(p.documents, doc) };
  }
  const common = {
    id,
    date: date("date", editor.record?.date)!,
    odometer: num("odometer"),
    currency: str("currency").toUpperCase(),
  };
  if (editor.kind === "service_records") {
    const service: Service = {
      ...common,
      description: str("description"),
      garage: str("garage") || undefined,
      type: str("type") as Service["type"],
      notes,
      cost: num("cost"),
    };
    return { ...p, service_records: replaceRecord(p.service_records, service) };
  }
  const fill: Fill = {
    ...common,
    quantity: Number(str("quantity")),
    cost: Number(str("cost")),
    full_tank: data.has("full_tank"),
    fuel_unit: str("fuel_unit") as Fill["fuel_unit"],
    station: str("station") || undefined,
  };
  return { ...p, fuel_logs: replaceRecord(p.fuel_logs, fill) };
}

export default function VehicleEditor({
  editor,
  saving,
  error,
  close,
  save,
  today,
}: {
  editor: Editor;
  saving: boolean;
  error: string;
  close: () => void;
  save: (payload: Payload) => void;
  today: string;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const kind = editor.kind;
  const p = editor.vehicle?.payload;
  const editing = editor.kind === "vehicle" ? !!p : !!editor.record;
  const title = (editing ? "Edit " : "Add ") + singular[kind];
  const Icon = {
    vehicle: Car,
    service_records: Wrench,
    documents: FileText,
    fuel_logs: Fuel,
  }[kind];
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!saving) save(readForm(editor, new FormData(e.currentTarget)));
  }
  return createPortal(
    <Dialog
      isOpen
      onClose={() => {
        if (!saving) close();
      }}
      initialFocusRef={kind === "vehicle" ? nameRef : titleRef}
      aria-labelledby="vehicle-editor"
      closeOnBackdrop={false}
      className="max-w-xl rounded-2xl bg-(--surface) text-zinc-50"
      backdropClassName="bg-(--ink-panel)/50"
    >
      <form
        onSubmit={submit}
        className="flex max-h-[calc(100dvh-3rem)] flex-col"
      >
        <header className="flex shrink-0 items-center gap-3 bg-(--ink-panel) px-4 py-4 text-(--ink-text) sm:px-6">
          <Icon className="size-6 shrink-0 text-(--ink-chart)" />
          <div className="min-w-0 flex-1">
            <h2
              id="vehicle-editor"
              className="text-lg font-semibold tracking-tight"
            >
              {title}
            </h2>
            {kind !== "vehicle" && (
              <p className="truncate text-sm text-(--ink-text)/80">{p?.name}</p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close editor"
            disabled={saving}
            onClick={close}
            className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-(--ink-text)/10"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4 [scrollbar-width:thin] sm:p-6">
          <fieldset className="min-w-0" disabled={saving}>
            {editor.kind === "vehicle" ? (
              <VehicleFields p={p} nameRef={nameRef} />
            ) : editor.kind === "documents" ? (
              <div className={group}>
                <Field
                  ref={titleRef}
                  title="Document title"
                  name="title"
                  wide
                  required
                  defaultValue={editor.record?.title}
                  maxLength={200}
                  placeholder="e.g. Motor insurance"
                />
                <Choice
                  title="Type"
                  name="type"
                  options={documents}
                  value={editor.record?.type ?? "other"}
                />
                <Field
                  title="Expiry date"
                  name="expiry_date"
                  type="date"
                  defaultValue={editor.record?.expiry_date?.slice(0, 10)}
                />
                <Notes value={editor.record?.notes} />
              </div>
            ) : (
              <div className={group}>
                <Field
                  title="Date"
                  type="date"
                  required
                  name="date"
                  defaultValue={editor.record?.date.slice(0, 10) ?? today}
                />
                {editor.kind === "service_records" ? (
                  <>
                    <Choice
                      title="Service type"
                      options={services}
                      name="type"
                      value={editor.record?.type ?? "routine"}
                    />
                    <Field
                      ref={titleRef}
                      title="Description"
                      name="description"
                      wide
                      maxLength={500}
                      required
                      defaultValue={editor.record?.description}
                      placeholder="e.g. Oil and filter change"
                    />
                  </>
                ) : (
                  <>
                    <Choice
                      title="Fuel unit"
                      options={{ liters: "Litres", gallons: "Gallons" }}
                      name="fuel_unit"
                      value={editor.record?.fuel_unit ?? "liters"}
                    />
                    <Field
                      ref={titleRef}
                      title="Quantity"
                      type="number"
                      min={0.000001}
                      step="any"
                      name="quantity"
                      required
                      defaultValue={editor.record?.quantity}
                    />
                    <label className="flex min-h-11 items-center gap-2 self-end text-sm font-medium">
                      <input
                        type="checkbox"
                        name="full_tank"
                        className="size-5 accent-accent"
                        defaultChecked={editor.record?.full_tank ?? true}
                      />
                      Full tank
                    </label>
                  </>
                )}
                <Field
                  title="Total cost"
                  name="cost"
                  type="number"
                  step="any"
                  required={kind === "fuel_logs"}
                  defaultValue={editor.record?.cost}
                />
                <Field
                  title="Currency"
                  name="currency"
                  pattern="[A-Za-z]{3}"
                  maxLength={3}
                  required
                  defaultValue={editor.record?.currency ?? "INR"}
                />
                <Field
                  title={"Odometer (" + p?.odometer_unit + ")"}
                  name="odometer"
                  type="number"
                  step="any"
                  defaultValue={editor.record?.odometer}
                />
                {editor.kind === "service_records" ? (
                  <>
                    <Field
                      title="Garage"
                      name="garage"
                      maxLength={200}
                      defaultValue={editor.record?.garage}
                    />
                    <Notes value={editor.record?.notes} />
                  </>
                ) : (
                  <Field
                    title="Station"
                    name="station"
                    maxLength={200}
                    defaultValue={editor.record?.station}
                  />
                )}
              </div>
            )}
          </fieldset>
        </div>
        <footer className="shrink-0 border-t border-zinc-800 p-3 sm:px-6">
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              className="min-h-11 rounded-xl px-3 text-sm font-medium hover:bg-zinc-800"
              onClick={close}
            >
              Cancel
            </button>
            <button
              disabled={saving}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
            >
              <Check className="size-4" />
              {saving
                ? "Saving…"
                : editing
                  ? "Save changes"
                  : "Save " + singular[kind].toLowerCase()}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>,
    document.body,
  );
}
