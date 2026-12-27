"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useLayoutEffect,
  useRef,
} from "react";
import { ChevronDown, Plus, RotateCcw, CircleCheckBig } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import type { EmiLoan, EmiTrackerSettings } from "./types";
import { getLoanCards } from "./lib/emi-utils";
import {
  buildPortfolioViewModel,
  type LoanSection,
  type PortfolioStatusFilter,
} from "./lib/emi-view-model";
import PortfolioHero from "./components/PortfolioHero";
import LoanFilters from "./components/LoanFilters";
import LoanList from "./components/LoanList";
import LoanDetails from "./components/LoanDetails";
import EmiEntryDialog from "./components/EmiEntryDialog";
import LoanEditor from "./components/LoanEditor";
import { cn } from "@/lib/utils";

const DEFAULTS: EmiTrackerSettings = {
  defaultCurrency: "INR",
  defaultDueDayOfMonth: 5,
  roundingDecimals: 2,
  numberFormat: "indian",
  defaultRecastStrategy: "keep_emi_adjust_tenure",
  categories: ["Home", "Car", "Education", "Personal", "Other"],
};

const VALID_SECTIONS: LoanSection[] = [
  "overview",
  "insights",
  "schedule",
  "activity",
  "documents",
];

const PRESSABLE =
  "transition-all duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100";

function isLoanSection(value: string | null): value is LoanSection {
  return !!value && VALID_SECTIONS.includes(value as LoanSection);
}

export default function EmiTrackerAdminView() {
  const root = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const { settings: rawSettings } = useModuleSettings<EmiTrackerSettings>(
    "emi-tracker",
    DEFAULTS,
  );
  const settings = useMemo(
    () => ({ ...DEFAULTS, ...rawSettings }),
    [rawSettings],
  );

  const [loans, setLoans] = useState<EmiLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editLoan, setEditLoan] = useState<EmiLoan | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [closedLoansExpanded, setClosedLoansExpanded] = useState<
    boolean | null
  >(null);
  const [pendingNavigationLabel, setPendingNavigationLabel] = useState<
    string | null
  >(null);
  const [statusFilter, setStatusFilter] =
    useState<PortfolioStatusFilter>("active");
  const [now] = useState(() => new Date());

  const selectedId = searchParams.get("loan");
  const sectionParam = searchParams.get("section");
  const activeSection: LoanSection = isLoanSection(sectionParam)
    ? sectionParam
    : "overview";

  const setUrlState = useCallback(
    (
      updates: { loan?: string | null; section?: LoanSection | null },
      mode: "push" | "replace" = "push",
    ) => {
      const params = new URLSearchParams(searchParams.toString());
      if ("loan" in updates) {
        if (updates.loan) params.set("loan", updates.loan);
        else params.delete("loan");
      }
      if ("section" in updates) {
        if (updates.section) params.set("section", updates.section);
        else params.delete("section");
      }
      const query = params.toString();
      const href = query ? `/admin/emi-tracker?${query}` : "/admin/emi-tracker";
      // Loans and sections are already local. Keep Back/Forward without
      // waiting for a server navigation to re-render the same module.
      if (mode === "replace") window.history.replaceState(null, "", href);
      else window.history.pushState(null, "", href);
    },
    [searchParams],
  );

  const fetchLoans = useCallback(
    async ({ keepExisting = false }: { keepExisting?: boolean } = {}) => {
      try {
        if (!keepExisting) setLoading(true);
        setFetchError(null);
        const res = await fetch("/api/content?module_type=emi_loan");
        const data = await res.json();
        if (!data.success) {
          throw new Error(data.error || "Loans could not be loaded");
        }
        setLoans(data.data);
      } catch {
        setFetchError("Loans could not be loaded");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchLoans();
  }, [fetchLoans]);

  const selectedLoan = useMemo(
    () => loans.find((loan) => loan._id === selectedId) ?? null,
    [loans, selectedId],
  );

  useEffect(() => {
    if (!loading && selectedId && loans.length > 0 && !selectedLoan) {
      setUrlState({ loan: null, section: null }, "replace");
      setFetchError("Loan not found. Showing your portfolio.");
    }
  }, [loading, loans.length, selectedId, selectedLoan, setUrlState]);

  useEffect(() => {
    setPendingNavigationLabel(null);
  }, [selectedId, activeSection]);

  useLayoutEffect(() => {
    root.current?.closest("main")?.scrollTo?.(0, 0);
  }, [selectedId]);

  const portfolioModel = useMemo(
    () => buildPortfolioViewModel(loans, now, settings.roundingDecimals),
    [loans, now, settings.roundingDecimals],
  );

  const allLoanCards = useMemo(
    () => getLoanCards(loans, now, "", settings.roundingDecimals),
    [loans, now, settings.roundingDecimals],
  );
  const matchingLoanCards = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return allLoanCards;
    return allLoanCards.filter(
      ({ loan }) =>
        loan.payload.title.toLowerCase().includes(query) ||
        loan.payload.lender_name?.toLowerCase().includes(query),
    );
  }, [allLoanCards, searchQuery]);
  const activeLoanCards = useMemo(
    () =>
      matchingLoanCards.filter(
        ({ effectiveStatus }) => effectiveStatus === "active",
      ),
    [matchingLoanCards],
  );
  const closedLoanCards = useMemo(
    () =>
      matchingLoanCards.filter(
        ({ effectiveStatus }) => effectiveStatus === "closed",
      ),
    [matchingLoanCards],
  );
  const nonClosedLoanCards = useMemo(
    () =>
      matchingLoanCards.filter(
        ({ effectiveStatus }) => effectiveStatus !== "closed",
      ),
    [matchingLoanCards],
  );
  const primaryLoanCards =
    statusFilter === "all"
      ? nonClosedLoanCards
      : statusFilter === "active"
        ? activeLoanCards
        : closedLoanCards;
  const showClosedSection =
    statusFilter !== "closed" && closedLoanCards.length > 0;
  const changeQuery = (query: string) => {
    setSearchQuery(query);
    setClosedLoansExpanded(null);
  };
  const changeStatus = (status: PortfolioStatusFilter) => {
    setStatusFilter(status);
    setClosedLoansExpanded(null);
  };
  const showClosedLoans =
    closedLoansExpanded ??
    (statusFilter === "all" ||
      searchQuery.trim().length > 0 ||
      allLoanCards.find(({ loan }) => loan._id === selectedLoan?._id)
        ?.effectiveStatus === "closed");
  const filterCounts = useMemo(
    () => ({
      active: portfolioModel.activeCount,
      closed: portfolioModel.closedCount,
      all: portfolioModel.allCount,
    }),
    [
      portfolioModel.activeCount,
      portfolioModel.allCount,
      portfolioModel.closedCount,
    ],
  );

  const openCreate = () => {
    setEditLoan(null);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const openEdit = (loan: EmiLoan) => {
    setEditLoan(loan);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const handleSaveLoan = async (payload: EmiLoan["payload"]) => {
    setIsSaving(true);
    setFormError(null);
    try {
      const method = editLoan ? "PUT" : "POST";
      const url = editLoan ? `/api/content/${editLoan._id}` : "/api/content";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editLoan
            ? { payload }
            : { module_type: "emi_loan", payload, is_public: false },
        ),
      });
      const data = await res.json();
      if (!data.success) {
        setFormError(data.error || "Changes were not saved. Try again.");
        return;
      }

      await fetchLoans({ keepExisting: true });
      setIsEditorOpen(false);
      setEditLoan(null);
      // PUT acknowledges the update without returning the loan.
      if (!editLoan)
        setUrlState({ loan: data.data._id, section: "overview" }, "replace");
    } catch {
      setFormError("Changes were not saved. Try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateLoanPayload = async (payload: EmiLoan["payload"]) => {
    if (!selectedLoan) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/content/${selectedLoan._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Update failed");
      setLoans((prev) =>
        prev.map((loan) =>
          loan._id === selectedLoan._id ? { ...loan, payload } : loan,
        ),
      );
    } catch {
      setFetchError("Changes were not saved. Try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return <AdminModuleSkeleton />;

  const hasSelectedView = !!selectedLoan;
  const selectLoan = (id: string) => {
    if (id === selectedId && activeSection === "overview") return;
    const loanTitle =
      allLoanCards.find(({ loan }) => loan._id === id)?.loan.payload.title ??
      "loan";
    setPendingNavigationLabel(`Opening ${loanTitle}...`);
    setUrlState({ loan: id, section: "overview" });
  };
  const emptyAction = () => {
    if (loans.length === 0) openCreate();
    else {
      setSearchQuery("");
      changeStatus("all");
    }
  };
  const emptyTitle =
    loans.length === 0
      ? "Track your first loan"
      : statusFilter === "active" &&
          searchQuery.trim().length === 0 &&
          closedLoanCards.length > 0
        ? "No active loans"
        : "No matching loans";
  const emptyBody =
    loans.length === 0
      ? "Add a loan to track balances, payments, interest, and your projected payoff date."
      : statusFilter === "active" &&
          searchQuery.trim().length === 0 &&
          closedLoanCards.length > 0
        ? "Closed loans are kept below for history."
        : "Try another search or show all loans.";
  const emptyActionLabel =
    loans.length === 0 ? "Add your first loan" : "Clear filters";
  const onlyClosedResults =
    showClosedSection &&
    primaryLoanCards.length === 0 &&
    (statusFilter === "all" || searchQuery.trim().length > 0);
  const primaryList = onlyClosedResults ? null : (
    <LoanList
      loanCards={primaryLoanCards}
      selectedId={selectedLoan?._id ?? null}
      onSelect={selectLoan}
      decimals={settings.roundingDecimals}
      numberFormat={settings.numberFormat}
      loading={false}
      variant={hasSelectedView ? "navigator" : "portfolio"}
      emptyTitle={emptyTitle}
      emptyBody={emptyBody}
      emptyActionLabel={emptyActionLabel}
      onEmptyAction={emptyAction}
    />
  );
  const closedLoansSection = showClosedSection ? (
    <section className="space-y-4" aria-label="Closed loans">
      <button
        type="button"
        aria-expanded={showClosedLoans}
        aria-controls={showClosedLoans ? "closed-loans-panel" : undefined}
        aria-label={`Closed loans ${closedLoanCards.length}`}
        onClick={() => setClosedLoansExpanded(!showClosedLoans)}
        className={cn(
          "flex min-h-16 w-full items-center gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 text-left text-sm hover:border-zinc-700 sm:px-5",
          PRESSABLE,
        )}
      >
        <CircleCheckBig
          aria-hidden="true"
          className="size-5 shrink-0 text-zinc-400"
        />
        <span className="font-semibold text-zinc-200">Closed loans</span>
        <span className="rounded-md bg-zinc-800/60 px-2 py-0.5 text-xs font-semibold text-zinc-300">
          {closedLoanCards.length}
        </span>
        <span className="ml-auto flex items-center gap-3 text-zinc-400">
          {!hasSelectedView && (
            <span className="hidden text-[13px] sm:inline">
              {showClosedLoans ? "Hide history" : "Show history"}
            </span>
          )}
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-200 ease-out motion-reduce:transition-none",
              showClosedLoans && "rotate-180",
            )}
          />
        </span>
      </button>
      {showClosedLoans && (
        <div id="closed-loans-panel">
          <LoanList
            loanCards={closedLoanCards}
            selectedId={selectedLoan?._id ?? null}
            onSelect={selectLoan}
            decimals={settings.roundingDecimals}
            numberFormat={settings.numberFormat}
            loading={false}
            variant={hasSelectedView ? "navigator" : "portfolio"}
          />
        </div>
      )}
    </section>
  ) : null;

  return (
    <div ref={root} className="space-y-5 tabular-nums">
      {!hasSelectedView && (
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
              EMI Tracker
            </h1>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-zinc-50 px-4 py-2 text-sm font-semibold text-zinc-950 shadow-sm hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70",
              PRESSABLE,
            )}
          >
            <Plus className="h-4 w-4" />
            Add loan
          </button>
        </header>
      )}

      {fetchError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-warning/20 bg-warning/10 p-4 text-warning sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-bold">{fetchError}</p>
            <p className="text-sm opacity-80">
              Check your connection and try again.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchLoans({ keepExisting: loans.length > 0 })}
            className={cn(
              "flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-warning/30 px-4 py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning",
              PRESSABLE,
            )}
          >
            <RotateCcw className="h-4 w-4" />
            Retry
          </button>
        </div>
      )}

      {pendingNavigationLabel && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-lg border border-accent/20 bg-accent/10 px-4 py-3 text-sm font-bold text-accent"
        >
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 rounded-full border-2 border-accent/25 border-t-accent motion-safe:animate-spin"
          />
          {pendingNavigationLabel}
        </div>
      )}

      {!selectedLoan ? (
        <div className="@container min-w-0 space-y-4 [overflow-wrap:anywhere]">
          {loans.length > 0 && (
            <>
              <PortfolioHero
                model={portfolioModel}
                defaultCurrency={settings.defaultCurrency}
                decimals={settings.roundingDecimals}
                numberFormat={settings.numberFormat}
              />
              <LoanFilters
                query={searchQuery}
                onQueryChange={changeQuery}
                status={statusFilter}
                onStatusChange={changeStatus}
                counts={filterCounts}
              />
            </>
          )}
          {primaryList}
          {closedLoansSection}
        </div>
      ) : (
        <div className="grid gap-6 2xl:grid-cols-[288px_minmax(0,1fr)]">
          <aside className="hidden min-w-0 space-y-4 [overflow-wrap:anywhere] 2xl:sticky 2xl:top-6 2xl:block 2xl:self-start">
            <LoanFilters
              query={searchQuery}
              onQueryChange={changeQuery}
              status={statusFilter}
              onStatusChange={changeStatus}
              counts={filterCounts}
              density="navigator"
            />
            {primaryList}
            {closedLoansSection}
          </aside>
          <div className="min-w-0">
            <LoanDetails
              key={selectedLoan._id}
              loan={selectedLoan}
              settings={settings}
              isSubmitting={isSaving}
              activeSection={activeSection}
              onSectionChange={(section) => setUrlState({ section }, "replace")}
              onBack={() => setUrlState({ loan: null, section: null })}
              onUpdate={handleUpdateLoanPayload}
              onEdit={() => openEdit(selectedLoan)}
            />
          </div>
        </div>
      )}

      <EmiEntryDialog
        isOpen={isEditorOpen}
        title={editLoan ? "Edit loan" : "Add loan"}
        description="Enter the terms from your lender."
        onClose={() => {
          setIsEditorOpen(false);
          setEditLoan(null);
        }}
      >
        <LoanEditor
          editLoan={editLoan}
          settings={settings}
          isSaving={isSaving}
          formError={formError}
          onClose={() => {
            setIsEditorOpen(false);
            setEditLoan(null);
          }}
          onSubmit={handleSaveLoan}
        />
      </EmiEntryDialog>
    </div>
  );
}
