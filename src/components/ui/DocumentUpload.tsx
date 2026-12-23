"use client";

import {
  useCallback,
  useId,
  useRef,
  useState,
  type DragEvent,
  type RefObject,
} from "react";
import { AlertCircle, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

type DocumentUploadProps = (
  | {
      onUpload: (file: {
        filename: string;
        content_type: string;
        data: string;
      }) => Promise<void>;
      onUploadFile?: never;
    }
  | {
      onUploadFile: (
        file: File,
        reportProgress: (sentBytes: number) => void,
      ) => Promise<void>;
      onUpload?: never;
    }
) & {
  maxFileMiB?: number;
  accept?: string;
  validateFile?: (file: File) => string | null;
  prompt?: string;
  helpText?: string;
  inputLabel?: string;
  variant?: "default" | "compact";
  fileInputRef?: RefObject<HTMLInputElement | null>;
  onUploadingChange?: (uploading: boolean) => void;
};

export function readAsBase64(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export default function DocumentUpload({
  onUpload,
  onUploadFile,
  maxFileMiB = 5,
  accept,
  validateFile,
  prompt,
  helpText = `Any file type — max ${maxFileMiB} MiB each — multiple files supported`,
  inputLabel = "Upload document",
  variant = "default",
  fileInputRef,
  onUploadingChange,
}: DocumentUploadProps) {
  const helpTextId = useId();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const internalInputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const inputRef = fileInputRef ?? internalInputRef;
  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (!files.length || busyRef.current) return;
      const rejected = files
        .map(
          (file) =>
            validateFile?.(file) ??
            (file.size > maxFileMiB * 1024 * 1024
              ? `File exceeds ${maxFileMiB} MiB limit`
              : null),
        )
        .find(Boolean);
      if (rejected) {
        setError(rejected);
        return;
      }
      setError("");
      busyRef.current = true;
      setUploading(true);
      onUploadingChange?.(true);
      const failures: string[] = [];
      try {
        for (const [index, file] of files.entries()) {
          const label = `Uploading ${index + 1}/${files.length}`;
          setProgress(`${label}: ${file.name}`);
          try {
            if (onUploadFile) {
              await onUploadFile(file, (sent) => {
                const percent = Math.floor((sent / file.size) * 100);
                setProgress(`${label} · ${percent}% · ${file.name}`);
              });
              continue;
            }
            await onUpload({
              filename: file.name,
              content_type: file.type || "application/octet-stream",
              data: await readAsBase64(file),
            });
          } catch (cause) {
            failures.push(
              cause instanceof Error
                ? cause.message
                : `Failed to upload ${file.name}`,
            );
          }
        }
      } finally {
        busyRef.current = false;
        setUploading(false);
        onUploadingChange?.(false);
        setProgress("");
      }
      if (failures.length) setError(failures[0]);
    },
    [maxFileMiB, onUpload, onUploadFile, onUploadingChange, validateFile],
  );
  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setDragging(false);
      void uploadFiles(Array.from(event.dataTransfer.files));
    },
    [uploadFiles],
  );
  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="flex items-center gap-1 text-xs text-danger">
          <AlertCircle aria-hidden="true" className="h-3 w-3" /> {error}
        </p>
      )}
      <div
        role="button"
        tabIndex={uploading ? -1 : 0}
        aria-label={inputLabel}
        aria-describedby={helpTextId}
        aria-disabled={uploading}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !uploading && inputRef.current?.click()}
        onKeyDown={(event) => {
          if (!uploading && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          variant === "compact" ? "min-h-20 p-3" : "p-5",
          dragging
            ? "scale-[1.01] border-accent bg-accent/5"
            : "border-zinc-700/60 bg-zinc-800/20 hover:border-zinc-500 hover:bg-zinc-800/40",
          uploading && "pointer-events-none cursor-not-allowed opacity-60",
        )}
      >
        <div
          className={cn(
            "flex items-center justify-center rounded-xl bg-zinc-800",
            variant === "compact" ? "h-8 w-8" : "h-10 w-10",
          )}
        >
          <Upload aria-hidden="true" className="h-5 w-5 text-zinc-400" />
        </div>
        <div className="min-w-0 max-w-full text-center [overflow-wrap:anywhere]">
          <p
            role="status"
            aria-live="polite"
            className="text-xs font-medium text-zinc-300"
          >
            {uploading
              ? progress
              : (prompt ??
                (variant === "compact"
                  ? "Drag files here or click to upload"
                  : "Drop files or click to browse"))}
          </p>
          <p id={helpTextId} className="mt-0.5 text-xs text-zinc-500">
            {helpText}
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          aria-label={inputLabel}
          accept={accept}
          multiple
          className="hidden"
          disabled={uploading}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length) void uploadFiles(files);
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
