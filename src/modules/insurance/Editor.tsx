"use client";
import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";
import {
  categories,
  currencies,
  intervals,
  nextDue,
  stages,
  type Item,
  type Policy,
} from "@/lib/insurance/model";
import { LifeTerms } from "./LifeTerms";
import { PolicySelect, field, primary, secondary, type Panel } from "./shared";
import { cn } from "@/lib/utils";

interface Props {
  panel: Panel;
  items: Item[];
  today: string;
  busy: boolean;
  save: (item: Item | undefined, input: unknown) => void;
  cancel: () => void;
  dirty: () => void;
}
function Input({
  label,
  onValue,
  name,
  value,
  type = "text",
  required = false,
  placeholder,
  min = 0,
  max,
  wide = false,
}: {
  label: string;
  onValue?: (value: string) => void;
  name: string;
  value?: string | number;
  type?: string;
  required?: boolean;
  placeholder?: string;
  min?: number;
  max?: string | number;
  wide?: boolean;
}) {
  return (
    <label className={cn("min-w-0 space-y-1.5", wide && "col-span-full")}>
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      <input
        className={field}
        name={name}
        onChange={(e) => onValue?.(e.target.value)}
        type={type}
        required={required}
        placeholder={type === "number" ? "0" : placeholder}
        defaultValue={value || ""}
        maxLength={
          type === "url"
            ? 2048
            : ["name", "insurer", "nominee", "title"].includes(name)
              ? 150
              : 250
        }
        {...(type === "number"
          ? { min, step: "0.01", inputMode: "decimal" }
          : {})}
        max={max}
      />
    </label>
  );
}
function Choice({
  label,
  onValue,
  name,
  value,
  choices,
  disabled,
}: {
  label: string;
  onValue?: (value: string) => void;
  name: string;
  value?: string;
  choices: readonly string[];
  disabled?: boolean;
}) {
  return (
    <label className="min-w-0 space-y-1.5">
      <span>{label}</span>
      <PolicySelect
        name={name}
        onChange={(e) => onValue?.(e.target.value)}
        defaultValue={value}
        disabled={disabled}
      >
        {choices.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </PolicySelect>
    </label>
  );
}
function Notes({ value }: { value?: string }) {
  return (
    <label className="col-span-full space-y-1.5">
      <span>Notes</span>
      <textarea
        className={field}
        name="notes"
        defaultValue={value}
        rows={3}
        maxLength={3000}
      />
    </label>
  );
}
const section =
  "col-span-full mt-2 border-t border-zinc-800 pt-5 text-base font-semibold text-zinc-50";
function PolicyFields({ panel, dirty }: Pick<Props, "panel" | "dirty">) {
  const p = panel.view === "new" ? undefined : panel.item.payload;
  const [nominees, setNominees] = useState(
    () => p?.nominees.map((n, i) => ({ ...n, id: String(i) })) ?? [],
  );
  const allocated = nominees.reduce(
    (sum, n) => sum + Math.round(n.share * 100),
    0,
  );
  const [notify, setNotify] = useState(p?.notify ?? false);
  const [category, setCategory] = useState(
    panel.view === "new" ? panel.category : panel.item.payload.category,
  );
  const [frequency, setFrequency] = useState(p?.frequency ?? "Yearly");
  const [start, setStart] = useState(p?.start ?? "");
  const [mode, setMode] = useState(p?.termType ?? "Manual");
  const manual = category !== "Life" || mode === "Manual";
  const locked = !!(p?.claims.length || p?.payments.length);
  return (
    <>
      <Input
        name="name"
        label="Policy name"
        value={p?.name}
        required
        placeholder="Family health plan"
      />
      <Input name="insurer" label="Insurer" value={p?.insurer} required />
      <Choice
        name="category"
        label="Type"
        value={panel.view === "new" ? panel.category : p?.category}
        onValue={(v) => setCategory(v as Policy["category"])}
        choices={categories}
      />
      <Input name="number" label="Policy number" value={p?.number} />
      <Input name="holder" label="Policyholder" value={p?.holder} />
      <Input
        name="insured"
        label="People or assets covered"
        value={p?.insured}
      />
      <h3 className={section}>Coverage & premiums</h3>
      <Choice
        name="currency"
        label="Currency"
        value={p?.currency}
        choices={currencies}
        disabled={locked}
      />
      <Input name="cover" label="Sum insured" value={p?.cover} type="number" />
      {locked && (
        <p className="col-span-full text-xs text-zinc-400">
          Currency is fixed while this policy has payments or claims.
        </p>
      )}
      <Input
        name="premium"
        required={!manual}
        min={manual ? 0 : 0.01}
        label="Premium per payment"
        value={p?.premium}
        type="number"
      />
      <Choice
        name="frequency"
        label="Payment frequency"
        value={p?.frequency ?? "Yearly"}
        onValue={(v) => setFrequency(v as Policy["frequency"])}
        choices={Object.keys(intervals)}
      />
      <Input
        name="start"
        label="Start date"
        value={p?.start}
        type="date"
        required={!manual}
        onValue={setStart}
      />
      <Input
        name="expiry"
        label="Coverage expiry"
        value={p?.expiry}
        type="date"
      />
      {category === "Life" && (
        <LifeTerms
          policy={p}
          start={start}
          mode={mode}
          setMode={setMode}
          frequency={frequency}
        />
      )}
      {manual && (
        <>
          <Input
            name="firstDue"
            label="First tracked due date"
            value={p?.firstDue}
            type="date"
          />
          <Input
            name="payUntil"
            label="Last premium date"
            value={p?.payUntil}
            type="date"
          />
          <p className="col-span-full text-xs leading-relaxed text-zinc-400">
            For an existing plan, start with the next unpaid premium. Recording
            each payment advances the schedule. Leave the first date blank to
            track payments manually.
          </p>
          <Input
            name="maturity"
            label="Maturity date"
            value={p?.maturity}
            type="date"
          />
        </>
      )}
      {(manual || mode === "Maturity") && (
        <Input
          name="benefit"
          label="Expected maturity value"
          value={p?.benefit}
          type="number"
        />
      )}
      <label className="col-span-full flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={notify}
          onChange={(e) => setNotify(e.target.checked)}
          name="notify"
        />
        Remind me about key dates and claim follow-ups
      </label>
      {notify && <ModuleChannels source="insurance_policy" />}
      <div
        className={cn(
          section,
          "flex flex-wrap items-center justify-between gap-2",
        )}
      >
        <h3>Nominees</h3>
        <button
          className={secondary}
          type="button"
          onClick={() => {
            dirty();
            setNominees([
              ...nominees,
              {
                name: "",
                relation: "",
                share: nominees.length ? 0 : 100,
                id: crypto.randomUUID(),
              },
            ]);
          }}
        >
          <Plus size={16} />
          Add nominee
        </button>
      </div>
      {nominees.map((n, i) => (
        <div
          key={n.id}
          className="col-span-full grid grid-cols-2 items-end gap-2 rounded-xl bg-zinc-900 p-3 sm:grid-cols-[1fr_1fr_5.5rem_auto]"
        >
          <Input name="nominee" label="Name" value={n.name} required />
          <Input name="relation" label="Relationship" value={n.relation} />
          <Input
            name="share"
            label="Share %"
            value={n.share}
            onValue={(value) =>
              setNominees((list) =>
                list.map((row) =>
                  row.id === n.id ? { ...row, share: Number(value) } : row,
                ),
              )
            }
            type="number"
            min={0.01}
            max={100}
            required
          />
          <button
            type="button"
            aria-label={"Remove nominee " + (i + 1)}
            className="grid size-11 place-items-center text-danger"
            onClick={() => {
              dirty();
              setNominees(nominees.filter((v) => v !== n));
            }}
          >
            <Trash2 size={18} />
          </button>
        </div>
      ))}
      {nominees.length > 0 && (
        <p
          role="status"
          className={cn(
            "col-span-full text-sm",
            allocated === 10000 ? "text-success" : "text-warning",
          )}
        >
          {allocated / 100}% allocated
          {allocated === 10000
            ? ""
            : allocated < 10000
              ? " · " + (10000 - allocated) / 100 + "% remaining"
              : " · Reduce shares by " +
                (allocated - 10000) / 100 +
                " percentage points"}
        </p>
      )}
      <h3 className={section}>Contacts & documents</h3>
      <Input name="contact" label="Agent or helpline" value={p?.contact} wide />
      <p className="col-span-full text-sm text-zinc-400">
        After saving, open Documents to upload files or add named links.
      </p>
      <Notes value={p?.notes} />
    </>
  );
}

export function Editor({
  panel,
  items,
  today,
  busy,
  save,
  cancel,
  dirty,
}: Props) {
  const item = panel.view === "new" ? undefined : panel.item;
  const index = panel.view === "new" ? undefined : panel.index;
  const [selected, select] = useState(item);
  const p = selected?.payload;
  const claim = panel.view === "claim",
    payment = panel.view === "payment";
  const c = claim && index !== undefined ? p?.claims[index] : undefined;
  const v = payment && index !== undefined ? p?.payments[index] : undefined;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const fields = Object.fromEntries(data);
    if (claim && p) {
      const claims = [...p.claims];
      claims[index ?? claims.length] = {
        ...fields,
        amount: Number(fields.amount),
        received: Number(fields.received),
      } as Policy["claims"][number];
      save(selected, { ...p, claims });
    } else if (payment && p) {
      const payments = [...p.payments];
      payments[index ?? payments.length] = {
        ...fields,
        amount: Number(fields.amount),
      } as Policy["payments"][number];
      save(selected, { ...p, payments });
    } else {
      const shares = data.getAll("share"),
        relations = data.getAll("relation");
      save(item, {
        ...p,
        ...fields,
        cover: Number(fields.cover),
        premium: Number(fields.premium),
        termType: fields.termType ?? "Manual",
        payingYears: Number(fields.payingYears ?? 0),
        waitingYears: Number(fields.waitingYears ?? 0),
        priorPayments: Number(fields.priorPayments ?? 0),
        payoutEvery: Number(fields.payoutEvery ?? 0),
        payoutAmount: Number(fields.payoutAmount ?? 0),
        benefit: Number(fields.benefit ?? 0),
        notify: data.has("notify"),
        nominees: data.getAll("nominee").map((name, i) => ({
          name,
          relation: relations[i],
          share: Number(shares[i]),
        })),
      });
    }
  }
  function remove() {
    if (
      !p ||
      !confirm(
        "Delete this " + (claim ? "claim" : "payment") + " from the policy?",
      )
    )
      return;
    const key = claim ? "claims" : "payments";
    save(selected, { ...p, [key]: p[key].filter((_, i) => i !== index) });
  }
  return (
    <form id="insurance-form" onSubmit={submit} onChange={dirty}>
      <fieldset
        disabled={busy}
        className="grid min-w-0 grid-cols-1 gap-4 px-5 py-5 text-sm font-medium text-zinc-300 sm:grid-cols-2 sm:px-7"
      >
        {claim && p ? (
          <>
            {!c ? (
              <label className="col-span-full space-y-1.5">
                Policy
                <PolicySelect
                  value={selected?._id}
                  onChange={(e) =>
                    select(items.find((v) => v._id === e.target.value))
                  }
                >
                  {items.map((i) => (
                    <option key={i._id} value={i._id}>
                      {i.payload.name} · {i.payload.insurer} ·{" "}
                      {i.payload.currency}
                    </option>
                  ))}
                </PolicySelect>
              </label>
            ) : (
              <p className="col-span-full">{p.name}</p>
            )}
            <Input name="title" label="Claim title" required value={c?.title} />
            <Input name="reference" label="Claim number" value={c?.reference} />
            <Input
              name="date"
              label="Submitted on"
              type="date"
              required
              max={today}
              value={c?.date ?? today}
            />
            <Choice
              name="status"
              label="Status"
              value={c?.status}
              choices={stages}
            />
            <Input
              name="amount"
              label={"Claimed (" + p.currency + ")"}
              required
              type="number"
              min={0.01}
              value={c?.amount}
            />
            <Input
              name="received"
              label={"Received (" + p.currency + ")"}
              type="number"
              value={c?.received}
            />
            <Input
              name="followUp"
              label="Follow-up date"
              type="date"
              value={c?.followUp}
              wide
            />
            <Notes value={c?.notes} />
          </>
        ) : payment && p ? (
          <>
            <p className="col-span-full">
              {p.name} · {p.frequency}
            </p>
            <Input
              name="due"
              label="Premium due date"
              type="date"
              required
              value={v?.due ?? nextDue(p)}
            />
            <Input
              name="paid"
              label="Paid on"
              type="date"
              required
              max={today}
              value={v?.paid ?? today}
            />
            <Input
              name="amount"
              label={"Paid (" + p.currency + ")"}
              type="number"
              min={0.01}
              required
              value={v?.amount ?? p.premium}
            />
            <Input
              name="reference"
              label="Receipt or reference"
              value={v?.reference}
            />
            <p className="col-span-full text-xs">
              This records a payment you’ve already made. Only matching due
              dates advance the schedule.
            </p>
          </>
        ) : (
          <PolicyFields panel={panel} dirty={dirty} />
        )}
      </fieldset>
      <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 bg-(--surface) px-5 py-4">
        {index !== undefined && (
          <button
            type="button"
            className="mr-auto grid size-11 place-items-center text-danger"
            aria-label={claim ? "Delete claim" : "Delete payment"}
            onClick={remove}
            disabled={busy}
          >
            <Trash2 size={18} />
          </button>
        )}
        <button
          type="button"
          className={secondary}
          onClick={cancel}
          disabled={busy}
        >
          Cancel
        </button>
        <button className={primary} disabled={busy}>
          {busy
            ? "Saving…"
            : claim
              ? "Save claim"
              : payment
                ? "Save payment"
                : "Save policy"}
        </button>
      </footer>
    </form>
  );
}
