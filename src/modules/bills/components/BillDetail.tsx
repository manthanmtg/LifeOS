"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import {
  X,
  Calendar,
  Folder,
  Paperclip,
  Edit3,
  Trash2,
  Eye,
  Download,
  ImageIcon,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { motion, AnimatePresence } from "framer-motion";
import { formatDate, formatBytes, formatAmount } from "../helpers";
import AttachmentUpload from "./AttachmentUpload";
import type { Bill, BillFolder } from "../types";

interface BillDetailProps {
  bill: Bill;
  folder?: BillFolder;
  onClose: () => void;
  onEdit: (bill: Bill) => void;
  onDelete: () => void;
  onBillUpdated: (bill: Bill) => void;
  getReturnFocusTarget?: () => HTMLElement | null;
}

export default function BillDetail({
  bill,
  folder,
  onClose,
  onEdit,
  onDelete,
  onBillUpdated,
  getReturnFocusTarget,
}: BillDetailProps) {
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<
    string | null
  >(null);
  const [previewAttachment, setPreviewAttachment] = useState<
    Bill["payload"]["attachments"][0] | null
  >(null);
  const busy = uploading || deleting || !!deletingAttachmentId;
  const closeDetailsRef = useRef<HTMLButtonElement>(null);
  const closePreviewRef = useRef<HTMLButtonElement>(null);
  const previewOpenerRef = useRef<HTMLButtonElement>(null);
  const previewOpenerKeyRef = useRef<string | null>(null);
  const previewTriggerRefs = useRef(new Map<string, HTMLButtonElement>());
  const dialogRef = useDialogAccessibility({
    isOpen: true,
    onClose: () => {
      if (!busy) onClose();
    },
    initialFocusRef: closeDetailsRef,
    getRestoreFocusTarget: getReturnFocusTarget,
  });
  const previewDialogRef = useDialogAccessibility({
    isOpen: Boolean(previewAttachment),
    onClose: () => setPreviewAttachment(null),
    initialFocusRef: closePreviewRef,
    getRestoreFocusTarget: () => previewOpenerRef.current,
  });

  const handleDeleteBill = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/bills/${bill._id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      onDelete();
    } catch {
      setError("Couldn’t delete the bill. Try again.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!confirm("Permanently delete this attachment?")) return;
    setError("");
    setDeletingAttachmentId(attachmentId);
    try {
      const res = await fetch(
        `/api/bills/${bill._id}/attachments/${attachmentId}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error();
      onBillUpdated({
        ...bill,
        payload: {
          ...bill.payload,
          attachments: bill.payload.attachments.filter(
            (a) => a.id !== attachmentId,
          ),
        },
      });
    } catch {
      setError("Couldn’t delete this file. Try again.");
    } finally {
      setDeletingAttachmentId(null);
    }
  };

  const handleDownload = (attachment: Bill["payload"]["attachments"][0]) => {
    if (!attachment.data) return;
    const a = document.createElement("a");
    a.href = `data:${attachment.content_type};base64,${attachment.data}`;
    a.download = attachment.filename;
    a.click();
  };

  const handlePreview = (
    attachment: Bill["payload"]["attachments"][0],
    openerKey: string,
  ) => {
    if (!attachment.data) return;
    if (
      attachment.content_type.startsWith("image/") ||
      attachment.content_type === "application/pdf"
    ) {
      previewOpenerKeyRef.current = openerKey;
      previewOpenerRef.current =
        previewTriggerRefs.current.get(openerKey) ?? null;
      setPreviewAttachment(attachment);
    } else {
      const blob = new Blob(
        [Uint8Array.from(atob(attachment.data), (c) => c.charCodeAt(0))],
        { type: attachment.content_type },
      );
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
    }
  };

  const setPreviewTriggerRef = (
    openerKey: string,
    button: HTMLButtonElement | null,
  ) => {
    if (button) {
      previewTriggerRefs.current.set(openerKey, button);
    } else {
      previewTriggerRefs.current.delete(openerKey);
    }

    if (previewOpenerKeyRef.current === openerKey) {
      previewOpenerRef.current = button;
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-zinc-950/60 backdrop-blur-sm"
          onClick={busy ? undefined : onClose}
          aria-hidden="true"
        />

        <motion.div
          ref={dialogRef}
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: "spring", damping: 28, stiffness: 350 }}
          className={cn(
            "flex flex-col bg-(--surface) shadow-2xl",
            "fixed inset-0 z-10",
            "sm:absolute sm:inset-auto sm:top-[6vh] sm:left-1/2 sm:-translate-x-1/2",
            "sm:w-full sm:max-w-xl sm:max-h-[88vh]",
            "sm:rounded-2xl sm:border sm:border-zinc-700/80",
          )}
          role="dialog"
          aria-modal="true"
          aria-label={`${bill.payload.name} details`}
          aria-hidden={previewAttachment ? "true" : undefined}
          inert={Boolean(previewAttachment)}
          tabIndex={-1}
        >
          {/* Header */}
          <div className="shrink-0 max-h-[38dvh] overflow-y-auto wrap-anywhere flex items-start gap-3 px-5 py-4 border-b border-zinc-800">
            <div className="min-w-0 flex-1">
              <h2 className="wrap-anywhere text-lg font-semibold text-zinc-100 leading-tight">
                {bill.payload.name}
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                <span className="text-xs text-zinc-400 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {formatDate(bill.payload.bill_date)}
                </span>
                {folder && (
                  <span className="text-xs text-zinc-400 flex items-center gap-1">
                    <Folder className="w-3 h-3" />
                    {folder.payload.name}
                  </span>
                )}
                <span className="text-xs text-zinc-400 flex items-center gap-1">
                  <Paperclip className="w-3 h-3" />
                  {bill.payload.attachments?.length ?? 0} file
                  {(bill.payload.attachments?.length ?? 0) !== 1 ? "s" : ""}
                </span>
                {bill.payload.amount !== undefined && (
                  <span className="text-base font-semibold text-zinc-100 tabular-nums">
                    {formatAmount(bill.payload.amount, bill.payload.currency)}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                disabled={busy}
                onClick={() => onEdit(bill)}
                aria-label="Edit bill"
                title="Edit"
                className="p-2.5 text-zinc-400 hover:text-accent rounded-lg hover:bg-zinc-800 transition-colors"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                ref={closeDetailsRef}
                onClick={busy ? undefined : onClose}
                aria-label="Close details"
                className="p-2.5 text-zinc-400 hover:text-zinc-300 rounded-lg hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5 wrap-anywhere">
            {!!bill.payload.tags?.length && (
              <div className="flex flex-wrap gap-2">
                {bill.payload.tags.map((tag) => (
                  <span
                    key={tag}
                    className="bg-accent/10 text-zinc-200 text-xs rounded-md px-2 py-1"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
            {bill.payload.description && (
              <div>
                <p className="text-sm font-semibold text-zinc-400 mb-1.5">
                  Description
                </p>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  {bill.payload.description}
                </p>
              </div>
            )}

            {bill.payload.notes && (
              <div>
                <p className="text-sm font-semibold text-zinc-400 mb-1.5">
                  Notes
                </p>
                <p className="text-sm text-zinc-400 leading-relaxed whitespace-pre-wrap">
                  {bill.payload.notes}
                </p>
              </div>
            )}

            {/* Attachments */}
            <div>
              <p className="text-sm font-semibold text-zinc-400 mb-3">
                Attachments ({bill.payload.attachments?.length ?? 0})
              </p>

              {/* Image thumbnails grid */}
              {(bill.payload.attachments ?? []).some(
                (a) => a.data && a.content_type.startsWith("image/"),
              ) && (
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {(bill.payload.attachments ?? [])
                    .filter(
                      (a) => a.data && a.content_type.startsWith("image/"),
                    )
                    .map((att) => (
                      <button
                        key={att.id}
                        ref={(button) =>
                          setPreviewTriggerRef(`thumbnail-${att.id}`, button)
                        }
                        onClick={() =>
                          handlePreview(att, `thumbnail-${att.id}`)
                        }
                        aria-label={`Preview ${att.filename}`}
                        className="relative aspect-square rounded-xl overflow-hidden bg-zinc-800 border border-zinc-700 hover:border-zinc-500 transition-colors group"
                      >
                        <Image
                          fill
                          src={`data:${att.content_type};base64,${att.data}`}
                          alt={att.filename}
                          className="object-cover"
                          unoptimized
                          sizes="33vw"
                        />
                        <div className="absolute inset-0 bg-zinc-950/0 group-hover:bg-zinc-950/40 transition-colors flex items-center justify-center">
                          <Eye className="w-5 h-5 text-zinc-50 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </button>
                    ))}
                </div>
              )}

              {/* File list */}
              <div className="space-y-1.5">
                {(bill.payload.attachments ?? []).map((att) => {
                  const isImage = att.content_type.startsWith("image/");
                  return (
                    <div
                      key={att.id}
                      className="flex items-center gap-2 pl-2 pr-1 py-2 rounded-xl border border-zinc-800"
                    >
                      <div
                        className={cn(
                          "w-8 h-8 rounded-lg hidden sm:flex items-center justify-center shrink-0",
                          isImage ? "bg-accent/10" : "bg-danger/10",
                        )}
                      >
                        {isImage ? (
                          <ImageIcon className="w-4 h-4 text-accent" />
                        ) : (
                          <FileText className="w-4 h-4 text-danger" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-zinc-200 wrap-anywhere">
                          {att.filename}
                        </p>
                        <p className="text-xs text-zinc-400">
                          {formatBytes(att.size)}
                        </p>
                      </div>
                      <div className="flex items-center shrink-0">
                        <button
                          ref={(button) =>
                            setPreviewTriggerRef(`action-${att.id}`, button)
                          }
                          onClick={() => handlePreview(att, `action-${att.id}`)}
                          aria-label={`Preview ${att.filename}`}
                          title="Preview"
                          className="p-2.5 text-zinc-400 hover:text-zinc-200 rounded-lg hover:bg-zinc-700 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDownload(att)}
                          aria-label={`Download ${att.filename}`}
                          title="Download"
                          className="p-2.5 text-zinc-400 hover:text-zinc-200 rounded-lg hover:bg-zinc-700 transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteAttachment(att.id)}
                          disabled={busy}
                          aria-label={`Delete ${att.filename}`}
                          title="Delete"
                          className="p-2.5 text-zinc-400 hover:text-danger rounded-lg hover:bg-danger/10 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3">
                <AttachmentUpload
                  bill={bill}
                  disabled={busy}
                  setUploading={setUploading}
                  onUploaded={onBillUpdated}
                />
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="p-3 text-danger text-sm">
              {error}
            </p>
          )}
          {/* Footer */}
          <div className="shrink-0 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 border-t border-zinc-800">
            {confirmDelete ? (
              <div className="flex items-center gap-3">
                <p className="text-xs text-zinc-400 flex-1">
                  Delete this bill permanently?
                </p>
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteBill}
                  disabled={busy}
                  className="px-3 py-1.5 text-xs font-bold text-zinc-50 bg-danger hover:bg-danger/80 rounded-lg transition-colors disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Delete"}
                </button>
              </div>
            ) : (
              <button
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
                className="flex items-center gap-2 py-2 text-sm text-danger hover:underline transition-colors"
              >
                <Trash2 className="w-4 h-4" /> Delete bill
              </button>
            )}
          </div>
        </motion.div>
      </div>

      {/* Image lightbox */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {previewAttachment && (
              <motion.div
                ref={previewDialogRef}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] bg-zinc-950/90 backdrop-blur-md"
                onClick={() => setPreviewAttachment(null)}
                role="dialog"
                aria-modal="true"
                aria-label={`Preview ${previewAttachment.filename}`}
                tabIndex={-1}
              >
                {/* Fixed top bar */}
                <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 py-3">
                  <p className="text-sm text-zinc-300 font-medium truncate">
                    {previewAttachment.filename}
                    <span className="text-zinc-400 ml-2 text-xs">
                      {formatBytes(previewAttachment.size)}
                    </span>
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownload(previewAttachment);
                      }}
                      className="p-2.5 bg-zinc-800/80 text-zinc-300 hover:text-zinc-50 rounded-xl hover:bg-zinc-700 transition-colors"
                      aria-label={`Download ${previewAttachment.filename}`}
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      ref={closePreviewRef}
                      onClick={() => setPreviewAttachment(null)}
                      aria-label="Close preview"
                      className="p-2.5 bg-zinc-800/80 text-zinc-300 hover:text-zinc-50 rounded-xl hover:bg-zinc-700 transition-colors"
                      title="Close (Esc)"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Centered preview */}
                <div
                  className="w-full h-full p-6 pt-20 pb-6"
                  onClick={(e) => e.stopPropagation()}
                >
                  {previewAttachment.content_type.startsWith("image/") ? (
                    <motion.img
                      initial={{ scale: 0.9 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0.9 }}
                      src={`data:${previewAttachment.content_type};base64,${previewAttachment.data}`}
                      alt={previewAttachment.filename}
                      className="w-full h-full rounded-xl object-contain object-center shadow-2xl"
                      onClick={() => setPreviewAttachment(null)}
                    />
                  ) : (
                    <motion.iframe
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.9, opacity: 0 }}
                      src={`data:application/pdf;base64,${previewAttachment.data}#toolbar=0&view=FitH&navpanes=0`}
                      title={previewAttachment.filename}
                      className="block mx-auto w-full max-w-4xl h-full rounded-xl border border-zinc-800 shadow-2xl"
                    />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
