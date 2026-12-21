"use client";

import { CropLibrary } from "./components/CropLibrary";
import { CropIcon, cropNames } from "./components/CropArtwork";
import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  MapPin,
  Variable,
  Calculator,
  ChartColumn,
  Plus,
  Trash2,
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
  const [isEditingArea, setIsEditingArea] = useState(false);
  const [areaName, setAreaName] = useState("");
  const [areaId, setAreaId] = useState("");

  const initialCrop = initialEditor === "add" ? undefined : initialEditor;
  const [isEditingCrop, setIsEditingCrop] = useState(Boolean(initialEditor));
  const top = useRef<HTMLDivElement>(null);
  // A crop opened from deep in the list should start at its name and schedule.
  useEffect(() => {
    const panel = top.current;
    if (panel && panel.getBoundingClientRect().top < 0)
      panel.scrollIntoView?.({ block: "start" });
  }, [isEditingCrop]);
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
    setNewConstName("");
    setNewConstValue("");
    setNewSourceField("");
    setNewSummaryField("");
    setNewCalcName("");
    setNewCalcFormula("");
    setNewCalcFormat("number");
    setNewCalcUnit("");
  };

  const handleAddArea = async () => {
    if (!areaName.trim() || saving) return;
    const newId = areaId || areaName.toLowerCase().replace(/[^a-z0-9]/g, "_");
    if (settings.sources.some((s: AreaDef) => s.id === newId)) {
      showToast("An area with this ID already exists.", "error");
      return;
    }
    const saved = await updateSettings({
      sources: [
        ...(settings.sources || []),
        { id: newId, name: areaName.trim() },
      ],
    });
    if (!saved)
      return showToast("Could not save the area. Try again.", "error");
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
      onConfirm: async () => {
        const saved = await updateSettings({
          sources: settings.sources.filter((s: AreaDef) => s.id !== id),
        });
        if (!saved) return showToast("Could not delete area.", "error");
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
    if (!(await updateSettings({ crops: newCrops }))) {
      if (editingExisting && targetId !== originalId)
        return showToast(
          "The crop ID changed, but settings failed to save. Reload before editing again.",
          "error",
        );
      return showToast(
        "Could not save crop settings. Your changes are still here.",
        "error",
      );
    }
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
      onConfirm: async () => {
        const saved = await updateSettings({
          crops: settings.crops.filter((c: CropConfig) => c.id !== id),
        });
        if (!saved) return showToast("Could not delete crop.", "error");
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
    <div
      ref={top}
      className="min-w-0 scroll-mt-16 space-y-3 max-lg:[&_input]:min-h-11 max-lg:[&_input]:text-base max-lg:[&_select]:min-h-11 max-lg:[&_select]:text-base lg:space-y-6"
    >
      {!isEditingCrop ? (
        <CropLibrary
          settings={settings}
          onEdit={handleEditCrop}
          onAdd={() => {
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
          onDelete={handleDeleteCrop}
          onArea={() => setIsEditingArea(true)}
          onDeleteArea={handleDeleteArea}
          areaForm={
            isEditingArea && (
              <div className="grid grid-cols-[1fr_auto] items-end gap-3">
                <div className="col-span-2 min-w-0 flex-1 space-y-1.5">
                  <label
                    htmlFor="crop-history-area-name"
                    className="text-xs text-zinc-300"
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
                      if (
                        !areaId ||
                        areaId ===
                          areaName.toLowerCase().replace(/[^a-z0-9]/g, "_")
                      )
                        setAreaId(
                          newName.toLowerCase().replace(/[^a-z0-9]/g, "_"),
                        );
                    }}
                    placeholder="e.g. Old Home, Balehalli Thota"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100"
                  />
                </div>
                <div className="col-span-2 min-w-0 flex-1 space-y-1.5">
                  <label
                    htmlFor="crop-history-area-id"
                    className="text-xs text-zinc-300"
                  >
                    Unique ID (auto-generated)
                  </label>
                  <input
                    id="crop-history-area-id"
                    value={areaId}
                    onChange={(e) =>
                      setAreaId(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9_]/g, "_"),
                      )
                    }
                    placeholder="e.g. old_home"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 font-mono"
                  />
                </div>
                <button
                  disabled={saving || !areaName.trim()}
                  onClick={handleAddArea}
                  className="bg-zinc-50 text-zinc-950 disabled:opacity-50 px-4 py-2 rounded-lg text-sm font-medium transition-colors max-lg:min-h-11"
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
            )
          }
        />
      ) : (
        <div className="space-y-3 [overflow-wrap:anywhere] [&_input]:min-w-0 [&_select]:min-w-0">
          <section className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-success/10 [&>*]:w-10!">
                <CropIcon name={cropForm.name} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-zinc-400">
                  Crop settings
                </p>
                <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
                  {editingOriginalId
                    ? cropForm.name || "Edit crop"
                    : "New crop"}
                </h2>
              </div>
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              <div>
                <label
                  htmlFor="crop-history-crop-name"
                  className="text-xs text-zinc-300 block mb-1"
                >
                  Crop Name
                </label>
                <input
                  id="crop-history-crop-name"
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
                  className="text-xs text-zinc-300 block mb-1"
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
              <div className="sm:col-span-2">
                <label
                  htmlFor="crop-config-id"
                  className="mb-1 block text-xs text-zinc-300"
                >
                  Crop ID
                </label>
                <input
                  id="crop-config-id"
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
                <p className="mt-2 text-xs text-zinc-400">
                  Records and the CLI use this ID. Changing it moves existing
                  history and preserves shared links.
                </p>
              </div>
            </div>
          </section>
          {/* Step 1: Per-Area Fields */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
              <MapPin className="size-5 text-success" />
              Per-area fields
            </h3>
            <p className="mb-4 mt-1 text-sm text-zinc-400">
              Record values for each plot, such as weight in kg or outturn in %.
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
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
              <CalendarDays className="size-5 text-success" />
              Period fields
            </h3>
            <p className="mb-4 mt-1 text-sm text-zinc-400">
              Enter one value for all areas each period, such as the price per
              bag.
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
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
              <Variable className="size-5 text-success" />
              Constants
            </h3>
            <p className="mb-4 mt-1 text-sm text-zinc-400">
              Define fixed values such as the weight of a bag to reuse in
              formulas.
            </p>
            <div className="flex flex-wrap gap-2 mb-3">
              {(cropForm.constants || []).map((c: ConstantDef, i: number) => (
                <span
                  key={i}
                  className="max-w-full text-xs bg-warning/10 border border-warning/20 text-warning pl-3 rounded-xl flex items-center gap-1.5"
                >
                  {c.name} <span className="text-warning/60">=</span>{" "}
                  <span className="font-mono">{c.value}</span>
                  <button
                    type="button"
                    aria-label={`Remove constant ${c.name}`}
                    className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-danger/10 hover:text-danger"
                    onClick={() =>
                      setCropForm({
                        ...cropForm,
                        constants: (cropForm.constants || []).filter(
                          (_: ConstantDef, idx: number) => idx !== i,
                        ),
                      })
                    }
                  >
                    <X className="size-4" />
                  </button>
                </span>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 items-end lg:flex">
              <div className="flex-1">
                <input
                  value={newConstName}
                  onChange={(e) =>
                    setNewConstName(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"),
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newConstName && newConstValue) {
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
                    if (e.key === "Enter" && newConstName && newConstValue) {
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
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
              <Calculator className="size-5 text-success" />
              Calculated fields
            </h3>
            <p className="mb-4 mt-1 text-sm text-zinc-400">
              Build formulas from your fields and constants. Later formulas can
              use earlier results.
            </p>
            {/* Existing calculated fields */}
            {cropForm.calculatedFields.length > 0 && (
              <div className="flex flex-col gap-2 mb-4">
                {cropForm.calculatedFields.map((f: CalcFieldDef, i: number) => (
                  <div
                    key={i}
                    className="bg-zinc-800/50 border border-zinc-800 px-3 py-2.5 rounded-lg flex justify-between items-center group"
                  >
                    <div className="flex min-w-0 items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-accent">
                        {f.name}
                      </span>
                      {f.unit && (
                        <span className="text-xs text-zinc-300">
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
                          calculatedFields: cropForm.calculatedFields.filter(
                            (_: CalcFieldDef, idx: number) => idx !== i,
                          ),
                        })
                      }
                      className="grid shrink-0 place-items-center rounded-lg text-zinc-500 hover:text-danger transition-colors size-11 hover:bg-danger/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* New calculated field form */}
            <div className="space-y-3 rounded-xl border border-dashed border-zinc-700 bg-zinc-900 p-3 lg:p-4">
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-[1fr_auto_auto] lg:gap-3">
                <div className="col-span-2 min-w-0 lg:col-span-1">
                  <label className="text-xs text-zinc-300 mb-1 block">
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
                  <label className="text-xs text-zinc-300 mb-1 block">
                    Display as
                  </label>
                  <select
                    value={newCalcFormat}
                    onChange={(e) =>
                      setNewCalcFormat(
                        e.target.value as "number" | "currency" | "percentage",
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
                  <label className="text-xs text-zinc-300 mb-1 block">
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
                  className="bg-zinc-50 min-h-11 disabled:opacity-40 text-zinc-950 px-5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Add Calculated Field
                </button>
              </div>
            </div>
          </div>

          {/* Step 5: Analytics Config */}
          {(cropForm.sourceFields.length > 0 ||
            cropForm.calculatedFields.length > 0) && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
              <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
                <ChartColumn className="size-5 text-success" />
                Analytics
              </h3>
              <p className="mb-4 mt-1 text-sm text-zinc-400">
                Choose which fields supply yield and income in your charts.
              </p>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
                <div>
                  <label className="text-xs text-zinc-300 mb-1 block">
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
                  <label className="text-xs text-zinc-300 mb-1 block">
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
                    <option value="">Auto-detect (first currency field)</option>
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
          <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap justify-end gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-2 shadow-lg backdrop-blur lg:bottom-2">
            <button
              onClick={() => setIsEditingCrop(false)}
              className="min-h-11 lg:min-h-0 px-4 lg:px-5 py-2.5 rounded-lg text-sm text-zinc-400 hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveCrop}
              disabled={saving || !cropForm.name.trim()}
              className="min-h-11 bg-zinc-50 text-zinc-950 hover:opacity-90 disabled:opacity-40 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
            >
              <Save className="w-4 h-4" /> Save Crop Type
            </button>
          </div>
        </div>
      )}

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
