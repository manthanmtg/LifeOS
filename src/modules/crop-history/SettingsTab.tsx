"use client";

import { CropLibrary } from "./components/CropLibrary";
import { CropIcon, cropNames } from "./components/CropArtwork";
import { useEffect, useRef, useState } from "react";
import { ChartColumn, Save, X, RefreshCw } from "lucide-react";

import { confirmDiscard, useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { cropChanged } from "./lib/crop-draft";
import { cn } from "@/lib/utils";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Toast, { ToastType } from "@/components/ui/Toast";

import {
  AreaDef,
  CropConfig,
  ModuleSettings as Settings,
  FieldDef,
  CalcFieldDef,
} from "./AdminView";

import { CropFields, type FieldEditorTarget } from "./components/CropFields";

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
  // Keep the baseline independent of optimistic settings updates and failed saves.
  const [originalCrop, setOriginalCrop] = useState(cropForm);
  const editingOriginalId = originalCrop.id;
  const [editor, setEditor] = useState<FieldEditorTarget | null>(null);
  const [fieldDirty, setFieldDirty] = useState(false);
  const changed = isEditingCrop && cropChanged(originalCrop, cropForm);
  const areaDirty = isEditingArea && Boolean(areaName.trim() || areaId);
  const canSave =
    changed && !editor && !saving && Boolean(cropForm.name.trim());
  useUnsavedChanges(changed || fieldDirty || areaDirty);

  function closeCrop() {
    if ((changed || fieldDirty) && !confirmDiscard()) return;
    setEditor(null);
    setFieldDirty(false);
    setIsEditingCrop(false);
  }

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
    if (!canSave) return;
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
    setEditor(null);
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
    setOriginalCrop(crop);
    setEditor(null);
    setIsEditingCrop(true);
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
            handleEditCrop({
              id: "",
              name: "",
              scheduleType: "yearly",
              sourceFields: [],
              summaryFields: [],
              calculatedFields: [],
              constants: [],
              analyticsConfig: {},
            });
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
                    if (areaDirty && !confirmDiscard()) return;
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
                onClick={closeCrop}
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
          <CropFields
            crop={cropForm}
            onChange={setCropForm}
            editor={editor}
            setEditor={setEditor}
            onDirtyChange={setFieldDirty}
          />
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
          <div
            className={cn(
              "flex flex-wrap justify-end gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-2 shadow-lg backdrop-blur",
              !editor &&
                "sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 lg:bottom-2",
            )}
          >
            {editor ? (
              <button
                type="button"
                className="min-h-11 px-3 text-sm font-medium text-accent"
                onClick={() =>
                  document
                    .getElementById("crop-field-editor")
                    ?.scrollIntoView({ block: "start" })
                }
              >
                Return to field
              </button>
            ) : (
              <button
                onClick={closeCrop}
                className="min-h-11 lg:min-h-0 px-4 lg:px-5 py-2.5 rounded-lg text-sm text-zinc-400 hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
            )}
            <button
              onClick={handleSaveCrop}
              disabled={!canSave}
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
