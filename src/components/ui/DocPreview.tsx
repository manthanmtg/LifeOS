"use client";

import { useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  ImageIcon,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import Image from "next/image";
import { useDialogAccessibility } from "./Dialog";
import { SkeletonBlock } from "./Skeletons";

interface DocPreviewProps {
  portalTarget?: HTMLElement;
  src: string | null;
  contentType: string;
  filename: string;
  displayName?: string;
  size?: number;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  navigation?: {
    current: number;
    total: number;
    itemLabel: string;
    onPrevious: () => void;
    onNext: () => void;
  };
  onClose: () => void;
}

export default function DocPreview({
  portalTarget,
  src,
  contentType,
  filename,
  displayName = filename,
  size,
  loading = false,
  error,
  onRetry,
  navigation,
  onClose,
}: DocPreviewProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogAccessibility({
    isOpen: true,
    onClose,
    initialFocusRef: closeRef,
  });

  if (typeof document === "undefined") return null;

  const isPDF = contentType === "application/pdf";
  const isImage = contentType.startsWith("image/");

  const formatBytes = (bytes: number = 0) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return createPortal(
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center p-4 bg-zinc-950/95 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-preview-title"
      tabIndex={-1}
    >
      {/* Header */}
      <div className="absolute top-0 inset-x-0 z-10 flex items-center justify-between max-sm:flex-wrap gap-3 bg-gradient-to-b from-zinc-950/80 to-transparent p-4 sm:p-6">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 shadow-lg">
            {isImage ? (
              <ImageIcon className="w-5 h-5 text-accent" />
            ) : isPDF ? (
              <FileText className="w-5 h-5 text-danger" />
            ) : (
              <FileText className="w-5 h-5 text-zinc-400" />
            )}
          </div>
          <div className="min-w-0">
            <h3
              id="doc-preview-title"
              className="text-zinc-100 text-sm font-bold truncate"
            >
              {displayName}
            </h3>
            <p className="text-zinc-500 text-xs font-medium uppercase tracking-widest mt-0.5">
              {size ? formatBytes(size) : contentType}
            </p>
          </div>
        </div>
        <div
          className={cn(
            "flex shrink-0 items-center gap-2",
            navigation && "max-sm:w-full max-sm:justify-end",
          )}
        >
          {navigation && (
            <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900/95 p-1 shadow-lg">
              <button
                type="button"
                onClick={navigation.onPrevious}
                disabled={navigation.current === 1}
                aria-label={`Previous ${navigation.itemLabel}`}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <ChevronLeft aria-hidden="true" className="h-5 w-5" />
              </button>
              <span
                aria-live="polite"
                className="min-w-12 text-center text-xs font-bold tabular-nums text-zinc-300"
              >
                {navigation.current} of {navigation.total}
              </span>
              <button
                type="button"
                onClick={navigation.onNext}
                disabled={navigation.current === navigation.total}
                aria-label={`Next ${navigation.itemLabel}`}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <ChevronRight aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
          )}
          {src && !loading && (
            <a
              href={src}
              download={filename}
              className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-50 hover:bg-zinc-800 transition-all active:scale-95 shadow-lg group"
              aria-label="Download document"
              title="Download"
            >
              <Download className="w-5 h-5 group-hover:scale-110 transition-transform" />
            </a>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-50 hover:bg-zinc-800 transition-all active:scale-95 shadow-lg group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label="Close document preview"
            title="Close (Esc)"
          >
            <X className="w-5 h-5 group-hover:rotate-90 transition-transform" />
          </button>
        </div>
      </div>

      {/* Content Container */}
      <div
        className={cn(
          "relative w-full h-full flex items-center justify-center pt-20 pb-12",
          navigation && "max-sm:pt-32",
        )}
        onClick={onClose}
      >
        <div
          className={cn(
            "relative w-full h-full max-w-5xl max-h-[85vh] animate-in zoom-in-95 duration-300",
            isPDF && !loading && !error && src
              ? "bg-zinc-50 rounded-xl shadow-2xl overflow-hidden"
              : "",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {loading ? (
            <div
              role="status"
              aria-label={`Loading ${filename}`}
              className="flex h-full w-full flex-col items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-10 motion-safe:animate-pulse"
            >
              <span className="sr-only">Loading document…</span>
              {isPDF ? (
                <div className="flex h-full w-full max-w-3xl flex-col gap-4">
                  <SkeletonBlock className="h-8 w-2/5" />
                  <SkeletonBlock className="h-4 w-full" />
                  <SkeletonBlock className="h-4 w-11/12" />
                  <SkeletonBlock className="h-4 w-4/5" />
                  <SkeletonBlock className="min-h-40 flex-1 w-full rounded-xl" />
                </div>
              ) : (
                <SkeletonBlock className="h-full w-full rounded-xl" />
              )}
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex h-full w-full flex-col items-center justify-center gap-4 text-zinc-300"
            >
              <p className="text-sm">{error}</p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-zinc-50"
                >
                  Try again
                </button>
              )}
            </div>
          ) : !src ? (
            <div
              role="alert"
              className="flex h-full w-full items-center justify-center text-sm text-danger"
            >
              Document preview is unavailable.
            </div>
          ) : isImage ? (
            <div className="relative w-full h-full">
              <Image
                src={src}
                alt={filename}
                fill
                unoptimized
                className="object-contain rounded-lg drop-shadow-2xl"
              />
            </div>
          ) : isPDF ? (
            <iframe
              src={`${src}#toolbar=0&view=Fit`}
              title={filename}
              className="w-full h-full border-none"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-zinc-500 space-y-4">
              <FileText className="w-16 h-16 opacity-20" />
              <p className="text-sm font-medium">
                Preview not available for this file type
              </p>
              <a
                href={src}
                download={filename}
                className="px-6 py-2 bg-accent text-zinc-50 rounded-xl text-xs font-bold uppercase tracking-widest hover:brightness-110 transition-all"
              >
                Download to View
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Footer Info */}
      <div className="absolute bottom-6 text-zinc-500 text-xs font-medium uppercase tracking-widest text-center w-full pointer-events-none opacity-50">
        Click outside to close
      </div>
    </div>,
    portalTarget ?? document.body,
  );
}
