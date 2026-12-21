"use client";

import { CropIcon, cropNames } from "./components/CropArtwork";
import { useState } from "react";
import {
  ChevronDown,
  Plus,
  Trash2,
  Edit3,
  Save,
  X,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Toast, { ToastType } from "@/components/ui/Toast";

import {
  AreaDef,
  CropConfig,
  ModuleSettings as Settings,
  ConstantDef,
  FieldDef,
  CalcFieldDef,
} from "./AdminView";

import {
  FormulaBuilder,
  FieldAddForm,
  FieldChip,
} from "./components/SettingsFieldHelpers";

// --- Main Settings Tab ---
export function SettingsTab({
  settings,
  updateSettings,
  saving,
  initialEditor,
}: {
  initialEditor?: CropConfig | "add";
  settings: Settings;
  updateSettings: (s: Partial<Settings>) => Promise<boolean>;
  saving: boolean;
}) {
  const [areasExpanded, setAreasExpanded] = useState(false);
  const [expandedCrops, setExpandedCrops] = useState<string[]>([]);
  const [isEditingArea, setIsEditingArea] = useState(false);
  const [areaName, setAreaName] = useState("");
  const [areaId, setAreaId] = useState("");

  const initialCrop = initialEditor === "add" ? undefined : initialEditor;
  const [isEditingCrop, setIsEditingCrop] = useState(Boolean(initialEditor));
  const [cropForm, setCropForm] = useState<CropConfig>(
    initialCrop ?? {
      id: "",
      name: "",
      scheduleType: "yearly",
      sourceFields: [],
      summaryFields: [],
      calculatedFields: [],
      constants: [],
      analyticsConfig: {},
    },
  );
  // Id of the crop being edited, before any user edits ("" when creating).
  const [editingOriginalId, setEditingOriginalId] = useState(
    initialCrop?.id ?? "",
  );
  const [newConstName, setNewConstName] = useState("");
  const [newConstValue, setNewConstValue] = useState("");

  const [newSourceField, setNewSourceField] = useState("");
  const [newSummaryField, setNewSummaryField] = useState("");
  const [newCalcName, setNewCalcName] = useState("");
  const [newCalcFormula, setNewCalcFormula] = useState("");
  const [newCalcFormat, setNewCalcFormat] = useState("number");
  const [newCalcUnit, setNewCalcUnit] = useState("");

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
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

  const showToast = (message: string, type: ToastType = "success") => {
    setToastState({ isVisible: true, message, type });
  };

  const resetNewFields = () => {
    setNewSourceField("");
    setNewSummaryField("");
    setNewCalcName("");
    setNewCalcFormula("");
    setNewCalcFormat("number");
    setNewCalcUnit("");
  };

  const handleAddArea = () => {
    if (!areaName) return;
    const newId = areaId || areaName.toLowerCase().replace(/[^a-z0-9]/g, "_");
    if (settings.sources.some((s: AreaDef) => s.id === newId)) {
      showToast("An area with this ID already exists.", "error");
      return;
    }
    updateSettings({
      sources: [...(settings.sources || []), { id: newId, name: areaName }],
    });
    setIsEditingArea(false);
    setAreaName("");
    setAreaId("");
    showToast("Area added successfully");
  };

  const handleDeleteArea = (id: string) => {
    setConfirmState({
      isOpen: true,
      title: "Delete Area",
      description:
        "Delete this area? Historical data is kept but the area won't appear for new entries.",
      onConfirm: () => {
        updateSettings({
          sources: settings.sources.filter((s: AreaDef) => s.id !== id),
        });
        showToast("Area deleted");
      },
      variant: "danger",
    });
  };

  const handleSaveCrop = async () => {
    if (!cropForm.name) return;
    const name = cropForm.name.trim();
    const originalId = editingOriginalId;
    const editingExisting =
      !!originalId && !!(settings.crops || []).find((c) => c.id === originalId);
    const targetId =
      cropForm.id.trim() || name.toLowerCase().replace(/[^a-z0-9]/g, "_");
    if (
      settings.crops.some(
        (other) => other.id === targetId && other.id !== originalId,
      )
    ) {
      showToast("A crop with this ID already exists.", "error");
      return;
    }
    const cropData = { ...cropForm, id: targetId, name };

    // Changing the id of an existing crop must migrate its records and period
    // locks on the server first; records join on payload.crop_id, so a plain
    // settings edit would orphan all history.
    if (editingExisting && targetId !== originalId) {
      try {
        const response = await fetch("/api/crop-history/rename-crop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            crop_id: originalId,
            new_crop_id: targetId,
            name,
          }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) {
          showToast(
            (result && result.error) || "Failed to rename crop",
            "error",
          );
          return;
        }
      } catch {
        showToast("Failed to rename crop", "error");
        return;
      }
    }

    const newCrops = [...(settings.crops || [])];
    const existingIndex = newCrops.findIndex(
      (c) => c.id === (editingExisting ? originalId : targetId),
    );
    if (existingIndex >= 0) {
      newCrops[existingIndex] = cropData;
    } else {
      newCrops.push(cropData);
    }
    await updateSettings({ crops: newCrops });
    setIsEditingCrop(false);
    setCropForm({
      id: "",
      name: "",
      scheduleType: "yearly",
      sourceFields: [],
      summaryFields: [],
      calculatedFields: [],
      constants: [],
      analyticsConfig: {},
    });
    setEditingOriginalId("");
    resetNewFields();
    showToast(existingIndex >= 0 ? "Crop type updated" : "Crop type created");
  };

  const handleDeleteCrop = (id: string) => {
    setConfirmState({
      isOpen: true,
      title: "Delete Crop Type",
      description:
        "Are you sure you want to delete this crop type? This action cannot be undone.",
      onConfirm: () => {
        updateSettings({
          crops: settings.crops.filter((c: CropConfig) => c.id !== id),
        });
        showToast("Crop type deleted");
      },
      variant: "danger",
    });
  };

  const handleEditCrop = (crop: CropConfig) => {
    setCropForm(crop);
    setEditingOriginalId(crop.id);
    resetNewFields();
    setIsEditingCrop(true);
  };

  const addCalcField = () => {
    if (!newCalcName.trim() || !newCalcFormula.trim()) return;
    setCropForm({
      ...cropForm,
      calculatedFields: [
        ...cropForm.calculatedFields,
        {
          id: newCalcName
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "_"),
          name: newCalcName.trim(),
          formula: newCalcFormula.trim(),
          format: newCalcFormat as "number" | "currency" | "percentage",
          unit: newCalcUnit.trim() || undefined,
        },
      ],
    });
    setNewCalcName("");
    setNewCalcFormula("");
    setNewCalcFormat("number");
    setNewCalcUnit("");
  };

  return (
    <div className="min-w-0 space-y-3 max-lg:[&_input]:min-h-11 max-lg:[&_input]:text-base max-lg:[&_select]:min-h-11 max-lg:[&_select]:text-base lg:space-y-6">
      {/* AREAS SECTION */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-sm lg:p-6">
        <div className="mb-2 flex items-start justify-between gap-3 lg:items-center">
          <div>
            <h2 className="text-lg font-medium text-zinc-200">Areas</h2>
            <p className="mt-0.5 hidden text-xs text-zinc-500 lg:block">
              Locations or plots where your crops grow. Data is tracked
              separately per area.
            </p>
          </div>
          <button
            onClick={() => setIsEditingArea(true)}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-1.5 rounded-lg flex items-center gap-2 transition-colors max-lg:min-h-11 max-lg:shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add Area
          </button>
        </div>

        {isEditingArea && (
          <div className="my-4 bg-zinc-950 p-4 rounded-xl border border-zinc-800 grid grid-cols-[1fr_auto] items-end gap-2 lg:flex lg:gap-3">
            <div className="col-span-2 min-w-0 flex-1 space-y-1.5">
              <label
                htmlFor="crop-history-area-name"
                className="text-xs text-zinc-500"
              >
                Area Name
              </label>
              <input
                autoFocus
                id="crop-history-area-name"
                value={areaName}
                onChange={(e) => {
                  const newName = e.target.value;
                  setAreaName(newName);
                  // Always update ID if it currently matches the slug of the name (or if it's empty)
                  // This allows auto-gen to work but respects manual changes if they diverge.
                  setAreaId(newName.toLowerCase().replace(/[^a-z0-9]/g, "_"));
                }}
                placeholder="e.g. Old Home, Balehalli Thota"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div className="col-span-2 min-w-0 flex-1 space-y-1.5">
              <label
                htmlFor="crop-history-area-id"
                className="text-xs text-zinc-500"
              >
                Unique ID (auto-generated)
              </label>
              <input
                id="crop-history-area-id"
                value={areaId}
                onChange={(e) =>
                  setAreaId(
                    e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
                  )
                }
                placeholder="e.g. old_home"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </div>
            <button
              onClick={handleAddArea}
              className="bg-success-muted hover:bg-success text-zinc-50 px-4 py-2 rounded-lg text-sm font-medium transition-colors max-lg:min-h-11"
            >
              Save
            </button>
            <button
              onClick={() => {
                setIsEditingArea(false);
                setAreaName("");
                setAreaId("");
              }}
              aria-label="Cancel adding area"
              className="rounded-lg bg-zinc-800 p-2 text-zinc-300 hover:bg-zinc-700 max-lg:min-h-11 max-lg:min-w-11"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {settings.sources?.length > 0 && (
          <button
            type="button"
            aria-expanded={areasExpanded}
            aria-controls="crop-history-areas"
            className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-zinc-800 text-left text-sm font-medium text-zinc-300 lg:hidden"
            onClick={() => setAreasExpanded(!areasExpanded)}
          >
            {settings.sources.length}{" "}
            {settings.sources.length === 1 ? "area" : "areas"}
            <ChevronDown
              aria-hidden="true"
              className={cn("size-4", areasExpanded && "rotate-180")}
            />
          </button>
        )}
        <div
          id="crop-history-areas"
          className={cn(
            "mt-2 grid-cols-1 gap-2 sm:grid-cols-2 lg:mt-4 lg:grid lg:grid-cols-4 lg:gap-3",
            areasExpanded || !settings.sources?.length ? "grid" : "hidden",
          )}
        >
          {(settings.sources || []).map((src: AreaDef) => (
            <div
              key={src.id}
              className="bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-1.5 flex justify-between items-center gap-2 group lg:p-3"
            >
              <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                <div className="text-sm text-zinc-200 font-medium">
                  {src.name}
                </div>
                <div className="text-xs text-zinc-500 font-mono">{src.id}</div>
              </div>
              <button
                aria-label={`Delete ${src.name}`}
                onClick={() => handleDeleteArea(src.id)}
                className="text-zinc-500 hover:text-danger grid shrink-0 place-items-center p-1.5 rounded-md lg:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity max-lg:min-h-11 max-lg:min-w-11"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {!settings.sources?.length && !isEditingArea && (
            <p className="text-sm text-zinc-500 col-span-full py-4 text-center border-dashed border-2 border-zinc-800 rounded-xl">
              No areas configured. Add your first area to get started.
            </p>
          )}
        </div>
      </div>

      {/* CROPS SECTION */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-sm lg:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 lg:mb-6">
          <div>
            <h2 className="text-lg font-medium text-zinc-200">
              Crop Configurations
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Define crop types with their fields and calculation formulas.
            </p>
          </div>
          <button
            onClick={() => {
              setCropForm({
                id: "",
                name: "",
                scheduleType: "yearly",
                sourceFields: [],
                summaryFields: [],
                calculatedFields: [],
                constants: [],
                analyticsConfig: {},
              });
              setEditingOriginalId("");
              resetNewFields();
              setIsEditingCrop(true);
            }}
            className="text-xs bg-success-muted hover:bg-success text-zinc-50 px-3 py-1.5 rounded-lg flex items-center gap-2 transition-colors max-lg:min-h-11 max-lg:shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Create New Crop Type
          </button>
        </div>

        {isEditingCrop && (
          <div className="mb-6 bg-zinc-950 border border-zinc-800 min-w-0 rounded-xl p-3 lg:p-5 lg:animate-fade-in-down">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-zinc-100 font-semibold text-lg">
                {cropForm.id ? "Edit Crop Type" : "New Crop Type"}
              </h3>
              <button
                onClick={() => setIsEditingCrop(false)}
                aria-label="Close crop editor"
                className="grid place-items-center rounded-lg text-zinc-500 hover:text-zinc-300 max-lg:min-h-11 max-lg:min-w-11"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!editingOriginalId && (
              <div className="mb-4 flex flex-wrap gap-1.5">
                {cropNames.map((name) => (
                  <button
                    type="button"
                    key={name}
                    onClick={() =>
                      setCropForm({ ...cropForm, id: name.toLowerCase(), name })
                    }
                    aria-pressed={cropForm.name === name}
                    className="flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-800 px-2 text-sm aria-pressed:bg-success/10"
                  >
                    <CropIcon name={name} />
                    {name}
                  </button>
                ))}
              </div>
            )}
            {/* Basic Info */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 mb-6">
              <div>
                <label
                  htmlFor="crop-history-crop-name"
                  className="text-xs text-zinc-500 block mb-1"
                >
                  Crop Name
                </label>
                <input
                  id="crop-history-crop-name"
                  autoFocus
                  value={cropForm.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setCropForm((prev) => {
                      const slug = nextName
                        .toLowerCase()
                        .replace(/[^a-z0-9]/g, "_");
                      // Keep any manually-set id; auto-generate while the id
                      // is empty or still matches the slug of the old name.
                      const wasAuto =
                        !prev.id ||
                        prev.id ===
                          prev.name.toLowerCase().replace(/[^a-z0-9]/g, "_");
                      return {
                        ...prev,
                        name: nextName,
                        id: wasAuto ? slug : prev.id,
                      };
                    });
                  }}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100"
                  placeholder="e.g. Coffee, Areca, Pepper"
                />
              </div>
              <div>
                <label
                  htmlFor="crop-history-schedule"
                  className="text-xs text-zinc-500 block mb-1"
                >
                  Schedule Type
                </label>
                <select
                  id="crop-history-schedule"
                  value={cropForm.scheduleType}
                  onChange={(e) =>
                    setCropForm({
                      ...cropForm,
                      scheduleType: e.target.value as
                        | "yearly"
                        | "half-yearly"
                        | "quarterly"
                        | "monthly"
                        | "custom",
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100"
                >
                  <option value="yearly">Yearly (e.g. 2024-25)</option>
                  <option value="half-yearly">Half Yearly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="monthly">Monthly</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="text-xs text-zinc-500 block mb-1">
                  Crop ID{" "}
                  <span className="text-zinc-600">
                    (used by records and the CLI; editing it on an existing crop
                    migrates existing history. Shared links still include this
                    crop.)
                  </span>
                </label>
                <input
                  value={cropForm.id}
                  onChange={(e) =>
                    setCropForm({
                      ...cropForm,
                      id: e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9_]/g, "_"),
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 font-mono"
                  placeholder="e.g. areca"
                />
              </div>
            </div>

            <div className="space-y-6 border-t border-zinc-800 pt-5">
              {/* Step 1: Per-Area Fields */}
              <div>
                <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <label className="text-sm text-zinc-300 font-medium">
                    Step 1: Per-Area Fields
                  </label>
                  <span className="text-xs text-zinc-600">
                    Entered for each area, each period
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mb-3">
                  e.g. &quot;Undried&quot; weight in kg, &quot;OT&quot;
                  percentage. Each area will have its own value.
                </p>
                <div className="flex flex-wrap gap-2 mb-3">
                  {cropForm.sourceFields.map((field, index) => (
                    <div
                      key={index}
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      <FieldChip
                        field={field}
                        color="bg-accent/10 border-accent/20 text-accent"
                        onRemove={() =>
                          setCropForm({
                            ...cropForm,
                            sourceFields: cropForm.sourceFields.filter(
                              (_, fieldIndex) => fieldIndex !== index,
                            ),
                          })
                        }
                        onUpdate={(updated) => {
                          const next = [...cropForm.sourceFields];
                          next[index] = { ...field, ...updated };
                          setCropForm({ ...cropForm, sourceFields: next });
                        }}
                      />
                      {field.type === "number" && (
                        <label className="flex items-center gap-1 text-xs text-zinc-400">
                          Totals
                          <select
                            aria-label={`Totals calculation for ${field.name}`}
                            value={
                              field.totalsAggregation === "average"
                                ? "average"
                                : "sum"
                            }
                            onChange={(event) => {
                              const totalsAggregation =
                                event.currentTarget.value === "average"
                                  ? "average"
                                  : "sum";
                              const next = [...cropForm.sourceFields];
                              next[index] = { ...field, totalsAggregation };
                              setCropForm({ ...cropForm, sourceFields: next });
                            }}
                            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100"
                          >
                            <option value="sum">Sum</option>
                            <option value="average">Average</option>
                          </select>
                        </label>
                      )}
                    </div>
                  ))}
                </div>
                <FieldAddForm
                  placeholder="Field name (e.g. Undried)"
                  fieldNameValue={newSourceField}
                  onFieldNameChange={setNewSourceField}
                  onAdd={(name, type, unit) => {
                    setCropForm({
                      ...cropForm,
                      sourceFields: [
                        ...cropForm.sourceFields,
                        {
                          id: name.toLowerCase().replace(/[^a-z0-9]/g, "_"),
                          name,
                          type: type as "number" | "text",
                          unit: unit || undefined,
                        },
                      ],
                    });
                    setNewSourceField("");
                  }}
                />
              </div>

              {/* Step 2: Period-Level Fields */}
              <div>
                <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <label className="text-sm text-zinc-300 font-medium">
                    Step 2: Period-Level Fields
                  </label>
                  <span className="text-xs text-zinc-600">
                    One value per period (not per area)
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mb-3">
                  e.g. &quot;Average Price&quot; in ₹ per 50kg bag — shared
                  across all areas for that period.
                </p>
                <div className="flex flex-wrap gap-2 mb-3">
                  {cropForm.summaryFields.map((f: FieldDef, i: number) => (
                    <FieldChip
                      key={i}
                      field={f}
                      color="bg-success/10 border-success/20 text-success"
                      onRemove={() =>
                        setCropForm({
                          ...cropForm,
                          summaryFields: cropForm.summaryFields.filter(
                            (_: FieldDef, idx: number) => idx !== i,
                          ),
                        })
                      }
                      onUpdate={(updated) => {
                        const next = [...cropForm.summaryFields];
                        next[i] = updated;
                        setCropForm({ ...cropForm, summaryFields: next });
                      }}
                    />
                  ))}
                </div>
                <FieldAddForm
                  placeholder="Field name (e.g. Average Price)"
                  fieldNameValue={newSummaryField}
                  onFieldNameChange={setNewSummaryField}
                  onAdd={(name, type, unit) => {
                    setCropForm({
                      ...cropForm,
                      summaryFields: [
                        ...cropForm.summaryFields,
                        {
                          id: name.toLowerCase().replace(/[^a-z0-9]/g, "_"),
                          name,
                          type: type as "number" | "text",
                          unit: unit || undefined,
                        },
                      ],
                    });
                    setNewSummaryField("");
                  }}
                />
              </div>

              {/* Step 3: Constants */}
              <div>
                <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <label className="text-sm text-zinc-300 font-medium">
                    Step 3: Constants
                  </label>
                  <span className="text-xs text-zinc-600">
                    Fixed values reusable in formulas
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mb-3">
                  e.g. bag size (120kg), conversion factors. Use the constant
                  name directly in formulas.
                </p>
                <div className="flex flex-wrap gap-2 mb-3">
                  {(cropForm.constants || []).map(
                    (c: ConstantDef, i: number) => (
                      <span
                        key={i}
                        className="text-xs bg-warning/10 border border-warning/20 text-warning px-2.5 py-1.5 rounded-lg flex items-center gap-1.5"
                      >
                        {c.name} <span className="text-warning/60">=</span>{" "}
                        <span className="font-mono">{c.value}</span>
                        <X
                          className="w-3 h-3 cursor-pointer hover:text-danger transition-colors"
                          onClick={() =>
                            setCropForm({
                              ...cropForm,
                              constants: (cropForm.constants || []).filter(
                                (_: ConstantDef, idx: number) => idx !== i,
                              ),
                            })
                          }
                        />
                      </span>
                    ),
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 items-end lg:flex">
                  <div className="flex-1">
                    <input
                      value={newConstName}
                      onChange={(e) =>
                        setNewConstName(
                          e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9_]/g, "_"),
                        )
                      }
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          newConstName &&
                          newConstValue
                        ) {
                          e.preventDefault();
                          setCropForm({
                            ...cropForm,
                            constants: [
                              ...(cropForm.constants || []),
                              {
                                id: newConstName,
                                name: newConstName,
                                value: Number(newConstValue),
                              },
                            ],
                          });
                          setNewConstName("");
                          setNewConstValue("");
                        }
                      }}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 font-mono"
                      placeholder="CONSTANT_NAME (e.g. BAG_SIZE)"
                    />
                  </div>
                  <div className="min-w-0 lg:w-28">
                    <input
                      type="number"
                      value={newConstValue}
                      onChange={(e) => setNewConstValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          newConstName &&
                          newConstValue
                        ) {
                          e.preventDefault();
                          setCropForm({
                            ...cropForm,
                            constants: [
                              ...(cropForm.constants || []),
                              {
                                id: newConstName,
                                name: newConstName,
                                value: Number(newConstValue),
                              },
                            ],
                          });
                          setNewConstName("");
                          setNewConstValue("");
                        }
                      }}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      placeholder="Value"
                    />
                  </div>
                  <button
                    onClick={() => {
                      if (newConstName && newConstValue) {
                        setCropForm({
                          ...cropForm,
                          constants: [
                            ...(cropForm.constants || []),
                            {
                              id: newConstName,
                              name: newConstName,
                              value: Number(newConstValue),
                            },
                          ],
                        });
                        setNewConstName("");
                        setNewConstValue("");
                      }
                    }}
                    className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 px-4 py-2 rounded-lg text-sm transition-colors shrink-0 max-lg:min-h-11"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Step 4: Calculated Fields */}
              <div>
                <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <label className="text-sm text-zinc-300 font-medium">
                    Step 4: Calculated Fields
                  </label>
                  <span className="text-xs text-zinc-600">
                    Auto-computed using functions and formulas
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mb-3">
                  Use functions like{" "}
                  <code className="text-success bg-zinc-800 px-1 rounded">
                    SUM(undried)
                  </code>{" "}
                  or{" "}
                  <code className="text-warning bg-zinc-800 px-1 rounded">
                    WEIGHTED_AVG(ot, undried)
                  </code>
                  . Click chips to build your formula.
                </p>

                {/* Existing calculated fields */}
                {cropForm.calculatedFields.length > 0 && (
                  <div className="flex flex-col gap-2 mb-4">
                    {cropForm.calculatedFields.map(
                      (f: CalcFieldDef, i: number) => (
                        <div
                          key={i}
                          className="bg-zinc-800/50 border border-zinc-800 px-3 py-2.5 rounded-lg flex justify-between items-center group"
                        >
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="text-xs font-medium text-accent">
                              {f.name}
                            </span>
                            {f.unit && (
                              <span className="text-xs text-zinc-500">
                                ({f.unit})
                              </span>
                            )}
                            <span className="text-zinc-600">=</span>
                            <code className="text-xs text-zinc-400 font-mono [overflow-wrap:anywhere] bg-zinc-950/20 px-2 py-0.5 rounded">
                              {f.formula}
                            </code>
                            <span
                              className={cn(
                                "text-xs px-1.5 py-0.5 rounded",
                                f.format === "currency"
                                  ? "bg-success/15 text-success"
                                  : f.format === "percentage"
                                    ? "bg-warning/15 text-warning"
                                    : "bg-zinc-800 text-zinc-400",
                              )}
                            >
                              {f.format || "number"}
                            </span>
                          </div>
                          <button
                            aria-label={`Remove ${f.name}`}
                            onClick={() =>
                              setCropForm({
                                ...cropForm,
                                calculatedFields:
                                  cropForm.calculatedFields.filter(
                                    (_: CalcFieldDef, idx: number) => idx !== i,
                                  ),
                              })
                            }
                            className="grid shrink-0 place-items-center rounded-lg text-zinc-500 hover:text-danger transition-colors lg:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-lg:min-h-11 max-lg:min-w-11"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ),
                    )}
                  </div>
                )}

                {/* New calculated field form */}
                <div className="space-y-3 rounded-xl border border-dashed border-zinc-700 bg-zinc-900 p-3 lg:p-4">
                  <div className="grid grid-cols-2 gap-2 lg:grid-cols-[1fr_auto_auto] lg:gap-3">
                    <div className="col-span-2 min-w-0 lg:col-span-1">
                      <label className="text-xs text-zinc-500 mb-1 block">
                        Field Name
                      </label>
                      <input
                        value={newCalcName}
                        onChange={(e) => setNewCalcName(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600"
                        placeholder="e.g. Total Weight, Average OT, Approx Income"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-500 mb-1 block">
                        Display as
                      </label>
                      <select
                        value={newCalcFormat}
                        onChange={(e) =>
                          setNewCalcFormat(
                            e.target.value as
                              | "number"
                              | "currency"
                              | "percentage",
                          )
                        }
                        className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 h-[38px] max-lg:w-full"
                      >
                        <option value="number">Number</option>
                        <option value="currency">Currency (₹)</option>
                        <option value="percentage">Percentage</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-zinc-500 mb-1 block">
                        Unit
                      </label>
                      <input
                        value={newCalcUnit}
                        onChange={(e) => setNewCalcUnit(e.target.value)}
                        className="w-full bg-zinc-950 lg:w-20 border border-zinc-800 rounded-lg px-2 py-2 text-sm text-zinc-100 placeholder-zinc-600"
                        placeholder="kg, %"
                      />
                    </div>
                  </div>

                  <FormulaBuilder
                    formula={newCalcFormula}
                    onFormulaChange={setNewCalcFormula}
                    sourceFields={cropForm.sourceFields}
                    summaryFields={cropForm.summaryFields}
                    calculatedFields={cropForm.calculatedFields}
                    constants={cropForm.constants || []}
                  />

                  <div className="flex justify-end pt-1">
                    <button
                      onClick={addCalcField}
                      disabled={!newCalcName.trim() || !newCalcFormula.trim()}
                      className="bg-success-muted hover:bg-success disabled:opacity-40 disabled:hover:bg-success-muted text-zinc-50 px-5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" /> Add Calculated Field
                    </button>
                  </div>
                </div>
              </div>

              {/* Step 5: Analytics Config */}
              {(cropForm.sourceFields.length > 0 ||
                cropForm.calculatedFields.length > 0) && (
                <div>
                  <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <label className="text-sm text-zinc-300 font-medium">
                      Step 5: Analytics Tags
                    </label>
                    <span className="text-xs text-zinc-600">
                      Tell the analytics tab which fields matter
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 mb-3">
                    Select the primary yield field and revenue field so KPIs and
                    charts display correctly.
                  </p>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
                    <div>
                      <label className="text-xs text-zinc-500 mb-1 block">
                        Primary Yield (per-area field)
                      </label>
                      <select
                        value={cropForm.analyticsConfig?.yieldFieldId || ""}
                        onChange={(e) =>
                          setCropForm({
                            ...cropForm,
                            analyticsConfig: {
                              ...cropForm.analyticsConfig,
                              yieldFieldId: e.target.value || undefined,
                            },
                          })
                        }
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100"
                      >
                        <option value="">Auto-detect (first field)</option>
                        {cropForm.sourceFields.map((f: FieldDef) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                            {f.unit ? ` (${f.unit})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-zinc-500 mb-1 block">
                        Revenue / Income (calculated field)
                      </label>
                      <select
                        value={cropForm.analyticsConfig?.revenueFieldId || ""}
                        onChange={(e) =>
                          setCropForm({
                            ...cropForm,
                            analyticsConfig: {
                              ...cropForm.analyticsConfig,
                              revenueFieldId: e.target.value || undefined,
                            },
                          })
                        }
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100"
                      >
                        <option value="">
                          Auto-detect (first currency field)
                        </option>
                        {cropForm.calculatedFields.map((f: CalcFieldDef) => (
                          <option key={f.id} value={f.id}>
                            {f.name} ({f.format})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-zinc-800 bg-zinc-950 py-3 lg:gap-3 lg:pb-0 lg:pt-4">
              <button
                onClick={() => setIsEditingCrop(false)}
                className="min-h-11 lg:min-h-0 px-4 lg:px-5 py-2.5 rounded-lg text-sm text-zinc-400 hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveCrop}
                disabled={!cropForm.name.trim()}
                className="max-lg:min-h-11 bg-success-muted hover:bg-success disabled:opacity-40 text-zinc-50 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
              >
                <Save className="w-4 h-4" /> Save Crop Type
              </button>
            </div>
          </div>
        )}

        {/* Existing Crops */}
        <div className="space-y-4">
          {(settings.crops || []).map((crop: CropConfig) => (
            <div
              key={crop.id}
              className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 p-3 lg:p-5"
            >
              <div className="flex items-start justify-between gap-2 lg:mb-4">
                <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                  <h3 className="flex items-center gap-2 text-zinc-100 font-semibold text-lg">
                    <CropIcon name={crop.name} />
                    {crop.name}
                  </h3>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-xs text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded-full">
                      {crop.scheduleType}
                    </span>
                    <span className="text-xs text-zinc-500 font-mono">
                      id: {crop.id}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1 lg:gap-2">
                  <button
                    onClick={() => handleEditCrop(crop)}
                    aria-label={`Edit ${crop.name}`}
                    className="grid place-items-center rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 max-lg:min-h-11 max-lg:min-w-11"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    aria-label={`Delete ${crop.name}`}
                    onClick={() => handleDeleteCrop(crop.id)}
                    className="grid place-items-center rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-danger max-lg:min-h-11 max-lg:min-w-11"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                aria-expanded={expandedCrops.includes(crop.id)}
                onClick={() =>
                  setExpandedCrops((current) =>
                    current.includes(crop.id)
                      ? current.filter((id) => id !== crop.id)
                      : [...current, crop.id],
                  )
                }
                className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 border-t border-zinc-800 text-left text-sm font-medium text-zinc-300 lg:hidden"
              >
                Fields and formulas
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-4",
                    expandedCrops.includes(crop.id) && "rotate-180",
                  )}
                />
              </button>
              <div
                className={cn(
                  "grid-cols-1 gap-4 border-t border-zinc-800 pt-4 sm:grid-cols-2 lg:grid lg:grid-cols-4 lg:gap-6",
                  expandedCrops.includes(crop.id) ? "grid" : "hidden",
                )}
              >
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Per-Area Fields
                  </h4>
                  <div className="flex flex-col gap-1.5">
                    {(crop.sourceFields || []).map((f: FieldDef) => (
                      <div
                        key={f.id}
                        className="flex justify-between items-center bg-accent/5 border border-accent/10 px-2.5 py-1.5 rounded-md"
                      >
                        <span className="text-xs text-accent">
                          {f.name}{" "}
                          {f.unit && (
                            <span className="text-accent/50">({f.unit})</span>
                          )}
                        </span>
                        <span className="text-xs text-zinc-500 font-mono">
                          {f.type || "number"}
                        </span>
                      </div>
                    ))}
                    {!crop.sourceFields?.length && (
                      <p className="text-xs text-zinc-600">None</p>
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Period-Level Fields
                  </h4>
                  <div className="flex flex-col gap-1.5">
                    {(crop.summaryFields || []).map((f: FieldDef) => (
                      <div
                        key={f.id}
                        className="flex justify-between items-center bg-success/5 border border-success/10 px-2.5 py-1.5 rounded-md"
                      >
                        <span className="text-xs text-success">
                          {f.name}{" "}
                          {f.unit && (
                            <span className="text-success/50">({f.unit})</span>
                          )}
                        </span>
                        <span className="text-xs text-zinc-500 font-mono">
                          {f.type || "number"}
                        </span>
                      </div>
                    ))}
                    {!crop.summaryFields?.length && (
                      <p className="text-xs text-zinc-600">None</p>
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Constants
                  </h4>
                  <div className="flex flex-col gap-1.5">
                    {(crop.constants || []).map((c: ConstantDef) => (
                      <div
                        key={c.id}
                        className="flex justify-between items-center bg-warning/5 border border-warning/10 px-2.5 py-1.5 rounded-md"
                      >
                        <span className="text-xs text-warning font-mono">
                          {c.name}
                        </span>
                        <span className="text-xs text-warning/60 font-mono">
                          {c.value}
                        </span>
                      </div>
                    ))}
                    {!crop.constants?.length && (
                      <p className="text-xs text-zinc-600">None</p>
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Calculated Fields
                  </h4>
                  <div className="flex flex-col gap-2">
                    {(crop.calculatedFields || []).map((f: CalcFieldDef) => (
                      <div
                        key={f.id}
                        className="bg-accent/10 border border-accent/20 p-2.5 rounded-md"
                      >
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-medium text-accent">
                            {f.name}{" "}
                            {f.unit && (
                              <span className="text-accent/40">({f.unit})</span>
                            )}
                          </span>
                          <span
                            className={cn(
                              "text-xs px-1.5 py-0.5 rounded",
                              f.format === "currency"
                                ? "bg-success/15 text-success"
                                : f.format === "percentage"
                                  ? "bg-warning/15 text-warning"
                                  : "bg-zinc-800 text-zinc-400",
                            )}
                          >
                            {f.format}
                          </span>
                        </div>
                        <code className="text-xs text-accent/40 mt-1.5 block font-mono [overflow-wrap:anywhere] bg-zinc-950/20 p-1.5 rounded">
                          {f.formula}
                        </code>
                      </div>
                    ))}
                    {!crop.calculatedFields?.length && (
                      <p className="text-xs text-zinc-600">None</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
          {!settings.crops?.length && !isEditingCrop && (
            <p className="text-sm text-zinc-500 py-8 text-center border-dashed border-2 border-zinc-800 rounded-xl">
              No crops configured. Click &quot;Create New Crop Type&quot; to
              begin.
            </p>
          )}
        </div>
      </div>

      {saving && (
        <div className="fixed bottom-6 right-6 bg-zinc-800 border border-zinc-700 text-zinc-50 px-4 py-2 rounded-full text-sm flex items-center gap-2 shadow-xl animate-fade-in-up z-50">
          <RefreshCw className="w-4 h-4 animate-spin" /> Saving Settings...
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        description={confirmState.description}
        onConfirm={confirmState.onConfirm}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        variant={confirmState.variant}
      />

      <Toast
        message={toastState.message}
        type={toastState.type}
        isVisible={toastState.isVisible}
        onClose={() => setToastState({ ...toastState, isVisible: false })}
      />
    </div>
  );
}
