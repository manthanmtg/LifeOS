"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  CloudRain,
  Edit3,
  MapPin,
  Plus,
  RefreshCcw,
  Settings2,
  X,
} from "lucide-react";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { cn } from "@/lib/utils";
import { RainAreaSummary } from "./components/RainAreaSummary";
import {
  RainAreaEditor,
  RainEntryEditor,
} from "./components/RainEditorDialogs";
import { RainEntriesPanel } from "./components/RainEntriesPanel";
import { RainMeasurementGuide } from "./components/RainMeasurementGuide";
import { RainLandscape } from "./components/RainLandscape";
import { RainOverview } from "./components/RainOverview";
import { RainTrackerPreferences } from "./components/RainTrackerPreferences";
import {
  actionClass,
  controlClass,
  iconActionClass,
  primaryClass,
} from "./components/styles";
import type {
  RainArea,
  RainEntry,
  RainFilters,
  RainSettings,
  RainUnit,
} from "./types";
import {
  buildRainAreaPortfolioSummary,
  buildRainOverview,
  DEFAULT_RAIN_SETTINGS,
  getAreaListItems,
  getEntryUnitForDisplay,
  getLast30Trend,
  getVisibleRainEntries,
} from "./utils";

const EMPTY_FILTERS: RainFilters = {
  amountMin: "",
  amountMax: "",
  notes: "",
  preset: "all",
};

type RainEditor =
  | { type: "area"; area?: RainArea }
  | { type: "entry"; area: RainArea; entry?: RainEntry; unit: RainUnit }
  | { type: "preferences" }
  | { type: "guide" };

async function readResponseJson<T>(response: Response): Promise<T | undefined> {
  const body = (await response.json().catch(() => null)) as {
    data?: T;
    error?: string | { message?: string };
  } | null;
  if (!response.ok) {
    const error = body?.error;
    throw new Error(
      (typeof error === "string" ? error : error?.message) || "Request failed.",
    );
  }
  return body?.data;
}

async function saveRecord(
  moduleType: "rain_area" | "rain_entry",
  payload: RainArea["payload"] | RainEntry["payload"],
  id?: string,
) {
  const response = await fetch(id ? `/api/content/${id}` : "/api/content", {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      id ? { payload } : { module_type: moduleType, is_public: false, payload },
    ),
  });
  return readResponseJson<{ _id: string }>(response);
}

async function deleteRecord(id: string) {
  await readResponseJson(
    await fetch(`/api/content/${id}`, { method: "DELETE" }),
  );
}

export default function RainTrackerAdminView() {
  const { settings, updateSettings, loaded } = useModuleSettings<RainSettings>(
    "rainTrackerSettings",
    DEFAULT_RAIN_SETTINGS,
  );
  const displayUnit = settings.defaultUnit || "mm";
  const chartType = settings.chartType || "bar";

  const [areas, setAreas] = useState<RainArea[]>([]);
  const [entries, setEntries] = useState<RainEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [editor, setEditor] = useState<RainEditor | null>(null);
  const [filters, setFilters] = useState<RainFilters>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchData = useCallback(async (preferredAreaId?: string) => {
    setLoadError("");
    try {
      const [nextAreas = [], nextEntries = []] = await Promise.all([
        fetch("/api/content?module_type=rain_area").then(
          readResponseJson<RainArea[]>,
        ),
        fetch("/api/content?module_type=rain_entry").then(
          readResponseJson<RainEntry[]>,
        ),
      ]);
      setAreas(nextAreas);
      setEntries(nextEntries);
      setSelectedAreaId((current) => {
        const desired = preferredAreaId ?? current;
        return nextAreas.some((area) => area._id === desired)
          ? desired
          : (nextAreas[0]?._id ?? null);
      });
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Failed to load rainfall data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const areaListItems = useMemo(
    () => getAreaListItems(areas, entries),
    [areas, entries],
  );
  const selectedAreaItem = areaListItems.find(
    ({ area }) => area._id === selectedAreaId,
  );
  const selectedArea = selectedAreaItem?.area;
  const hasReadings = Boolean(selectedAreaItem?.entryCount);
  const selectedAreaEntries = useMemo(
    () =>
      getVisibleRainEntries(
        entries,
        selectedAreaId,
        filters,
        displayUnit,
        searchQuery,
      ),
    [displayUnit, entries, filters, searchQuery, selectedAreaId],
  );
  const portfolioSummary = useMemo(
    () => buildRainAreaPortfolioSummary(areas, entries, displayUnit),
    [areas, entries, displayUnit],
  );
  const { analytics, monthlyAggregate, latestAmount } = useMemo(
    () => buildRainOverview(entries, selectedAreaId, displayUnit),
    [displayUnit, entries, selectedAreaId],
  );
  const editingArea = editor?.type === "area" ? editor.area : undefined;
  const last30Trend = getLast30Trend(analytics.last30, analytics.prevLast30);

  function logRainfall() {
    if (selectedArea) {
      setEditor({
        type: "entry",
        area: selectedArea,
        unit: getEntryUnitForDisplay(displayUnit),
      });
    }
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setSearchQuery("");
  }

  if (loading) return <AdminModuleSkeleton />;

  return (
    <div className="space-y-4 pb-4 sm:space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl text-zinc-50 lg:text-4xl">
          Rain Tracker
        </h1>
        <div className="flex items-center sm:gap-2">
          {selectedArea && (
            <button
              type="button"
              onClick={() => setEditor({ type: "preferences" })}
              disabled={!loaded}
              aria-label="Rain Tracker preferences"
              aria-haspopup="dialog"
              title="Preferences"
              className={cn(iconActionClass, "text-zinc-400")}
            >
              <Settings2 aria-hidden="true" className="size-4" />
            </button>
          )}

          <button
            type="button"
            aria-haspopup="dialog"
            aria-label="How to measure"
            title="How to measure"
            onClick={() => setEditor({ type: "guide" })}
            className={cn(
              actionClass,
              "text-zinc-300 hover:bg-zinc-900 max-sm:size-11 max-sm:px-0",
            )}
          >
            <BookOpen aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">How to measure</span>
          </button>
          {hasReadings && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={logRainfall}
              aria-label="Log rainfall"
              title="Log rainfall"
              className={cn(
                actionClass,
                primaryClass,
                "ml-1 max-[365px]:size-11 max-[365px]:px-0 sm:px-4",
              )}
            >
              <Plus aria-hidden="true" className="size-4" />
              <span className="max-[365px]:hidden">
                Log<span className="hidden sm:inline"> rainfall</span>
              </span>
            </button>
          )}
        </div>
      </header>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-muted/20 px-4 py-3 text-sm text-danger"
        >
          <span>{loadError}</span>
          <button
            type="button"
            aria-label="Retry loading rain tracker"
            className={cn(
              actionClass,
              "border border-danger/30 hover:bg-danger/10",
            )}
            onClick={() => {
              if (!selectedArea) setLoading(true);
              void fetchData();
            }}
          >
            <RefreshCcw aria-hidden="true" className="size-4" />
            Retry
          </button>
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-muted/20 px-4 py-3 text-sm text-danger"
        >
          <span className="min-w-0 flex-1 break-words">{actionError}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setActionError("")}
            className={cn(
              iconActionClass,
              "-my-1.5 -mr-1.5 text-danger hover:bg-danger/10 hover:text-danger",
            )}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}

      {selectedArea && (
        <div className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <div className="flex min-w-0 max-w-full items-center gap-2 max-sm:w-full">
            <label className="relative min-w-0 flex-1 sm:flex-initial">
              <span className="sr-only">Area</span>
              <MapPin
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-3 size-4 text-accent"
              />
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 right-3 size-4 text-zinc-400"
              />
              <select
                value={selectedArea._id}
                onChange={(event) => {
                  setSelectedAreaId(event.target.value);
                  setActionError("");
                  clearFilters();
                  setShowFilters(false);
                }}
                className={cn(
                  controlClass,
                  "appearance-none px-9 font-semibold hover:border-zinc-700 sm:min-w-32 sm:max-w-64 sm:field-sizing-content",
                )}
              >
                {areas.map((area) => (
                  <option key={area._id} value={area._id}>
                    {area.payload.name}
                    {area.payload.is_active === false ? " (inactive)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Edit ${selectedArea.payload.name}`}
              title="Edit area"
              onClick={() => setEditor({ type: "area", area: selectedArea })}
              className={iconActionClass}
            >
              <Edit3 aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setEditor({ type: "area" })}
              aria-label="Add area"
              title="Add area"
              className={cn(
                actionClass,
                "px-2 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100",
              )}
            >
              <Plus aria-hidden="true" className="size-4" />
              Add area
            </button>
          </div>
          {(selectedArea.payload.location ||
            selectedArea.payload.description) && (
            <div className="min-w-0 flex-1 basis-44 break-words text-zinc-400 sm:border-l sm:border-zinc-800 sm:pl-5">
              {selectedArea.payload.location && (
                <span className="font-medium text-zinc-300">
                  {selectedArea.payload.location}
                </span>
              )}
              {selectedArea.payload.description && (
                <>
                  {selectedArea.payload.location && " · "}
                  <span>{selectedArea.payload.description}</span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {hasReadings && selectedArea && selectedAreaItem ? (
        <>
          <RainOverview
            key={selectedArea._id}
            analytics={analytics}
            latestAmount={latestAmount}
            monthlyAggregate={monthlyAggregate}
            last30Trend={last30Trend}
            displayUnit={displayUnit}
            chartType={chartType}
          />

          <RainEntriesPanel
            entries={selectedAreaEntries}
            entryCount={selectedAreaItem.entryCount}
            displayUnit={displayUnit}
            filters={filters}
            showFilters={showFilters}
            searchQuery={searchQuery}
            onToggleFilters={() => setShowFilters((current) => !current)}
            onFiltersChange={(next) =>
              setFilters((current) => ({ ...current, ...next }))
            }
            onSearchQueryChange={setSearchQuery}
            onClearFilters={clearFilters}
            onEditEntry={(entry) =>
              setEditor({
                type: "entry",
                area: selectedArea,
                entry,
                unit: getEntryUnitForDisplay(displayUnit),
              })
            }
            onDeleteEntry={async (id) => {
              if (!window.confirm("Delete this rainfall reading?")) return;
              setActionError("");
              try {
                await deleteRecord(id);
                await fetchData();
              } catch (error) {
                setActionError(
                  error instanceof Error
                    ? error.message
                    : "Failed to delete the reading.",
                );
              }
            }}
          />
        </>
      ) : !loadError ? (
        <section className="relative isolate overflow-hidden rounded-2xl border border-zinc-800 px-6 pt-10 pb-32 sm:px-10 sm:pt-14 sm:pb-36">
          <div className="absolute inset-y-0 right-0 -z-10 w-full max-w-3xl max-sm:mask-t-from-40% sm:mask-l-from-60%">
            <RainLandscape />
          </div>
          <CloudRain aria-hidden="true" className="mb-4 size-7 text-accent" />
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">
            {selectedArea ? "No readings yet" : "No areas yet"}
          </h2>
          <p className="mt-1 text-sm text-zinc-300">
            {selectedArea
              ? "Log your first reading to see monthly totals."
              : "Add an area to start logging rainfall."}
          </p>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={
              selectedArea ? logRainfall : () => setEditor({ type: "area" })
            }
            className={cn(actionClass, primaryClass, "mt-5")}
          >
            <Plus aria-hidden="true" className="size-4" />
            {selectedArea ? "Log rainfall" : "Add area"}
          </button>
        </section>
      ) : null}

      {selectedArea && (
        <RainAreaSummary
          areas={areaListItems}
          summary={portfolioSummary}
          displayUnit={displayUnit}
        />
      )}

      {editor?.type === "area" && (
        <RainAreaEditor
          area={editor.area}
          onClose={() => setEditor(null)}
          onSave={async (payload) => {
            const saved = await saveRecord(
              "rain_area",
              payload,
              editor.area?._id,
            );
            if (!editor.area) clearFilters();
            await fetchData(editor.area ? undefined : saved?._id);
            setEditor(null);
          }}
          onDelete={
            editingArea &&
            (async () => {
              if (
                !window.confirm(
                  "Delete this area? Its rainfall readings will stay in the database.",
                )
              )
                return;
              await deleteRecord(editingArea._id);
              clearFilters();
              await fetchData();
              setEditor(null);
            })
          }
        />
      )}
      {editor?.type === "entry" && (
        <RainEntryEditor
          area={editor.area}
          entry={editor.entry}
          displayUnit={editor.unit}
          onClose={() => setEditor(null)}
          onSave={async (payload) => {
            await saveRecord("rain_entry", payload, editor.entry?._id);
            if (!editor.entry) clearFilters();
            await fetchData();
            setEditor(null);
          }}
        />
      )}
      {editor?.type === "guide" && (
        <RainMeasurementGuide onClose={() => setEditor(null)} />
      )}
      {editor?.type === "preferences" && (
        <RainTrackerPreferences
          displayUnit={displayUnit}
          chartType={chartType}
          onClose={() => setEditor(null)}
          onSave={async (updates) => {
            if (!(await updateSettings(updates)))
              throw new Error("Could not save preferences. Try again.");
            if (updates.defaultUnit !== displayUnit) {
              setFilters((current) => ({
                ...current,
                amountMin: "",
                amountMax: "",
              }));
            }
            setEditor(null);
          }}
        />
      )}
    </div>
  );
}
