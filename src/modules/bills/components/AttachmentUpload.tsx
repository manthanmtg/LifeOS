"use client";

import { useState, useCallback, type DragEvent } from "react";
import { Upload, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Bill } from "../types";

interface AttachmentUploadProps {
  bill: Bill;
  disabled: boolean;
  setUploading: (value: boolean) => void;
  onUploaded: (bill: Bill) => void;
}

export default function AttachmentUpload({
  bill,
  disabled,
  setUploading,
  onUploaded,
}: AttachmentUploadProps) {
  const [dragging, setDragging] = useState(false);

  const [uploadProgress, setUploadProgress] = useState("");
  const uploading = !!uploadProgress;
  const [error, setError] = useState("");

  const uploadFiles = useCallback(
    async (files: File[]) => {
      const validFiles = files.filter((f) => {
        if (!f.type.startsWith("image/") && f.type !== "application/pdf")
          return false;
        if (f.size > 5 * 1024 * 1024) return false;
        return true;
      });

      if (
        validFiles.length !== files.length ||
        validFiles.some((f) => !f.size)
      ) {
        setError("Choose only nonempty images or PDFs up to 5 MB.");
        return;
      }

      if (validFiles.length + bill.payload.attachments.length > 50) {
        setError("A bill can have up to 50 files.");
        return;
      }
      setError("");
      const attachments = [...bill.payload.attachments];
      setUploading(true);

      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        setUploadProgress(
          `Uploading ${i + 1}/${validFiles.length}: ${file.name}`,
        );
        try {
          const raw = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
          const data = raw.split(",")[1];

          const res = await fetch(`/api/bills/${bill._id}/attachments`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filename: file.name,
              content_type: file.type,
              data,
            }),
          });

          if (!res.ok) throw new Error();
          attachments.push((await res.json()).data);
        } catch {
          setError(
            `Couldn’t upload ${file.name}. The remaining files were skipped.`,
          );
          break;
        }
      }
      if (attachments.length !== bill.payload.attachments.length)
        onUploaded({ ...bill, payload: { ...bill.payload, attachments } });
      setUploading(false);
      setUploadProgress("");
    },
    [bill, onUploaded, setUploading],
  );

  const handleDrop = useCallback(
    (e: DragEvent<HTMLLabelElement>) => {
      e.preventDefault();
      setDragging(false);
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) uploadFiles(files);
    },
    [uploadFiles],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) uploadFiles(files);
    e.target.value = "";
  };

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="text-xs text-danger flex items-center gap-1">
          <AlertCircle className="w-3 h-3" /> {error}
        </p>
      )}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col items-center justify-center gap-2 p-4 rounded-xl focus-within:ring-2 focus-within:ring-accent border border-dashed cursor-pointer transition-all",
          dragging
            ? "border-accent bg-accent/5 scale-[1.01]"
            : "border-zinc-700/60 hover:border-zinc-500 bg-zinc-800/20 hover:bg-zinc-800/40",
          disabled && "opacity-60 cursor-not-allowed pointer-events-none",
        )}
      >
        <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center">
          <Upload className="w-5 h-5 text-zinc-400" />
        </div>
        <div className="text-center">
          <p className="text-xs text-zinc-300 font-medium">
            {uploading ? uploadProgress : "Drop files or click to browse"}
          </p>
          <p className="text-xs text-zinc-400 mt-0.5">
            Images & PDFs — max 5 MB each — multiple files supported
          </p>
        </div>
        <input
          type="file"
          accept="image/*,application/pdf"
          multiple
          aria-label="Upload attachments"
          className="sr-only"
          onChange={handleFileChange}
          disabled={disabled}
        />
      </label>
    </div>
  );
}
