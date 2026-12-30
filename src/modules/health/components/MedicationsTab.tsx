"use client";

import { Plus, Pill, Edit3, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { MEDICATION_STATUS_CONFIG } from "./constants";
import { refillDay } from "@/lib/dashboard/reminders";
import { getTodayDateInput } from "./helpers";
import { dueBadge } from "./DueBadge";
import type { HealthPayload, Medication, MedicationStatus } from "./types";

const MEDICATION_STATUS_ORDER: Record<MedicationStatus, number> = {
  active: 0,
  completed: 1,
  discontinued: 2,
};

interface MedicationsTabProps {
  payload: HealthPayload;
  onAdd: () => void;
  onEdit: (m: Medication) => void;
  onDelete: (id: string) => void;
  renderModal: React.ReactNode;
}

export default function MedicationsTab({
  payload,
  onAdd,
  onEdit,
  onDelete,
  renderModal,
}: MedicationsTabProps) {
  const p = payload;
  const today = getTodayDateInput();
  const sortedMedications = [...p.medications].sort(
    (a, b) =>
      MEDICATION_STATUS_ORDER[a.status] - MEDICATION_STATUS_ORDER[b.status],
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">
          {p.medications.length} medication
          {p.medications.length !== 1 ? "s" : ""}
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 px-4 bg-zinc-50 text-zinc-950 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add
        </button>
      </div>

      {p.medications.length === 0 ? (
        <div className="bg-zinc-900 border border-dashed border-zinc-800 rounded-2xl p-12 text-center">
          <Pill
            className="w-8 h-8 text-zinc-600 mx-auto mb-3"
            aria-hidden="true"
          />
          <p className="text-zinc-400 font-medium">No medications tracked</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedMedications.map((med) => {
            const sConfig = MEDICATION_STATUS_CONFIG[med.status];
            const isActive = med.status === "active";
            return (
              <motion.div
                key={med.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "bg-zinc-900 border rounded-2xl p-4 hover:border-zinc-700 transition-colors group",
                  isActive ? "border-accent/20" : "border-zinc-800",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={cn(
                        "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
                        isActive ? "bg-accent/10" : "bg-zinc-800",
                      )}
                    >
                      <Pill
                        className={cn("w-4 h-4", sConfig.color)}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-200 truncate">
                        {med.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span
                          className={cn(
                            "text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full",
                            sConfig.bg,
                            sConfig.color,
                          )}
                        >
                          {sConfig.label}
                        </span>
                        {med.dosage && (
                          <span className="text-xs text-zinc-400">
                            {med.dosage}
                          </span>
                        )}
                        {med.prescribed_by && (
                          <span className="text-xs text-zinc-400">
                            by {med.prescribed_by}
                          </span>
                        )}
                      </div>
                      {refillDay(med, today) && (
                        <div className="mt-1.5">
                          {dueBadge(med.refill_date, "Refill")}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      aria-label={`Edit ${med.name}`}
                      onClick={() => onEdit(med)}
                      className="inline-flex size-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Edit3 className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${med.name}`}
                      onClick={() => onDelete(med.id)}
                      className="inline-flex size-10 items-center justify-center rounded-lg text-danger transition-colors hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {renderModal}
    </motion.div>
  );
}
