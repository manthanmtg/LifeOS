"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarClock,
  Edit3,
  Percent,
  WalletCards,
} from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import {
  CURR_SYM,
  downloadTextFile,
  exportSchedulePDF,
  formatMoney,
  toCSV,
} from "../lib/emi-utils";
import {
  buildLoanWorkspaceViewModel,
  type LoanSection,
} from "../lib/emi-view-model";
import type { EmiLoan, EmiTrackerSettings } from "../types";
import BalancePanel from "./BalancePanel";
import { loanDate, financialValueClass } from "./financial-value";
import PayoffRunway from "./PayoffRunway";
import LoanOverviewTab from "./LoanOverviewTab";
import ScheduleTable from "./ScheduleTable";
import ActivityTab from "./ActivityTab";
import DocumentList from "./DocumentList";

const LoanAnalysis = dynamic(() => import("./LoanAnalysis"), {
  ssr: false,
  loading: () => (
    <div aria-label="Loading loan insights" className="space-y-6">
      <SkeletonBlock className="h-56 w-full rounded-lg" />
      <SkeletonBlock className="h-[340px] w-full rounded-lg" />
    </div>
  ),
});

interface LoanDetailsProps {
  loan: EmiLoan;
  settings: EmiTrackerSettings;
  activeSection: LoanSection;
  onSectionChange: (section: LoanSection) => void;
  onBack: () => void;
  onUpdate: (payload: EmiLoan["payload"]) => Promise<void>;
  onEdit: () => void;
  isSubmitting: boolean;
}

const SECTIONS: Array<{ id: LoanSection; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "insights", label: "Insights" },
  { id: "schedule", label: "Schedule" },
  { id: "activity", label: "Activity" },
  { id: "documents", label: "Documents" },
];

function pressableClass() {
  return "transition-all duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100";
}

export default function LoanDetails({
  loan,
  settings,
  activeSection,
  onSectionChange,
  onBack,
  onUpdate,
  onEdit,
  isSubmitting,
}: LoanDetailsProps) {
  const [extraMonthly, setExtraMonthly] = useState(0);
  const [pendingSection, setPendingSection] = useState<LoanSection | null>(
    null,
  );
  const [now] = useState(() => new Date());
  const decimals = settings.roundingDecimals;
  const numberFormat = settings.numberFormat;
  const sym = CURR_SYM[loan.payload.currency] || `${loan.payload.currency} `;
  const model = useMemo(
    () => buildLoanWorkspaceViewModel(loan, extraMonthly, now, decimals),
    [loan, extraMonthly, now, decimals],
  );
  const warning = model.schedule.warnings[0];
  // A settled section must not become pending again when switching loans.
  if (pendingSection === activeSection) setPendingSection(null);
  const pendingSectionLabel = SECTIONS.find(
    (section) => section.id === pendingSection,
  )?.label;
  const isSectionPending = pendingSection !== null;
  const isWorkspaceBusy = isSubmitting || isSectionPending;

  const selectSection = (section: LoanSection) => {
    if (section === activeSection) return;
    setPendingSection(section);
    onSectionChange(section);
  };

  const balance = formatMoney(model.outstanding, sym, decimals, numberFormat);
  const facts = [
    {
      label: "Next EMI",
      value: model.nextDue
        ? formatMoney(model.nextDue.emi, sym, decimals, numberFormat)
        : "None",
      sub: model.nextDue ? loanDate(model.nextDue.due_date) : "No upcoming due",
      icon: CalendarClock,
    },
    {
      label: "Monthly EMI",
      value: formatMoney(loan.payload.monthly_emi, sym, decimals, numberFormat),
      sub: "Current payment",
      icon: WalletCards,
    },
    {
      label: "Rate",
      value: `${model.currentAnnualRate}%`,
      sub: loan.payload.interest_type,
      icon: Percent,
    },
    {
      label: "Interest left",
      value: formatMoney(model.remainingInterest, sym, decimals, numberFormat),
      sub: "Projected",
      icon: WalletCards,
    },
  ];

  const updatePayments = async (payments: EmiLoan["payload"]["payments"]) => {
    await onUpdate({ ...loan.payload, payments });
  };
  const updateAdjustments = async (
    rate_adjustments: EmiLoan["payload"]["rate_adjustments"],
  ) => {
    await onUpdate({ ...loan.payload, rate_adjustments });
  };
  const updateDocuments = async (
    documents: EmiLoan["payload"]["documents"],
  ) => {
    await onUpdate({ ...loan.payload, documents });
  };

  return (
    <article className="min-w-0 space-y-5">
      <header className="sticky top-[calc(3rem+env(safe-area-inset-top))] lg:top-0 z-20 flex items-center gap-3 bg-zinc-950/95 py-2 backdrop-blur 2xl:static">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to loans"
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl border border-zinc-800 bg-[var(--surface)] text-zinc-300 hover:text-zinc-50 hover:border-zinc-600",
            pressableClass(),
          )}
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </button>
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <h2 className="text-lg font-bold leading-tight tracking-tight text-zinc-50 sm:text-2xl">
            {loan.payload.title}
          </h2>
          <p className="mt-1 text-sm capitalize text-zinc-400">
            {loan.payload.lender_name ? `${loan.payload.lender_name} · ` : ""}
            {loan.payload.category} · {model.effectiveStatus}
          </p>
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label="Edit loan"
          className={cn(
            "flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-zinc-50 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-zinc-200",
            pressableClass(),
          )}
        >
          <Edit3 aria-hidden="true" className="size-4" />
          <span className="hidden sm:inline">Edit loan</span>
          <span className="sm:hidden">Edit</span>
        </button>
      </header>

      <section className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <BalancePanel>
          <div className="min-w-0 space-y-6 p-5 sm:p-7">
            <div>
              <p className="text-sm font-medium opacity-85">Balance left</p>
              <h3
                data-financial-value="loan-balance"
                className={cn(
                  financialValueClass(balance, "hero"),
                  "mt-1 text-inherit",
                )}
              >
                {balance}
              </h3>
              <p className="mt-2 text-sm font-semibold text-[var(--ink-chart)]">
                {model.progressPercent}% of principal repaid
              </p>
            </div>
            <PayoffRunway
              startDate={loan.payload.start_date}
              today={now}
              progressPercent={model.progressPercent}
              baselinePayoffDate={model.baselinePayoffDate}
              simulatedPayoffDate={model.simulatedPayoffDate}
              monthsSaved={model.tenureSavedMonths}
              extraMonthlyLabel={formatMoney(
                extraMonthly,
                sym,
                decimals,
                numberFormat,
              )}
              warning={warning}
            />
          </div>
        </BalancePanel>
        <dl className="surface grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-3 gap-y-5 p-4 sm:grid-cols-2 sm:p-6">
          {facts.map((fact) => (
            <div
              key={fact.label}
              className="min-w-0 self-center [overflow-wrap:anywhere]"
            >
              <dt className="mb-1.5 flex items-center gap-2 text-[13px] font-medium text-zinc-400">
                <fact.icon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-accent"
                />
                {fact.label}
              </dt>
              <dd className="text-lg font-bold tracking-tight text-zinc-50 sm:text-xl">
                {fact.value}
              </dd>
              <dd className="mt-1 text-xs capitalize text-zinc-400">
                {fact.sub}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="sm:hidden">
        <label htmlFor="loan-section-mobile" className="sr-only">
          Loan section
        </label>
        <select
          id="loan-section-mobile"
          value={activeSection}
          onChange={(event) => selectSection(event.target.value as LoanSection)}
          className="min-h-[44px] w-full rounded-md border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-base font-bold text-zinc-100 outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent/20"
        >
          {SECTIONS.map((section) => (
            <option key={section.id} value={section.id}>
              {section.label}
            </option>
          ))}
        </select>
      </div>

      <div
        role="tablist"
        aria-label="Loan sections"
        className="hidden border-b border-zinc-800 sm:flex sm:flex-wrap sm:gap-1"
      >
        {SECTIONS.map((section) => (
          <button
            key={section.id}
            type="button"
            role="tab"
            aria-selected={activeSection === section.id}
            aria-controls={`emi-section-${section.id}`}
            onClick={() => selectSection(section.id)}
            className={cn(
              "min-h-[44px] border-b-2 px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
              pressableClass(),
              activeSection === section.id
                ? "border-accent text-zinc-50"
                : "border-transparent text-zinc-400 hover:text-zinc-100",
            )}
          >
            {section.label}
          </button>
        ))}
      </div>

      <div className="relative">
        {isWorkspaceBusy && (
          <div
            role="status"
            aria-live="polite"
            className="mb-3 flex items-center gap-2 rounded-lg border border-accent/20 bg-accent/10 px-4 py-3 text-sm font-bold text-accent"
          >
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full border-2 border-accent/25 border-t-accent motion-safe:animate-spin"
            />
            {isSubmitting
              ? "Saving loan updates…"
              : `Loading ${pendingSectionLabel ?? "section"}…`}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={`${loan._id}-${activeSection}`}
            id={`emi-section-${activeSection}`}
            role="tabpanel"
            aria-busy={isWorkspaceBusy}
            className={cn(
              "min-w-0 will-change-transform",
              isSectionPending && "pointer-events-none opacity-75",
            )}
            initial={{ opacity: 0, y: 10, scale: 0.995 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.995 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {activeSection === "overview" && (
              <LoanOverviewTab
                loan={loan}
                baselineSchedule={model.schedule}
                simulatedSchedule={model.simulatedSchedule}
                extraMonthly={extraMonthly}
                setExtraMonthly={setExtraMonthly}
                sym={sym}
                numberFormat={numberFormat}
                decimals={decimals}
                interestSavedTotal={model.interestSaved}
                tenureSaved={model.tenureSavedMonths}
              />
            )}
            {activeSection === "insights" && (
              <LoanAnalysis
                loan={loan}
                schedule={model.schedule}
                currencySymbol={sym}
                numberFormat={numberFormat}
                decimals={decimals}
              />
            )}
            {activeSection === "schedule" && (
              <ScheduleTable
                schedule={model.schedule}
                currencySymbol={sym}
                decimals={decimals}
                numberFormat={numberFormat}
                onExportCSV={() => {
                  const csv = toCSV(model.schedule.rows);
                  downloadTextFile(
                    `${loan.payload.title}_schedule.csv`,
                    csv,
                    "text/csv",
                  );
                }}
                onPrintPDF={() => {
                  exportSchedulePDF(
                    loan.payload.title,
                    model.schedule,
                    sym,
                    decimals,
                    numberFormat,
                  );
                }}
              />
            )}
            {activeSection === "activity" && (
              <ActivityTab
                loan={loan}
                currencySymbol={sym}
                decimals={decimals}
                numberFormat={numberFormat}
                isSubmitting={isSubmitting}
                onUpdatePayments={updatePayments}
                onUpdateAdjustments={updateAdjustments}
              />
            )}
            {activeSection === "documents" && (
              <DocumentList
                documents={loan.payload.documents}
                isSubmitting={isSubmitting}
                onAdd={async (document) => {
                  await updateDocuments([...loan.payload.documents, document]);
                }}
                onDelete={async (index) => {
                  const next = [...loan.payload.documents];
                  next.splice(index, 1);
                  await updateDocuments(next);
                }}
              />
            )}
          </motion.section>
        </AnimatePresence>
      </div>
    </article>
  );
}
