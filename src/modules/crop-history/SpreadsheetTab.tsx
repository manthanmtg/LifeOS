"use client";

import { aggregateSourceValues, usesAverage } from "./lib/source-aggregates";

import { useMemo, useState, useEffect, useRef } from "react";

import {
  AlertTriangle,
  Plus,
  Save,
  RefreshCw,
  Trash2,
  X,
  MessageSquare,
  TrendingUp,
  TrendingDown,
  GripVertical,
  Eye,
  Pencil,
  Lock,
  LockOpen,
} from "lucide-react";
import { createPortal } from "react-dom";
import { Reorder } from "framer-motion";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { cn } from "@/lib/utils";
import { calculatePeriod } from "./lib/period-values";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Toast, { ToastType } from "@/components/ui/Toast";
import { CropDownloadMenu } from "./components/CropDownloadMenu";
import { CropDownloadDialog } from "./components/CropDownloadDialog";
import { HarvestSpreadsheet } from "./components/HarvestSpreadsheet";
import { CropPicker } from "./components/CropArtwork";
import {
  emptyPeriod,
  periodChanged,
  formatCalcValue,
  formatNum,
  withSourceValue,
  type PeriodData,
} from "./lib/period-data";
import type { CropExportFormat } from "./lib/export-data";

import type {
  AreaDef,
  CalcFieldDef,
  CropConfig,
  FieldDef,
  SourceFieldDef,
} from "./AdminView";

interface CropRecord {
  version?: string;
  _id: string;
  payload: {
    crop_id: string;
    schedule_period: string;
    source_data: Record<string, Record<string, number>>;
    summary_data: Record<string, number>;
    notes?: string;
  };
}

type LocalData = Record<string, PeriodData>;

interface SpreadsheetTabProps {
  activeCrop: CropConfig | undefined;
  crops: CropConfig[];
  areas: AreaDef[];
  records: CropRecord[];
  schedulePeriods: string[];
  setActiveCropId: (id: string) => void;
  onReorderPeriods: (newOrder: string[]) => void;
  onRefresh: () => Promise<CropRecord[]>;
  exportBlockedReason?: string | null;
  openSettings?: () => void;
  recordsError?: string | null;
  orderSaving?: boolean;
  compact?: boolean;
  onConfigure?: (mode: "edit" | "add") => void;
  navigation?: {
    season?: string;
    selectSeason?: (value: string | null) => void;
    period: string | null;
    openPeriod: (period: string) => void;
    closePeriod: () => void;
  };
}

function YoYBadge({
  current,
  previous,
}: {
  current: number;
  previous: number;
}) {
  if (!previous || previous === 0) return null;
  const pct = ((current - previous) / previous) * 100;
  if (Math.abs(pct) < 0.1) return null;
  const isUp = pct > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium px-1 py-0.5 rounded ml-1",
        isUp ? "text-success bg-success/10" : "text-danger bg-danger/10",
      )}
    >
      {isUp ? (
        <TrendingUp className="w-2.5 h-2.5" />
      ) : (
        <TrendingDown className="w-2.5 h-2.5" />
      )}
      {isUp ? "+" : ""}
      {pct.toFixed(1)}%
    </span>
  );
}

export function SpreadsheetTab({
  activeCrop,
  crops,
  areas,
  records,
  schedulePeriods: externalPeriods,
  setActiveCropId,
  onReorderPeriods,
  onRefresh,
  exportBlockedReason = null,
  openSettings,
  recordsError,
  orderSaving,
  navigation,
  compact,
  onConfigure,
}: SpreadsheetTabProps) {
  const [matrix, setMatrix] = useState(false);
  const harvestNavigation =
    compact || !matrix || navigation?.period ? navigation : undefined;
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [drafts, setDrafts] = useState<LocalData>({});
  const [isSaving, setIsSaving] = useState(false);
  const [savingPeriod, setSavingPeriod] = useState<string | null>(null);
  const [showAddPeriod, setShowAddPeriod] = useState(false);
  const [newPeriodValue, setNewPeriodValue] = useState("");

  const [lockStatus, setLockStatus] = useState<{
    cropId: string;
    periods: string[] | null;
  }>();
  const [lockRefresh, setLockRefresh] = useState(0);
  const [changingLock, setChangingLock] = useState(false);
  const cropId = activeCrop?.id;
  const lockedPeriods = useMemo(
    () => new Set(lockStatus?.cropId === cropId ? lockStatus?.periods : []),
    [cropId, lockStatus],
  );
  const lockStatusReady =
    lockStatus?.cropId === cropId && Array.isArray(lockStatus?.periods);
  const lockStatusFailed =
    lockStatus?.cropId === cropId && lockStatus?.periods === null;

  const [exportFormat, setExportFormat] = useState<CropExportFormat | null>(
    null,
  );

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => void;
    variant?: "danger" | "warning";
  }>({
    isOpen: false,
    title: "",
    description: "",
    onConfirm: () => {},
  });

  const [toastState, setToastState] = useState<{
    isVisible: boolean;
    message: string;
    type: ToastType;
  }>({
    isVisible: false,
    message: "",
    type: "success",
  });

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const showToast = (message: string, type: ToastType = "success") => {
    setToastState({ isVisible: true, message, type });
  };

  useEffect(() => {
    if (!cropId) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ crop_id: cropId });
    void (async () => {
      try {
        const response = await fetch(
          `/api/crop-history/period-locks?${query}`,
          {
            signal: controller.signal,
            cache: "no-store",
          },
        );
        if (!response.ok) throw new Error("Failed to load period locks");
        const { data } = await response.json();
        if (!controller.signal.aborted)
          setLockStatus({ cropId, periods: data });
      } catch {
        if (!controller.signal.aborted)
          setLockStatus({ cropId, periods: null });
      }
    })();
    return () => controller.abort();
  }, [cropId, lockRefresh]);

  // Overlay only changed columns, so refreshing a saved period never erases
  // edits in the other columns.
  const savedData = useMemo(() => {
    const newData: LocalData = {};
    records.forEach((r: CropRecord) => {
      newData[r.payload.schedule_period] = {
        _id: r._id,
        source_data: r.payload.source_data || {},
        summary_data: r.payload.summary_data || {},
        notes: r.payload.notes || "",
      };
    });
    return newData;
  }, [records]);
  const localData = { ...savedData, ...drafts };
  const schedulePeriods = useMemo(() => {
    const added = Object.keys(drafts).filter(
      (period) => !externalPeriods.includes(period),
    );
    return added.length
      ? [...externalPeriods, ...added].sort()
      : externalPeriods;
  }, [externalPeriods, drafts]);
  const changedPeriods = Object.keys(drafts);
  const hasUnsavedChanges = changedPeriods.length > 0;
  const canSaveAll = changedPeriods.some(
    (period) => !lockedPeriods.has(period),
  );
  useUnsavedChanges(hasUnsavedChanges || Boolean(newPeriodValue.trim()));

  function updateDraft(period: string, data?: PeriodData) {
    setDrafts((prev) => {
      const next = { ...prev };
      if (data && periodChanged(data, savedData[period])) next[period] = data;
      else delete next[period];
      return next;
    });
  }

  const showHarvest = Boolean(harvestNavigation);

  // Scroll to right by default when periods or active crop changes
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft =
        scrollContainerRef.current.scrollWidth;
    }
  }, [schedulePeriods.length, activeCrop, showHarvest]);

  const areaIds = useMemo(
    () => (areas || []).map((a: AreaDef) => a.id),
    [areas],
  );

  if (!crops?.length) {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center py-8 shadow-sm lg:py-12">
        <AlertTriangle className="w-10 h-10 text-warning mx-auto mb-3 opacity-80" />
        <h3 className="text-lg font-medium text-zinc-200">
          No Crop Types Found
        </h3>
        <p className="text-zinc-500 mt-1">
          Please configure your crops and areas in the Crop Settings tab first.
        </p>
        {openSettings && (
          <button
            type="button"
            onClick={openSettings}
            className="mt-4 min-h-11 rounded-xl bg-success/15 px-4 text-sm font-semibold text-success"
          >
            Open Settings
          </button>
        )}
      </div>
    );
  }

  if (!activeCrop) return null;

  const handlePeriodLock = (period: string) => {
    const locked = !lockedPeriods.has(period);
    const action = locked ? "Lock" : "Unlock";
    setConfirmState({
      isOpen: true,
      title: `${action} ${period}?`,
      description: locked
        ? `This makes ${activeCrop.name} records for ${period} read-only in Crop History and the CLI.`
        : `This allows changes to ${activeCrop.name} records for ${period} again.`,
      confirmLabel: action,
      variant: "warning",
      onConfirm: async () => {
        setChangingLock(true);
        try {
          const response = await fetch("/api/crop-history/period-locks", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              crop_id: activeCrop.id,
              schedule_period: period,
              locked,
            }),
          });
          const result = await response.json();
          if (!response.ok)
            throw new Error(
              result.error || "Could not change the period lock.",
            );
          setLockStatus((current) => {
            if (current?.cropId !== activeCrop.id || !current.periods)
              return current;
            const periods = new Set(current.periods);
            if (result.data.locked) periods.add(period);
            else periods.delete(period);
            return { ...current, periods: [...periods] };
          });
          showToast(`${locked ? "Locked" : "Unlocked"} ${period}.`);
        } catch (error) {
          showToast(
            error instanceof Error
              ? error.message
              : "Could not change the period lock.",
            "error",
          );
          setLockRefresh((value) => value + 1);
        } finally {
          setChangingLock(false);
        }
      },
    });
  };

  const requireSuccessfulWrite = async (
    response: Response,
    fallback: string,
  ) => {
    if (response.ok) return;
    if (response.status === 409) setLockRefresh((value) => value + 1);
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || fallback);
  };

  const handleSourceChange = (
    period: string,
    areaId: string,
    field: SourceFieldDef,
    value: string,
  ) => {
    updateDraft(
      period,
      withSourceValue(localData[period] ?? emptyPeriod(), areaId, field, value),
    );
  };

  const handleSummaryChange = (
    period: string,
    fieldId: string,
    value: string,
  ) => {
    const data = localData[period] ?? emptyPeriod();
    updateDraft(period, {
      ...data,
      summary_data: {
        ...data.summary_data,
        [fieldId]: value === "" ? "" : Number(value),
      },
    });
  };

  const handleNotesChange = (period: string, notes: string) => {
    updateDraft(period, { ...(localData[period] ?? emptyPeriod()), notes });
  };

  const handleSavePeriod = async (
    period: string,
    draft?: PeriodData,
    { batch = false, quick = false }: { batch?: boolean; quick?: boolean } = {},
  ) => {
    const periodData = draft ?? drafts[period];
    if (
      !periodData ||
      lockedPeriods.has(period) ||
      !periodChanged(periodData, savedData[period])
    )
      return false;
    setSavingPeriod(period);
    setIsSaving(true);
    try {
      const payload = {
        crop_id: activeCrop.id,
        schedule_period: period,
        source_data: periodData.source_data,
        summary_data: periodData.summary_data,
        notes: periodData.notes || "",
      };
      const method = periodData._id ? "PUT" : "POST";
      const url = periodData._id
        ? `/api/content/${periodData._id}`
        : "/api/content";
      const reqBody = periodData._id
        ? { payload }
        : { module_type: "crop_history", is_public: false, payload };
      const version = quick
        ? records.find((r) => r._id === periodData._id)?.version
        : undefined;
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(version ? { "If-Match": version } : {}),
        },
        body: JSON.stringify(reqBody),
      });
      if (quick && res.status === 409) {
        setLockRefresh((value) => value + 1);
        await onRefresh();
        showToast(
          "This period changed. Check the refreshed values before editing again.",
          "error",
        );
        return false;
      }
      await requireSuccessfulWrite(res, "Failed to save records.");
      await onRefresh();
      if (!draft)
        setDrafts((current) => {
          if (current[period] !== periodData) return current;
          const next = { ...current };
          delete next[period];
          return next;
        });
      showToast(`Saved ${period} successfully`);
      return true;
    } catch (e) {
      console.error("Save failed", e);
      showToast(
        e instanceof Error ? e.message : "Failed to save records.",
        "error",
      );
      return false;
    } finally {
      if (!batch) setIsSaving(false);
      setSavingPeriod(null);
    }
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      for (const period of changedPeriods) {
        if (
          !lockedPeriods.has(period) &&
          !(await handleSavePeriod(period, undefined, { batch: true }))
        )
          break;
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddPeriod = () => {
    const val = newPeriodValue.trim();
    if (val && !schedulePeriods.includes(val)) {
      updateDraft(val, emptyPeriod());
    }
    setNewPeriodValue("");
    setShowAddPeriod(false);
  };

  const handleDeletePeriod = (period: string, onDeleted?: () => void) => {
    if (lockedPeriods.has(period)) return;
    setConfirmState({
      isOpen: true,
      title: "Delete Period",
      description: `Delete period "${period}"? This will remove the data permanently.`,
      onConfirm: async () => {
        const periodData = localData[period];
        if (periodData?._id) {
          setIsSaving(true);
          try {
            const res = await fetch(`/api/content/${periodData._id}`, {
              method: "DELETE",
            });
            await requireSuccessfulWrite(res, "Failed to delete period.");
            await onRefresh();
            showToast(`Deleted period ${period}`);
          } catch (e) {
            console.error("Delete failed", e);
            showToast(
              e instanceof Error ? e.message : "Failed to delete period.",
              "error",
            );
            return;
          } finally {
            setIsSaving(false);
          }
        }
        updateDraft(period);
        onDeleted?.();
      },
      variant: "danger",
    });
  };

  const calculate = (data?: PeriodData) =>
    calculatePeriod(activeCrop, areaIds, data);
  const getCalcResults = (period: string) => calculate(localData[period]);

  const getSourceFieldAggregate = (period: string, field: SourceFieldDef) => {
    const result = aggregateSourceValues(
      field,
      areaIds,
      localData[period]?.source_data,
    );
    return usesAverage(field) ? result.value : (result.value ?? 0);
  };

  const downloadMenu = (hasDrafts = false) => {
    const disabledReason =
      exportBlockedReason ||
      (hasDrafts || hasUnsavedChanges
        ? "Save your changes before downloading."
        : isSaving
          ? "Wait for saving to finish before downloading."
          : !externalPeriods.length
            ? "There are no saved periods to download."
            : null);
    return (
      <CropDownloadMenu
        disabled={Boolean(disabledReason)}
        disabledReason={disabledReason}
        onChoose={setExportFormat}
      />
    );
  };

  const confirmation = (
    <ConfirmDialog
      isOpen={confirmState.isOpen}
      title={confirmState.title}
      description={confirmState.description}
      confirmLabel={confirmState.confirmLabel}
      onConfirm={confirmState.onConfirm}
      onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
      variant={confirmState.variant}
    />
  );
  const toast = (
    <Toast
      message={toastState.message}
      type={toastState.type}
      isVisible={toastState.isVisible}
      onClose={() => setToastState({ ...toastState, isVisible: false })}
    />
  );

  const desktopSpreadsheet = !harvestNavigation && (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <CropPicker
          crops={crops}
          crop={activeCrop}
          onSelect={setActiveCropId}
        />
        {navigation && (
          <button
            type="button"
            className="min-h-11 rounded-xl border border-zinc-800 px-3 text-sm disabled:opacity-50"
            disabled={isSaving || hasUnsavedChanges}
            onClick={() => setMatrix(false)}
          >
            Harvest records
          </button>
        )}
      </div>
      {/* Spreadsheet */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl shadow-sm overflow-hidden hidden lg:flex flex-col relative w-full">
        {/* Header */}
        <div className="p-3 md:p-5 flex flex-wrap flex-col sm:flex-row justify-between sm:items-center gap-3 bg-zinc-950/50 border-b border-zinc-800">
          <div className="flex items-center gap-3 min-w-0">
            <div>
              <h3 className="font-semibold text-zinc-100 text-base md:text-lg flex items-center gap-2">
                {activeCrop.name} Records
                <span className="text-xs text-zinc-500 font-normal">
                  ({schedulePeriods.length} periods)
                </span>
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5 hidden sm:block">
                {mode === "view"
                  ? "View totals and track period-over-period changes."
                  : "Edit yields, then save when done."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* View / Edit toggle */}
            <div className="flex items-center bg-zinc-800 rounded-lg border border-zinc-700 p-0.5">
              <button
                type="button"
                aria-pressed={mode === "view"}
                onClick={() => setMode("view")}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all focus-visible:outline-2 focus-visible:outline-accent",
                  mode === "view"
                    ? "bg-zinc-700 text-zinc-100 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-300",
                )}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" /> View
              </button>
              <button
                type="button"
                aria-pressed={mode === "edit"}
                onClick={() => setMode("edit")}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all focus-visible:outline-2 focus-visible:outline-accent",
                  mode === "edit"
                    ? "bg-zinc-700 text-zinc-100 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-300",
                )}
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
              </button>
            </div>
            {lockStatusFailed && (
              <button
                type="button"
                onClick={() => setLockRefresh((value) => value + 1)}
                className="text-xs text-warning hover:underline"
              >
                Retry loading period locks
              </button>
            )}
            {downloadMenu()}

            {mode === "edit" && (
              <>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={isSaving || !canSaveAll}
                  className="text-xs md:text-sm font-medium bg-success-muted hover:bg-success text-zinc-50 px-3 md:px-4 py-2 rounded-xl flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
                >
                  {isSaving && !savingPeriod ? (
                    <RefreshCw
                      className="w-3.5 h-3.5 motion-safe:animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  Save All
                </button>
                {showAddPeriod ? (
                  <div className="flex items-center gap-2 bg-zinc-800 rounded-xl px-3 py-1.5 border border-zinc-700">
                    <input
                      autoFocus
                      aria-label="New period name"
                      value={newPeriodValue}
                      onChange={(e) => setNewPeriodValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleAddPeriod();
                        if (e.key === "Escape") setShowAddPeriod(false);
                      }}
                      placeholder="e.g. 2026-27"
                      className="w-24 md:w-28 bg-transparent text-sm text-zinc-100 outline-none placeholder-zinc-500 font-mono"
                    />
                    <button
                      type="button"
                      aria-label="Add period"
                      onClick={handleAddPeriod}
                      className="rounded p-1 text-success hover:text-success focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel adding period"
                      onClick={() => setShowAddPeriod(false)}
                      className="rounded p-1 text-zinc-500 hover:text-zinc-300 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddPeriod(true)}
                    className="text-xs md:text-sm font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 md:px-4 py-2 rounded-xl flex items-center gap-1.5 transition-colors border border-zinc-700"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />{" "}
                    <span className="hidden sm:inline">Add</span> Period
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Table */}
        <div
          ref={scrollContainerRef}
          className="relative isolate overflow-x-auto scroll-smooth"
        >
          <table className="w-max text-left text-sm whitespace-nowrap">
            <thead className="bg-zinc-900 text-zinc-400 border-b border-zinc-800">
              <Reorder.Group
                axis="x"
                values={schedulePeriods}
                onReorder={onReorderPeriods}
                as="tr"
              >
                <th className="px-2 md:px-4 py-2 md:py-3 font-medium border-r border-zinc-800 sticky left-0 bg-zinc-900 z-30 w-[120px] md:w-[200px] shadow-[4px_0_12px_rgba(0,0,0,0.5)] text-xs md:text-sm">
                  Metric / Area
                </th>
                {schedulePeriods.map((period: string) => (
                  <Reorder.Item
                    key={period}
                    value={period}
                    as="th"
                    className="px-2 md:px-4 py-2 md:py-3 font-medium text-center border-r border-zinc-800 bg-zinc-800/20 min-w-[150px] md:min-w-[180px] select-none"
                  >
                    <div className="flex justify-between items-center group/header">
                      <div className="flex items-center gap-1.5">
                        {mode === "edit" && (
                          <GripVertical className="w-3.5 h-3.5 text-zinc-600 cursor-grab active:cursor-grabbing opacity-0 group-hover/header:opacity-100 transition-opacity" />
                        )}
                        <span className="font-semibold text-zinc-200">
                          {period}
                        </span>
                        {localData[period]?._id && (
                          <button
                            type="button"
                            aria-label={`${lockedPeriods.has(period) ? "Unlock" : "Lock"} ${period}`}
                            title={
                              hasUnsavedChanges && !lockedPeriods.has(period)
                                ? "Save changes before locking a period"
                                : `${lockedPeriods.has(period) ? "Unlock" : "Lock"} ${period}`
                            }
                            disabled={
                              !lockStatusReady ||
                              changingLock ||
                              isSaving ||
                              (hasUnsavedChanges && !lockedPeriods.has(period))
                            }
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={() => handlePeriodLock(period)}
                            className={cn(
                              "rounded p-1 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40",
                              lockedPeriods.has(period)
                                ? "text-warning"
                                : "text-zinc-400",
                            )}
                          >
                            {lockedPeriods.has(period) ? (
                              <Lock className="size-3.5" aria-hidden="true" />
                            ) : (
                              <LockOpen
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        )}
                      </div>
                      {mode === "edit" && !lockedPeriods.has(period) && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Save ${period}`}
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={() => handleSavePeriod(period)}
                            disabled={isSaving || !drafts[period]}
                            className="rounded p-1 text-success hover:text-success focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40"
                            title="Save this period"
                          >
                            {savingPeriod === period ? (
                              <RefreshCw
                                className="w-3.5 h-3.5 motion-safe:animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Save
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${period}`}
                            onPointerDown={(event) => event.stopPropagation()}
                            disabled={isSaving}
                            onClick={() => handleDeletePeriod(period)}
                            className="rounded p-1 text-zinc-400 hover:text-danger focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40"
                            title="Delete period"
                          >
                            <Trash2
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      )}
                    </div>
                  </Reorder.Item>
                ))}
              </Reorder.Group>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {/* Per-area source fields */}
              {areas.map((area: AreaDef) => (
                <tr
                  key={`area-${area.id}`}
                  className="group hover:bg-zinc-800/30 transition-colors"
                >
                  <td className="px-2 md:px-4 py-2 md:py-3 border-r border-zinc-800 sticky left-0 bg-zinc-900 group-hover:bg-zinc-800 transition-colors z-20 align-top shadow-[4px_0_12px_rgba(0,0,0,0.5)]">
                    <div className="font-medium text-zinc-200 text-xs md:text-sm truncate">
                      {area.name}
                    </div>
                    <div className="text-xs text-zinc-600 font-mono hidden md:block">
                      {area.id}
                    </div>
                  </td>
                  {schedulePeriods.map((period: string, pIdx: number) => (
                    <td
                      key={`${area.id}-${period}`}
                      className="px-0 py-0 border-r border-zinc-800 align-top bg-zinc-950/20 min-w-[150px] md:min-w-[180px]"
                    >
                      <div className="flex flex-col h-full divide-y divide-zinc-800/50">
                        {activeCrop.sourceFields.map((f) => {
                          const val =
                            Number(
                              localData[period]?.source_data?.[area.id]?.[f.id],
                            ) || 0;
                          const prevPeriod =
                            pIdx > 0 ? schedulePeriods[pIdx - 1] : null;
                          const prevVal = prevPeriod
                            ? Number(
                                localData[prevPeriod]?.source_data?.[area.id]?.[
                                  f.id
                                ],
                              ) || 0
                            : 0;
                          return (
                            <div
                              key={f.id}
                              className="flex justify-between items-center px-4 py-2 hover:bg-zinc-800"
                            >
                              <span
                                className="text-xs text-zinc-500 w-16 md:w-24 shrink-0 truncate"
                                title={`${f.name}${f.unit ? ` (${f.unit})` : ""}`}
                              >
                                {f.name}
                                {f.unit && (
                                  <span className="text-zinc-600 ml-0.5 text-xs">
                                    {f.unit}
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-1">
                                {mode === "edit" &&
                                !lockedPeriods.has(period) ? (
                                  <input
                                    type="number"
                                    value={
                                      localData[period]?.source_data?.[
                                        area.id
                                      ]?.[f.id] ?? ""
                                    }
                                    onChange={(e) =>
                                      handleSourceChange(
                                        period,
                                        area.id,
                                        f,
                                        e.target.value,
                                      )
                                    }
                                    className="w-24 bg-transparent border-none text-right text-zinc-300 font-mono focus:ring-1 focus:ring-success/50 focus:bg-zinc-800 rounded p-1 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    placeholder="-"
                                  />
                                ) : (
                                  <span className="w-24 text-right text-zinc-300 font-mono p-1">
                                    {val
                                      ? `${formatNum(val)}${f.unit ? ` ${f.unit}` : ""}`
                                      : "–"}
                                  </span>
                                )}
                                {pIdx > 0 && val > 0 && (
                                  <YoYBadge current={val} previous={prevVal} />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}

              {/* Totals Row */}
              {areas.length > 1 && activeCrop.sourceFields.length > 0 && (
                <tr className="bg-zinc-800/40 border-t-2 border-zinc-700">
                  <td className="px-2 md:px-4 py-2 md:py-3 border-r border-zinc-800 sticky left-0 bg-zinc-800 z-20 align-top shadow-[4px_0_12px_rgba(0,0,0,0.5)]">
                    <div className="font-bold text-zinc-100 text-xs md:text-sm">
                      Totals
                    </div>
                    <div className="text-xs text-zinc-500 hidden md:block">
                      {activeCrop.sourceFields.some(usesAverage)
                        ? "Across all areas"
                        : "Sum across all areas"}
                    </div>
                  </td>
                  {schedulePeriods.map((period: string, pIdx: number) => (
                    <td
                      key={`totals-${period}`}
                      className="px-0 py-0 border-r border-zinc-800 align-top min-w-[150px] md:min-w-[180px]"
                    >
                      <div className="flex flex-col h-full divide-y divide-zinc-700/50">
                        {activeCrop.sourceFields.map((f) => {
                          const average = usesAverage(f);
                          const label = average ? `Avg. ${f.name}` : f.name;
                          const total = getSourceFieldAggregate(period, f);
                          const prevPeriod =
                            pIdx > 0 ? schedulePeriods[pIdx - 1] : null;
                          const prevTotal = prevPeriod
                            ? getSourceFieldAggregate(prevPeriod, f)
                            : null;
                          return (
                            <div
                              key={f.id}
                              className="flex justify-between items-center px-4 py-2 bg-zinc-800/30"
                            >
                              <span
                                className="text-xs text-zinc-400 w-16 md:w-24 shrink-0 truncate font-medium"
                                title={label}
                              >
                                {label}
                              </span>
                              <div className="flex items-center gap-1">
                                <span className="w-24 text-right text-zinc-100 font-mono font-bold p-1">
                                  {total === null ? "—" : formatNum(total, 1)}
                                  {total !== null && f.unit && (
                                    <span className="text-zinc-500 text-xs ml-0.5">
                                      {f.unit}
                                    </span>
                                  )}
                                </span>
                                {prevTotal !== null &&
                                  total !== null &&
                                  (average || total > 0) && (
                                    <YoYBadge
                                      current={total}
                                      previous={prevTotal}
                                    />
                                  )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  ))}
                </tr>
              )}

              {/* Summary Fields */}
              {activeCrop.summaryFields.length > 0 && (
                <tr className="bg-success-muted/10 hover:bg-success-muted/20 transition-colors border-t-2 border-zinc-800">
                  <td className="px-2 md:px-4 py-2 md:py-3 border-r border-zinc-800 sticky left-0 bg-zinc-900 z-20 align-top shadow-[4px_0_12px_rgba(0,0,0,0.5)]">
                    <div className="font-semibold text-success text-xs md:text-sm">
                      Period Inputs
                    </div>
                    <div className="text-xs text-zinc-500 mt-1 hidden md:block">
                      Values per period
                    </div>
                  </td>
                  {schedulePeriods.map((period: string, pIdx: number) => (
                    <td
                      key={`summary-${period}`}
                      className="px-0 py-0 border-r border-zinc-800 align-top min-w-[150px] md:min-w-[180px]"
                    >
                      <div className="flex flex-col h-full divide-y divide-zinc-800/50">
                        {activeCrop.summaryFields.map((f: FieldDef) => {
                          const val =
                            Number(localData[period]?.summary_data?.[f.id]) ||
                            0;
                          const prevPeriod =
                            pIdx > 0 ? schedulePeriods[pIdx - 1] : null;
                          const prevVal = prevPeriod
                            ? Number(
                                localData[prevPeriod]?.summary_data?.[f.id],
                              ) || 0
                            : 0;
                          return (
                            <div
                              key={f.id}
                              className="min-w-0 px-3 py-2 hover:bg-zinc-800/50"
                              data-summary-field-cell
                            >
                              <div
                                className="flex min-w-0 items-center justify-between gap-2"
                                data-summary-field-meta
                              >
                                <span
                                  className="min-w-0 truncate text-xs text-success/70"
                                  title={`${f.name}${f.unit ? ` (${f.unit})` : ""}`}
                                >
                                  {f.name}
                                </span>
                                {f.unit && (
                                  <span
                                    className="min-w-0 max-w-[72px] shrink truncate text-xs text-success-muted md:max-w-[88px]"
                                    title={f.unit}
                                  >
                                    {f.unit}
                                  </span>
                                )}
                              </div>
                              <div
                                className="mt-1 flex min-w-0 items-center justify-between gap-2"
                                data-summary-field-value
                              >
                                {mode === "edit" &&
                                !lockedPeriods.has(period) ? (
                                  <input
                                    type="number"
                                    aria-label={`${f.name} for ${period}`}
                                    value={
                                      localData[period]?.summary_data?.[f.id] ??
                                      ""
                                    }
                                    onChange={(e) =>
                                      handleSummaryChange(
                                        period,
                                        f.id,
                                        e.target.value,
                                      )
                                    }
                                    className="min-w-0 flex-1 bg-transparent border-none text-left text-success font-mono focus:ring-1 focus:ring-success/50 focus:bg-zinc-800 rounded p-1 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    placeholder="-"
                                  />
                                ) : (
                                  <span
                                    className="min-w-0 flex-1 truncate text-left text-success font-mono p-1"
                                    title={val ? formatNum(val) : undefined}
                                  >
                                    {val ? formatNum(val) : "–"}
                                  </span>
                                )}
                                {pIdx > 0 && val > 0 && (
                                  <YoYBadge current={val} previous={prevVal} />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  ))}
                </tr>
              )}

              {/* Calculated Fields */}
              {activeCrop.calculatedFields.length > 0 && (
                <tr className="bg-accent/5 hover:bg-accent/10 transition-colors border-t-2 border-accent/20">
                  <td className="px-2 md:px-4 py-2 md:py-3 border-r border-zinc-800 sticky left-0 bg-zinc-900 z-20 align-top shadow-[4px_0_12px_rgba(0,0,0,0.5)]">
                    <div className="font-semibold text-accent text-xs md:text-sm">
                      Calculated
                    </div>
                    <div className="text-xs text-zinc-500 mt-1 hidden md:block">
                      Auto-computed
                    </div>
                  </td>
                  {schedulePeriods.map((period: string, pIdx: number) => {
                    const results = getCalcResults(period);
                    const prevPeriod =
                      pIdx > 0 ? schedulePeriods[pIdx - 1] : null;
                    const prevResults = prevPeriod
                      ? getCalcResults(prevPeriod)
                      : {};
                    return (
                      <td
                        key={`calc-${period}`}
                        className="px-0 py-0 border-r border-zinc-800 align-top min-w-[150px] md:min-w-[180px]"
                      >
                        <div className="flex flex-col h-full divide-y divide-zinc-800/50">
                          {activeCrop.calculatedFields.map(
                            (f: CalcFieldDef) => {
                              const val = results[f.id] ?? 0;
                              const prevVal = prevResults[f.id] ?? 0;
                              return (
                                <div
                                  key={f.id}
                                  className="flex justify-between items-center px-4 py-2 bg-accent/5"
                                >
                                  <span
                                    className="text-xs text-accent/70 w-16 md:w-24 shrink-0 truncate"
                                    title={`${f.name} = ${f.formula}`}
                                  >
                                    {f.name}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <div
                                      className="w-24 text-right text-accent font-mono font-medium p-1 truncate"
                                      title={val.toString()}
                                    >
                                      {formatCalcValue(val, f.format, f.unit)}
                                    </div>
                                    {pIdx > 0 && val > 0 && (
                                      <YoYBadge
                                        current={val}
                                        previous={prevVal}
                                      />
                                    )}
                                  </div>
                                </div>
                              );
                            },
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              )}

              {/* Notes */}
              <tr className="border-t border-zinc-800">
                <td className="px-2 md:px-4 py-2 md:py-3 border-r border-zinc-800 sticky left-0 bg-zinc-900 z-20 shadow-[4px_0_12px_rgba(0,0,0,0.5)]">
                  <div className="flex items-center gap-1.5 text-zinc-400">
                    <MessageSquare className="w-3 h-3" />
                    <span className="text-xs font-medium">Notes</span>
                  </div>
                </td>
                {schedulePeriods.map((period: string) => (
                  <td
                    key={`notes-${period}`}
                    className="px-3 py-2 border-r border-zinc-800 align-top min-w-[150px] md:min-w-[180px]"
                  >
                    {mode === "edit" && !lockedPeriods.has(period) ? (
                      <textarea
                        value={localData[period]?.notes || ""}
                        onChange={(e) =>
                          handleNotesChange(period, e.target.value)
                        }
                        placeholder="Add notes..."
                        rows={2}
                        className="w-full bg-transparent text-xs text-zinc-400 resize-none outline-none focus:ring-1 focus:ring-zinc-700 rounded p-1.5 placeholder-zinc-600"
                      />
                    ) : (
                      <p className="text-xs text-zinc-500 p-1.5 whitespace-pre-wrap">
                        {localData[period]?.notes || "–"}
                      </p>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-w-0 space-y-4 lg:space-y-5">
      {harvestNavigation && (
        <HarvestSpreadsheet
          records={records}
          onConfigure={onConfigure}
          openMatrix={compact ? undefined : () => setMatrix(true)}
          key={activeCrop.id}
          crop={activeCrop}
          crops={crops}
          areas={areas}
          periods={schedulePeriods}
          data={localData}
          lockedPeriods={lockedPeriods}
          lockStatus={
            lockStatusReady ? "ready" : lockStatusFailed ? "error" : "loading"
          }
          changingLock={changingLock}
          saving={isSaving}
          recordsError={recordsError}
          orderSaving={orderSaving}
          selectCrop={setActiveCropId}
          navigation={harvestNavigation}
          calculate={calculate}
          onSave={handleSavePeriod}
          onDelete={handleDeletePeriod}
          onLock={handlePeriodLock}
          onRetryLocks={() => setLockRefresh((value) => value + 1)}
          onReorder={onReorderPeriods}
          renderDownload={downloadMenu}
        />
      )}
      {desktopSpreadsheet}
      {harvestNavigation ? (
        createPortal(
          <>
            {confirmation}
            <div className="relative z-[105] [&>div]:bottom-[calc(4.5rem+env(safe-area-inset-bottom))]">
              {toast}
            </div>
          </>,
          document.body,
        )
      ) : (
        <>
          {confirmation}
          {toast}
        </>
      )}
      <CropDownloadDialog
        open={exportFormat !== null}
        format={exportFormat}
        crop={activeCrop}
        areas={areas}
        records={records}
        periods={externalPeriods}
        blockedReason={
          exportBlockedReason ||
          (hasUnsavedChanges
            ? "Save your changes before downloading."
            : isSaving
              ? "Wait for saving to finish before downloading."
              : null)
        }
        onClose={() => setExportFormat(null)}
        onDownloaded={() => showToast("Download started.")}
      />
    </div>
  );
}
