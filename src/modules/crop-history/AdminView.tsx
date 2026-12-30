"use client";

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import {
  Table as TableIcon,
  BarChart3,
  Wheat,
  BookOpen,
  Settings,
  Maximize,
  Minimize,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { canNavigate } from "@/hooks/useUnsavedChanges";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";

import { CropCover } from "./components/CropArtwork";
import { CropShareButton } from "./components/CropShareDialog";
import { aggregateSourceValues } from "./lib/source-aggregates";
import { spreadsheetOrder } from "./lib/saved-periods";
import dynamic from "next/dynamic";

const SpreadsheetTab = dynamic(
  () => import("./SpreadsheetTab").then((mod) => mod.SpreadsheetTab),
  { loading: () => <AdminModuleSkeleton /> },
);
const AnalyticsTab = dynamic(
  () => import("./AnalyticsTab").then((mod) => mod.AnalyticsTab),
  { loading: () => <AdminModuleSkeleton /> },
);
const SettingsTab = dynamic(
  () => import("./SettingsTab").then((mod) => mod.SettingsTab),
  { loading: () => <AdminModuleSkeleton /> },
);
const DocsTab = dynamic(() => import("./DocsTab").then((mod) => mod.DocsTab), {
  loading: () => <AdminModuleSkeleton />,
});

// --- Types ---
export interface FieldDef {
  id: string;
  name: string;
  type: "number" | "text";
  unit?: string; // e.g. "kg", "%", "₹/50kg bag"
}

export interface SourceFieldDef extends FieldDef {
  totalsAggregation?: "sum" | "average";
}

export interface CalcFieldDef {
  id: string;
  name: string;
  formula: string;
  format: "number" | "currency" | "percentage";
  unit?: string;
}

export interface ConstantDef {
  id: string; // e.g. UNDRIED_TO_BAG_CONVERT
  name: string; // e.g. "Undried to Bag Convert"
  value: number; // e.g. 120
}

interface AnalyticsConfig {
  revenueFieldId?: string; // Which calculated field represents revenue/income
  yieldFieldId?: string; // Which source field is the primary yield (e.g. weight, undried)
}

export interface CropConfig {
  id: string;
  name: string;
  scheduleType: "yearly" | "half-yearly" | "quarterly" | "monthly" | "custom";
  sourceFields: SourceFieldDef[]; // Data entered per area, per period (e.g. Undried weight, OT)
  summaryFields: FieldDef[]; // Data entered once per period (e.g. Avg Price per 50kg bag)
  calculatedFields: CalcFieldDef[]; // Auto-computed via formulas
  constants?: ConstantDef[]; // Named constants usable in formulas
  analyticsConfig?: AnalyticsConfig; // Tags for analytics tab
  periodOrder?: string[]; // Custom order for schedule periods
}

export interface AreaDef {
  id: string;
  name: string;
}

export interface ModuleSettings {
  [key: string]: unknown;
  crops: CropConfig[];
  sources: AreaDef[];
}

export interface CropRecord {
  _id: string;
  created_at: string;
  payload: {
    crop_id: string;
    schedule_period: string;
    source_data: Record<string, Record<string, number>>;
    summary_data: Record<string, number>;
    notes?: string;
  };
}

const DEFAULT_SETTINGS: ModuleSettings = {
  crops: [],
  sources: [],
};

const tabs = [
  {
    id: "spreadsheet",
    label: "Spreadsheet",
    mobileLabel: "Periods",
    icon: TableIcon,
  },
  {
    id: "analytics",
    label: "Analytics",
    mobileLabel: "Analytics",
    icon: BarChart3,
  },
  {
    id: "settings",
    label: "Settings",
    mobileLabel: "Settings",
    icon: Settings,
  },
  { id: "docs", label: "Docs", mobileLabel: "Docs", icon: BookOpen },
] as const;

type Tab = (typeof tabs)[number]["id"];
const mobileQuery = "(width < 64rem)";
const isMobile = () => window.matchMedia?.(mobileQuery)?.matches ?? false;
const subscribeToViewport = (callback: () => void) => {
  const media = window.matchMedia?.(mobileQuery);
  media?.addEventListener?.("change", callback);
  return () => media?.removeEventListener?.("change", callback);
};

function updateCropHistoryUrl(
  updates: Record<string, string | null>,
  mode: "push" | "replace" = "push",
  reader = false,
) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(updates)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (url.href === window.location.href) return;
  const state = reader ? { cropHistoryReader: true } : null;
  if (mode === "replace") window.history.replaceState(state, "", url);
  else window.history.pushState(state, "", url);
}

export default function CropHistoryAdminView({
  sharingEnabled = true,
}: { sharingEnabled?: boolean } = {}) {
  const reducedMotion = useReducedMotion();
  const mobile = useSyncExternalStore(
    subscribeToViewport,
    isMobile,
    () => false,
  );
  const params = useSearchParams();
  const activeTab =
    tabs.find(({ id }) => id === params?.get("tab"))?.id ?? "spreadsheet";
  const [expanded, expand] = useState(false);
  const [editor, setEditor] = useState<"edit" | "add">();
  const activePeriod = params?.get("period") ?? null;
  const selectTab = (tab: Tab) => {
    if (tab === activeTab || !canNavigate()) return false;
    setEditor(undefined);
    updateCropHistoryUrl({ tab, period: null });
    return true;
  };

  useEffect(() => {
    if (isMobile()) document.querySelector("main")?.scrollTo(0, 0);
  }, [activeTab]);

  const {
    settings,
    updateSettings,
    saving: settingsSaving,
    loaded: settingsLoaded,
    error: settingsError,
  } = useModuleSettings<ModuleSettings>(
    "cropHistorySettings",
    DEFAULT_SETTINGS,
  );

  const [records, setRecords] = useState<CropRecord[]>([]);
  const [recordsStatus, setRecordsStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [recordsError, setRecordsError] = useState<string | null>(null);

  const activeCropId = params?.get("crop") ?? null;
  const setActiveCropId = (crop: string) => {
    if (crop !== resolvedCropId && canNavigate())
      updateCropHistoryUrl({ crop, period: null });
  };
  const closePeriod = () => {
    if (window.history.state?.cropHistoryReader) window.history.back();
    else updateCropHistoryUrl({ period: null }, "replace");
  };

  // Derive the effective crop ID: user selection if valid, otherwise first crop
  const resolvedCropId = useMemo(() => {
    if (activeCropId && settings.crops.some((c) => c.id === activeCropId)) {
      return activeCropId;
    }
    return settings.crops[0]?.id ?? null;
  }, [activeCropId, settings.crops]);

  const fetchRecords = useCallback(async () => {
    try {
      const res = await fetch("/api/content?module_type=crop_history");
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.data))
        throw new Error("Could not load crop history records.");
      setRecords(data.data);
      setRecordsStatus("ready");
      setRecordsError(null);
      return data.data as CropRecord[];
    } catch (e) {
      setRecordsStatus("error");
      setRecordsError(
        e instanceof Error ? e.message : "Could not load crop history records.",
      );
      console.error("Failed to fetch records", e);
      throw e;
    }
  }, []);

  useEffect(() => {
    void fetchRecords().catch(() => {});
  }, [fetchRecords]);

  const activeCrop = useMemo(
    () => settings.crops.find((c) => c.id === resolvedCropId),
    [settings.crops, resolvedCropId],
  );

  const activeCropRecords = useMemo(
    () => records.filter((r) => r.payload.crop_id === resolvedCropId),
    [records, resolvedCropId],
  );

  const schedulePeriods = useMemo(() => {
    return spreadsheetOrder(
      activeCropRecords.map((r) => r.payload.schedule_period),
      activeCrop?.periodOrder,
    );
  }, [activeCropRecords, activeCrop]);

  const areas = useMemo(() => settings.sources || [], [settings.sources]);

  // A season drives both summaries. Opening a record never changes it.
  const seasonParam = params?.get("season");
  const season = useMemo(() => {
    if (seasonParam && schedulePeriods.includes(seasonParam))
      return seasonParam;
    const field =
      activeCrop?.sourceFields.find(
        (f) => f.id === activeCrop.analyticsConfig?.yieldFieldId,
      ) ?? activeCrop?.sourceFields.find((f) => f.type === "number");
    if (!field || !areas.length) return schedulePeriods.at(-1);
    const areaIds = areas.map((a) => a.id);
    const complete = new Set(
      activeCropRecords
        .filter(
          ({ payload }) =>
            aggregateSourceValues(field, areaIds, payload.source_data)
              .recorded === areas.length,
        )
        .map(({ payload }) => payload.schedule_period),
    );
    return (
      schedulePeriods.findLast((label) => complete.has(label)) ??
      schedulePeriods.at(-1)
    );
  }, [activeCrop, activeCropRecords, areas, seasonParam, schedulePeriods]);
  const selectSeason = (value: string | null) =>
    updateCropHistoryUrl({ season: value }, "replace");

  const totalPeriods = useMemo(
    () => new Set(records.map((r) => r.payload.schedule_period)).size,
    [records],
  );

  const handleReorderPeriods = useCallback(
    (newOrder: string[]) => {
      if (!activeCrop) return;
      const updatedCrops = [...settings.crops];
      const idx = updatedCrops.findIndex((c) => c.id === activeCrop.id);
      if (idx !== -1) {
        updatedCrops[idx] = {
          ...activeCrop,
          periodOrder: newOrder,
        };
        updateSettings({ crops: updatedCrops });
      }
    },
    [activeCrop, settings.crops, updateSettings],
  );

  if (!settingsLoaded || recordsStatus === "loading") {
    return <AdminModuleSkeleton />;
  }

  const exportBlockedReason = settingsError
    ? "Crop settings could not be confirmed. Save or reload settings before downloading."
    : settingsSaving
      ? "Wait for crop settings to finish saving before downloading."
      : recordsStatus === "error"
        ? "Crop records could not be loaded. Retry before downloading."
        : null;

  return (
    <div
      className={cn(
        "min-w-0 space-y-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-4",
        expanded
          ? "fixed inset-0 z-50 overflow-auto bg-zinc-950 p-3 sm:p-6"
          : "max-sm:-mx-2",
      )}
    >
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 px-3 sm:px-5">
        <div className="relative isolate flex min-h-20 items-center justify-between gap-2 lg:min-h-32">
          <CropCover name={activeCrop?.name ?? ""} />
          <div className="relative">
            <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
              <Wheat
                className="size-6 text-success sm:size-8"
                aria-hidden="true"
              />
              Crop History
            </h1>
            <p className="mt-1.5 text-xs text-zinc-300 sm:text-sm">
              {settings.crops.length} crops · {areas.length} areas ·{" "}
              {totalPeriods} periods
            </p>
          </div>
          <div className="relative flex items-center gap-1.5">
            {sharingEnabled && (
              <CropShareButton
                crops={settings.crops}
                hasRecords={records.some((r) =>
                  settings.crops.some((c) => c.id === r.payload.crop_id),
                )}
                blocked={Boolean(settingsError || settingsSaving)}
              />
            )}
            <button
              type="button"
              className="grid size-11 place-items-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-accent"
              aria-label={expanded ? "Exit full screen" : "Full screen"}
              onClick={() => expand(!expanded)}
            >
              {expanded ? (
                <Minimize className="size-4" aria-hidden="true" />
              ) : (
                <Maximize className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        <div
          className="hidden items-center gap-3 overflow-x-auto text-sm lg:flex"
          role="tablist"
          aria-label="Crop history sections"
        >
          {tabs.map(({ id, label, icon: Icon }, index) => (
            <button
              key={id}
              id={`crop-history-${id}-tab`}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              aria-controls={`crop-history-${id}-panel`}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => selectTab(id)}
              onKeyDown={(event) => {
                let nextIndex: number | null = null;
                if (event.key === "ArrowRight") {
                  nextIndex = (index + 1) % tabs.length;
                } else if (event.key === "ArrowLeft") {
                  nextIndex = (index - 1 + tabs.length) % tabs.length;
                } else if (event.key === "Home") {
                  nextIndex = 0;
                } else if (event.key === "End") {
                  nextIndex = tabs.length - 1;
                }
                if (nextIndex === null) return;
                event.preventDefault();
                const nextTab = tabs[nextIndex].id;
                const nextButton =
                  event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                    `#crop-history-${nextTab}-tab`,
                  );
                if (selectTab(nextTab)) {
                  nextButton?.focus();
                }
              }}
              className={cn(
                "flex min-h-12 items-center gap-2 whitespace-nowrap rounded-t-lg border-b-2 px-4 py-2 transition-colors hover:bg-zinc-800/50 focus-visible:outline-2 focus-visible:outline-accent",
                activeTab === id
                  ? "border-success text-success"
                  : "border-transparent text-zinc-400",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {mobile &&
        createPortal(
          <nav
            aria-label="Crop History navigation"
            className="fixed inset-x-0 bottom-0 z-[55] border-t border-zinc-800 bg-zinc-950/95 shadow-lg backdrop-blur-lg [padding-bottom:env(safe-area-inset-bottom)] [padding-left:env(safe-area-inset-left)] [padding-right:env(safe-area-inset-right)] lg:hidden"
          >
            <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 py-1.5">
              {tabs.map(({ id, mobileLabel, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={activeTab === id ? "page" : undefined}
                  onClick={() => selectTab(id)}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-success active:bg-zinc-800",
                    activeTab === id
                      ? "bg-success/12 text-zinc-50"
                      : "text-zinc-400",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-[19px]",
                      activeTab === id && "text-success",
                    )}
                    aria-hidden="true"
                  />
                  {mobileLabel}
                </button>
              ))}
            </div>
          </nav>,
          document.body,
        )}

      <motion.div
        key={activeTab}
        initial={reducedMotion || mobile ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.15 }}
      >
        {activeTab === "spreadsheet" && (
          <div
            id="crop-history-spreadsheet-panel"
            role="tabpanel"
            aria-labelledby="crop-history-spreadsheet-tab"
          >
            {recordsError && (
              <div
                role="alert"
                className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-muted/10 p-3 text-sm text-danger"
              >
                <span>{recordsError}</span>
                <button
                  type="button"
                  onClick={() => void fetchRecords().catch(() => {})}
                  className="min-h-[44px] shrink-0 rounded-lg border border-danger/30 px-3 py-1.5 font-medium lg:min-h-0"
                >
                  Retry
                </button>
              </div>
            )}
            <SpreadsheetTab
              key={resolvedCropId}
              activeCrop={activeCrop}
              crops={settings.crops}
              areas={areas}
              records={activeCropRecords}
              schedulePeriods={schedulePeriods}
              setActiveCropId={setActiveCropId}
              onReorderPeriods={handleReorderPeriods}
              onRefresh={fetchRecords}
              exportBlockedReason={exportBlockedReason}
              recordsError={recordsError}
              orderSaving={settingsSaving}
              openSettings={() => selectTab("settings")}
              onConfigure={(mode) => {
                if (selectTab("settings")) setEditor(mode);
              }}
              compact={mobile}
              navigation={{
                season,
                selectSeason,
                period: activePeriod,
                openPeriod: (period) =>
                  updateCropHistoryUrl(
                    { crop: resolvedCropId, period },
                    "push",
                    true,
                  ),
                closePeriod,
              }}
            />
          </div>
        )}

        {activeTab === "analytics" && (
          <div
            id="crop-history-analytics-panel"
            role="tabpanel"
            aria-labelledby="crop-history-analytics-tab"
          >
            <AnalyticsTab
              initialSeason={season}
              onSeasonChange={selectSeason}
              crops={settings.crops}
              activeCrop={activeCrop}
              records={activeCropRecords}
              schedulePeriods={schedulePeriods}
              areas={areas}
              setActiveCropId={setActiveCropId}
              settingsError={settingsError ? String(settingsError) : null}
              recordsError={recordsError}
              retry={() => void fetchRecords().catch(() => {})}
              openSettings={() => selectTab("settings")}
              openSpreadsheet={() => selectTab("spreadsheet")}
            />
          </div>
        )}

        {activeTab === "settings" && (
          <div
            id="crop-history-settings-panel"
            role="tabpanel"
            aria-labelledby="crop-history-settings-tab"
          >
            <SettingsTab
              initialEditor={
                editor === "edit"
                  ? activeCrop
                  : editor === "add"
                    ? "add"
                    : undefined
              }
              settings={settings}
              updateSettings={updateSettings}
              saving={settingsSaving}
            />
          </div>
        )}

        {activeTab === "docs" && (
          <div
            id="crop-history-docs-panel"
            role="tabpanel"
            aria-labelledby="crop-history-docs-tab"
          >
            <DocsTab onNavigate={selectTab} />
          </div>
        )}
      </motion.div>
    </div>
  );
}
