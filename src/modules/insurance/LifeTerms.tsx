"use client";

import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { timeline, type Policy } from "@/lib/insurance/model";
import { termDates, licExamples } from "@/lib/insurance/terms";
import { dateLabel, field, money } from "./shared";

type Type = Policy["termType"];
type Frequency = Policy["frequency"];

function PlanBar({
  pay,
  wait,
  income,
}: {
  pay: number;
  wait: number;
  income: boolean;
}) {
  return (
    <div className="space-y-2">
      <div
        aria-hidden
        className="flex h-2 gap-0.5 overflow-hidden rounded-full"
      >
        {pay > 0 && <div className="bg-accent" style={{ flex: pay }} />}
        {wait > 0 && <div className="bg-success" style={{ flex: wait }} />}
      </div>
      <div className="flex flex-wrap justify-between gap-1 text-xs font-medium">
        <span className="text-accent">
          {pay
            ? `Pay for ${pay} ${pay === 1 ? "year" : "years"}`
            : "Single premium"}
        </span>
        {wait > 0 && (
          <span className="text-success">
            Wait {wait} {wait === 1 ? "year" : "years"}
          </span>
        )}
        <span>
          {income ? "Income" : "Maturity"} · year {pay + wait}
        </span>
      </div>
    </div>
  );
}

export function LifeTerms({
  policy,
  mode,
  setMode,
  start,
  frequency,
}: {
  policy?: Policy;
  mode: Type;
  setMode: (mode: Type) => void;
  start: string;
  frequency: Frequency;
}) {
  const [years, setYears] = useState(String(policy?.payingYears || ""));
  const [wait, setWait] = useState(String(policy?.waitingYears ?? 0));
  const [interval, setInterval] = useState(String(policy?.payoutEvery || ""));
  const single = frequency === "One-time";
  const payingYears = single ? 0 : Number(years),
    waitingYears = Number(wait);
  const income = mode === "Income";
  const dates = termDates({
    termType: mode,
    payingYears,
    waitingYears,
    start,
    frequency,
    priorPayments: 0,
    payoutEvery: 0,
  });
  const showPreview =
    dates &&
    Number.isInteger(payingYears) &&
    Number.isInteger(waitingYears) &&
    waitingYears >= 0 &&
    payingYears >= 0;
  return (
    <section className="col-span-full space-y-4 rounded-2xl border border-zinc-700 bg-zinc-900/60 p-4">
      <div className="flex items-center gap-2 font-semibold text-zinc-50">
        <CalendarRange size={18} className="text-accent" />
        Life policy schedule
      </div>
      <label className="block space-y-1.5">
        <span>Plan structure</span>
        <select
          name="termType"
          className={field}
          value={mode}
          onChange={(e) => setMode(e.target.value as Type)}
        >
          <option value="Manual">Enter dates manually</option>
          <option value="Maturity">Pay → wait → maturity</option>
          <option value="Income">Pay → wait → annual income</option>
        </select>
      </label>
      {mode === "Manual" ? (
        <p className="text-xs leading-relaxed text-zinc-400">
          For LIC and similar life plans, choose a year-based structure to
          calculate dates from the start date.
        </p>
      ) : (
        <>
          {!single && (
            <label className="block space-y-1.5">
              <span>Use LIC example terms (optional)</span>
              <select
                className={field}
                value={
                  licExamples.find(
                    (x) =>
                      x.termType === mode &&
                      x.payingYears === payingYears &&
                      x.waitingYears === waitingYears &&
                      x.payoutEvery === Number(interval),
                  )?.id ?? ""
                }
                onChange={(e) => {
                  const example = licExamples.find(
                    (x) => x.id === e.target.value,
                  );
                  if (!example) return;
                  setYears(String(example.payingYears));
                  setWait(String(example.waitingYears));
                  setInterval(String(example.payoutEvery || ""));
                }}
              >
                <option disabled value="">
                  Custom terms
                </option>
                {licExamples
                  .filter((x) => x.termType === mode)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label} · {x.payingYears} pay / {x.waitingYears} wait
                    </option>
                  ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span>Paying years</span>
              <input
                name="payingYears"
                type="number"
                inputMode="numeric"
                className={field}
                min={single ? 0 : 1}
                max={100}
                required
                readOnly={single}
                value={single ? "0" : years}
                onChange={(e) => setYears(e.target.value)}
              />
            </label>
            <label className="space-y-1.5">
              <span>Waiting years</span>
              <input
                name="waitingYears"
                type="number"
                inputMode="numeric"
                className={field}
                min={0}
                max={120}
                required
                value={wait}
                onChange={(e) => setWait(e.target.value)}
              />
            </label>
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            Count from{" "}
            {single ? "the single payment" : "the end of the paying term"} to{" "}
            {income ? "the first annual income date" : "maturity"}. Use 0 for no
            gap. This is separate from any claim waiting period.
          </p>
          {showPreview ? (
            <div
              aria-live="polite"
              className="space-y-4 rounded-xl bg-zinc-950 p-3"
            >
              <PlanBar pay={payingYears} wait={waitingYears} income={income} />
              <dl className="space-y-2 text-xs">
                <Row
                  label={
                    dates.totalPayments === 1
                      ? "Single payment due"
                      : dates.totalPayments + " payments · last due"
                  }
                  value={dateLabel(dates.lastPremium)}
                />
                {waitingYears > 0 && (
                  <Row
                    label="Waiting begins"
                    value={dateLabel(dates.waitingStarts)}
                  />
                )}
                <Row
                  label={income ? "First annual income" : "Maturity"}
                  value={dateLabel(dates.target)}
                />
              </dl>
            </div>
          ) : (
            <p className="text-xs text-warning">
              Enter the policy start date and valid years to preview your
              schedule.
            </p>
          )}
          <label className="block space-y-1.5">
            <span>Instalments paid before tracking</span>
            <input
              name="priorPayments"
              type="number"
              inputMode="numeric"
              className={field}
              min={0}
              max={dates?.totalPayments ?? 1200}
              defaultValue={policy?.priorPayments ?? 0}
            />
            <span className="block text-xs leading-relaxed text-zinc-400">
              Skip this many initial instalments. Exclude payments already
              logged here.
            </span>
          </label>
          {!income && (
            <label className="block space-y-1.5">
              <span>Money back every (years, optional)</span>
              <input
                name="payoutEvery"
                type="number"
                inputMode="numeric"
                className={field}
                placeholder="e.g. 5"
                min={0}
                max={120}
                value={interval}
                onChange={(e) => setInterval(e.target.value)}
              />
            </label>
          )}
          {(income || Number(interval) > 0) && (
            <label className="block space-y-1.5">
              <span>
                {income
                  ? "Expected annual income"
                  : "Expected amount per money-back payment"}
              </span>
              <input
                key={mode}
                name="payoutAmount"
                type="number"
                inputMode="decimal"
                className={field}
                min={0}
                step="0.01"
                defaultValue={
                  policy?.termType === mode ? policy.payoutAmount || "" : ""
                }
              />
            </label>
          )}
          <p className="text-xs leading-relaxed text-zinc-400">
            Check the dates and amounts against your policy bond. Examples set
            the timing only. Benefits depend on the policy terms and payment
            history.
          </p>
        </>
      )}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
      <dt className="text-zinc-400">{label}</dt>
      <dd className="font-semibold text-zinc-50">{value}</dd>
    </div>
  );
}

export function LifeTimeline({
  policy: p,
  today,
}: {
  policy: Policy;
  today: string;
}) {
  const plan = timeline(p, today);
  if (!plan) return null;
  return (
    <section className="space-y-4 rounded-2xl border border-zinc-700 bg-zinc-900/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Policy timeline</h3>
        <span className="text-xs font-semibold text-accent">{plan.phase}</span>
      </div>
      <PlanBar
        pay={plan.payingYears}
        wait={plan.waitingYears}
        income={plan.termType === "Income"}
      />
      <dl className="space-y-2 text-sm">
        <Row
          label="Instalments paid"
          value={`${plan.totalPayments - plan.remainingPayments} of ${plan.totalPayments}`}
        />
        {!!plan.priorPayments && (
          <Row
            label="Paid before tracking"
            value={String(plan.priorPayments)}
          />
        )}
        <Row
          label="Remaining at current premium"
          value={money(plan.estimatedRemaining, p.currency)}
        />
        <Row label="Final premium due" value={dateLabel(plan.lastPremium)} />
        {plan.waitingYears > 0 && (
          <Row label="Waiting begins" value={dateLabel(plan.waitingStarts)} />
        )}
        <Row
          label={plan.termType === "Income" ? "Income begins" : "Maturity"}
          value={dateLabel(plan.target)}
        />
        {plan.nextPayout && (
          <Row
            label={
              plan.termType === "Income"
                ? "Next annual income"
                : "Next money back"
            }
            value={dateLabel(plan.nextPayout)}
          />
        )}
        {!!p.payoutAmount && (
          <Row
            label={
              p.payoutEvery
                ? `Every ${p.payoutEvery} years before maturity`
                : "Expected annual income"
            }
            value={money(p.payoutAmount, p.currency)}
          />
        )}
      </dl>
      {plan.nextDue && plan.nextDue < today && (
        <p className="text-xs text-warning">
          Unrecorded premium due {dateLabel(plan.nextDue)}. Check the policy
          status with your insurer.
        </p>
      )}
    </section>
  );
}
