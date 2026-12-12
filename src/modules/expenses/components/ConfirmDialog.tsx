"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import { TriangleAlert } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useDialogAccessibility } from "@/components/ui/Dialog";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Accessible confirmation modal (replaces window.confirm/alert flows).
 * Focus is trapped via useDialogAccessibility; Escape cancels.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogAccessibility({
    isOpen: open,
    onClose: onCancel,
    initialFocusRef: cancelRef,
  });

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-xl"
        >
          <motion.div
            ref={dialogRef}
            initial={{ scale: 0.94, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 12 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            aria-describedby="confirm-dialog-message"
            tabIndex={-1}
            className="bg-zinc-900 border border-zinc-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="p-2 bg-danger/10 rounded-xl shrink-0">
                <TriangleAlert
                  className="w-5 h-5 text-danger"
                  aria-hidden="true"
                />
              </div>
              <div>
                <h2
                  id="confirm-dialog-title"
                  className="text-base font-black text-zinc-50"
                >
                  {title}
                </h2>
                <p
                  id="confirm-dialog-message"
                  className="text-xs text-zinc-400 mt-1 leading-relaxed"
                >
                  {message}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                ref={cancelRef}
                type="button"
                onClick={onCancel}
                className="min-h-11 flex-1 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-black text-xs uppercase tracking-widest rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="min-h-11 flex-1 py-3 bg-danger hover:bg-danger-muted text-zinc-50 font-black text-xs uppercase tracking-widest rounded-xl transition-colors"
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
