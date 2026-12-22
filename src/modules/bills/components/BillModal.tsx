"use client";

import {
  useState,
  useMemo,
  useRef,
  useCallback,
  useId,
  type DragEvent,
} from "react";
import {
  X,
  AlertCircle,
  Upload,
  FileText,
  ImageIcon,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { formatBytes } from "../helpers";
import type { Bill, BillFolder, BillPayload, BillAttachment } from "../types";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { Field, FieldLabel } from "@/components/ui/Field";

interface BillModalProps {
  folders: BillFolder[];
  bill: Bill | null;
  defaultFolderId?: string;
  onClose: () => void;
  onSaved: (bill: Bill) => void;
}

async function encodeAttachment(file: File): Promise<BillAttachment> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  return {
    id: crypto.randomUUID(),
    filename: file.name,
    data: url.split(",")[1],
    size: file.size,
    content_type: file.type,
    uploaded_at: new Date().toISOString(),
  };
}

export default function BillModal({
  folders,
  bill,
  defaultFolderId,
  onClose,
  onSaved,
}: BillModalProps) {
  const [name, setName] = useState(bill?.payload.name ?? "");
  const [billDate, setBillDate] = useState(() =>
    bill?.payload.bill_date
      ? bill.payload.bill_date.substring(0, 10)
      : new Date().toLocaleDateString("sv-SE"),
  );
  const [description, setDescription] = useState(
    bill?.payload.description ?? "",
  );
  const [tags, setTags] = useState(bill?.payload.tags?.join(", ") ?? "");
  const [notes, setNotes] = useState(bill?.payload.notes ?? "");
  const [folderId, setFolderId] = useState<string>(
    bill?.payload.folder_id ?? defaultFolderId ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const [amount, setAmount] = useState<string>(
    bill?.payload.amount !== undefined ? bill.payload.amount.toString() : "",
  );
  const [currency, setCurrency] = useState<string>(
    bill?.payload.currency ?? "INR",
  );
  const [dragging, setDragging] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const titleId = useId();
  const errorId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useDialogAccessibility({
    isOpen: true,
    onClose: () => {
      if (!saving) onClose();
    },
    initialFocusRef: nameInputRef,
  });

  const flatFolders = useMemo(() => {
    const result: { id: string; name: string; depth: number }[] = [];
    const addNodes = (parentId: string | undefined, depth: number) => {
      folders
        .filter((f) => (f.payload.parent_id ?? undefined) === parentId)
        .forEach((f) => {
          result.push({ id: f._id, name: f.payload.name, depth });
          addNodes(f._id, depth + 1);
        });
    };
    addNodes(undefined, 0);
    return result;
  }, [folders]);

  const compressImage = useCallback(
    async (file: File, maxSizeBytes = 1024 * 1024): Promise<File> => {
      if (file.size <= maxSizeBytes || !file.type.startsWith("image/"))
        return file;

      return new Promise((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(url);
          const canvas = document.createElement("canvas");
          let { width, height } = img;

          // Scale down large images
          const maxDim = 2048;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(file);
          ctx.drawImage(img, 0, 0, width, height);

          // Try decreasing quality until under maxSizeBytes
          let quality = 0.8;
          const tryCompress = () => {
            canvas.toBlob(
              (blob) => {
                if (!blob) return resolve(file);
                if (blob.size <= maxSizeBytes || quality <= 0.2) {
                  const compressed = new File([blob], file.name, {
                    type: "image/jpeg",
                    lastModified: Date.now(),
                  });
                  resolve(compressed);
                } else {
                  quality -= 0.15;
                  tryCompress();
                }
              },
              "image/jpeg",
              quality,
            );
          };
          tryCompress();
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(file);
        };
        img.src = url;
      });
    },
    [],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      const accepted = files.filter((f) => {
        if (!f.type.startsWith("image/") && f.type !== "application/pdf")
          return false;
        if (f.type === "application/pdf" && f.size > 5 * 1024 * 1024)
          return false;
        return true;
      });
      if (accepted.length !== files.length || files.some((f) => !f.size)) {
        setError("Only images and PDFs are accepted (PDFs max 5 MB).");
        return;
      }

      setError("");
      setCompressing(true);
      try {
        const processed = await Promise.all(
          accepted.map((f) =>
            f.type.startsWith("image/") ? compressImage(f) : Promise.resolve(f),
          ),
        );
        if (processed.some((f) => f.size > 5 * 1024 * 1024)) {
          setError("Files must be 5 MB or smaller after compression.");
          return;
        }
        setPendingFiles((prev) => [...prev, ...processed]);
      } finally {
        setCompressing(false);
      }
    },
    [compressImage],
  );

  const removeFile = (idx: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Bill name is required");
      return;
    }
    if (saving || compressing) return;
    const labels = Array.from(
      new Set(
        tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    );
    if (labels.length > 20 || labels.some((t) => t.length > 50)) {
      setError("Use up to 20 tags, each 50 characters or fewer.");
      return;
    }
    const existing = bill?.payload.attachments ?? [];
    if (existing.length + pendingFiles.length > 50) {
      setError("A bill can have up to 50 attachments.");
      return;
    }
    // Leave room for metadata within MongoDB's 16 MiB document limit.
    const encodedSize =
      existing.reduce((n, f) => n + (f.data?.length ?? 0), 0) +
      pendingFiles.reduce((n, f) => n + 4 * Math.ceil(f.size / 3), 0);
    if (pendingFiles.length && encodedSize > 16 * 1024 * 1024 - 65536) {
      setError(
        "These files are too large together. Keep the combined size below 12 MB.",
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      // A single write keeps the bill and its files together on validation failure.
      const payload: BillPayload = {
        name: name.trim(),
        bill_date: new Date(billDate).toISOString(),
        amount: amount.trim() ? Number(amount) : undefined,
        currency,
        description: description.trim() || undefined,
        notes: notes.trim() || undefined,
        folder_id: folderId || undefined,
        tags:
          bill && tags === (bill.payload.tags ?? []).join(", ")
            ? bill.payload.tags
            : labels,
        attachments: [
          ...existing,
          ...(await Promise.all(pendingFiles.map(encodeAttachment))),
        ],
      };
      const res = await fetch(bill ? `/api/bills/${bill._id}` : "/api/bills", {
        method: bill ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      if (!res.ok) {
        setError(
          res.status === 413
            ? "Attachments are too large. Try fewer files."
            : "Couldn’t save the bill. Check the fields and files, then try again.",
        );
        return;
      }
      onSaved(bill ? { ...bill, payload } : (await res.json()).data);
    } catch {
      setError("Couldn’t save the bill. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const formId = "bill-modal-form";

  const inputClass =
    "w-full px-3 py-2.5 bg-zinc-950/50 border border-zinc-700 rounded-lg text-zinc-100 text-base sm:text-sm min-w-0 focus:outline-none focus:border-accent/50 focus:ring-1 focus:ring-accent/30 transition-colors";

  return (
    <div className="fixed inset-0 z-50">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-zinc-950/60 backdrop-blur-sm"
        onClick={saving ? undefined : onClose}
      />

      {/* Modal — fixed fullscreen on mobile, centered card on desktop */}
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 60 }}
        transition={{ type: "spring", damping: 28, stiffness: 350 }}
        className={cn(
          "flex flex-col bg-(--surface) shadow-2xl",
          // Mobile: fixed fullscreen — gives flex container definite height
          "fixed inset-0 z-10",
          // Desktop: centered card with max-height
          "sm:absolute sm:inset-auto sm:top-[6dvh] sm:left-1/2 sm:-translate-x-1/2",
          "sm:w-full sm:max-w-xl sm:max-h-[88dvh]",
          "sm:rounded-2xl sm:border sm:border-zinc-700/80",
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={error ? errorId : undefined}
        tabIndex={-1}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 [padding-top:max(0.875rem,env(safe-area-inset-top))] border-b border-zinc-800">
          <h2 id={titleId} className="text-lg font-semibold text-zinc-100">
            {bill ? "Edit Bill" : "New Bill"}
          </h2>
          <button
            type="button"
            onClick={saving ? undefined : onClose}
            aria-label="Close bill editor"
            className="min-h-11 min-w-11 p-2 -mr-2 text-zinc-500 hover:text-zinc-300 rounded-lg hover:bg-zinc-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable form body */}
        <form
          id={formId}
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]"
        >
          <fieldset
            disabled={saving}
            className="min-w-0 px-5 py-4 space-y-4 [&_label]:normal-case [&_label]:tracking-normal [&_label]:text-[13px] [&_label]:text-zinc-200"
          >
            {/* Name */}
            <Field>
              <FieldLabel htmlFor="bill-name" required>
                Name
              </FieldLabel>
              <input
                ref={nameInputRef}
                id="bill-name"
                type="text"
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Electricity Bill"
                className={cn(inputClass, "placeholder-zinc-500")}
                required
              />
            </Field>

            <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] sm:grid-cols-[1.2fr_5.5rem_1fr] gap-3">
              {/* Date */}
              <Field>
                <FieldLabel htmlFor="bill-date" required>
                  Date
                </FieldLabel>
                <input
                  id="bill-date"
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className={inputClass}
                  required
                />
              </Field>

              {/* Currency */}
              <Field className="min-w-0">
                <FieldLabel htmlFor="bill-currency">Currency</FieldLabel>
                <input
                  id="bill-currency"
                  type="text"
                  required
                  pattern="[A-Z]{3}"
                  title="Three-letter currency code"
                  maxLength={3}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  placeholder="INR"
                  className={cn(inputClass, "uppercase")}
                />
              </Field>

              {/* Amount */}
              <Field className="min-w-0 col-span-full sm:col-span-1">
                <FieldLabel htmlFor="bill-amount">Amount</FieldLabel>
                <input
                  id="bill-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {/* Folder */}
              <Field>
                <FieldLabel htmlFor="bill-folder">Folder</FieldLabel>
                <select
                  id="bill-folder"
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Unfiled</option>
                  {flatFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {"\u2014".repeat(f.depth)} {f.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field>
                <FieldLabel htmlFor="bill-tags">Tags</FieldLabel>
                <input
                  id="bill-tags"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="Separate with commas"
                  className={inputClass}
                />
              </Field>
            </div>
            {/* Attachments */}
            <Field>
              <FieldLabel htmlFor="bill-attachments">Attachments</FieldLabel>
              <label
                htmlFor="bill-attachments"
                onDragOver={(e: DragEvent<HTMLLabelElement>) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e: DragEvent<HTMLLabelElement>) => {
                  e.preventDefault();
                  setDragging(false);
                  if (!saving && !compressing)
                    void addFiles(Array.from(e.dataTransfer.files));
                }}
                className={cn(
                  "flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl focus-within:ring-2 focus-within:ring-accent border border-dashed cursor-pointer transition-all",
                  dragging
                    ? "border-accent bg-accent/5"
                    : "border-zinc-700/60 hover:border-zinc-500 bg-zinc-800/20 hover:bg-zinc-800/40",
                )}
              >
                <Upload className="w-5 h-5 text-zinc-500" />
                <p className="text-xs text-zinc-400 font-medium">
                  {compressing
                    ? "Compressing\u2026"
                    : "Drop files or click to browse"}
                </p>
                <p className="text-xs text-zinc-400">
                  Images auto-compressed &middot; PDFs max 5 MB
                </p>
                <input
                  disabled={compressing}
                  id="bill-attachments"
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </label>

              {pendingFiles.length > 0 && (
                <div className="space-y-1 mt-2">
                  {pendingFiles.map((f, i) => {
                    const isImage = f.type.startsWith("image/");
                    return (
                      <div
                        key={`${f.name}-${i}`}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700"
                      >
                        <div
                          className={cn(
                            "w-6 h-6 rounded flex items-center justify-center shrink-0",
                            isImage ? "bg-accent/10" : "bg-danger/10",
                          )}
                        >
                          {isImage ? (
                            <ImageIcon className="w-3.5 h-3.5 text-accent" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-danger" />
                          )}
                        </div>
                        <span className="text-xs text-zinc-300 truncate flex-1 min-w-0">
                          {f.name}
                        </span>
                        <span className="text-xs text-zinc-400 shrink-0">
                          {formatBytes(f.size)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${f.name}`}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            removeFile(i);
                          }}
                          className="p-2 text-zinc-400 hover:text-danger rounded transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {bill && (bill.payload.attachments?.length ?? 0) > 0 && (
                <p className="text-xs text-zinc-400 mt-1">
                  {bill.payload.attachments.length} existing attachment
                  {bill.payload.attachments.length !== 1 ? "s" : ""} (manage in
                  bill detail)
                </p>
              )}
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              {/* Description */}
              <Field>
                <FieldLabel htmlFor="bill-description">Description</FieldLabel>
                <textarea
                  id="bill-description"
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional short description"
                  rows={2}
                  className={cn(inputClass, "placeholder-zinc-500 resize-none")}
                />
              </Field>

              {/* Notes */}
              <Field>
                <FieldLabel htmlFor="bill-notes">Notes</FieldLabel>
                <textarea
                  id="bill-notes"
                  maxLength={5000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes"
                  rows={2}
                  className={cn(inputClass, "placeholder-zinc-500 resize-none")}
                />
              </Field>
            </div>
          </fieldset>
        </form>

        {error && (
          <div
            id={errorId}
            role="alert"
            className="mx-4 mb-2 flex items-center gap-2 p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Footer — always pinned at bottom */}
        <div className="shrink-0 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 border-t border-zinc-800 flex gap-3">
          <button
            type="button"
            onClick={saving ? undefined : onClose}
            className="flex-1 px-4 py-2.5 rounded-xl border border-zinc-700 text-zinc-400 text-sm font-medium hover:bg-zinc-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={saving || compressing}
            className="flex-1 px-4 py-2.5 rounded-xl bg-accent text-zinc-950 text-sm font-bold hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : bill ? "Save Changes" : "Create Bill"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
