"use client";

import { useMemo, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { FileText } from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";

// Prevent CSS loading errors by importing the required CSS (even though we disable the layers)
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

// Configure worker for Next.js compatibility in browser only
if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
}

interface PdfThumbnailProps {
  base64Data: string;
  className?: string;
  isListRow?: boolean;
}

export default function PdfThumbnail({
  base64Data,
  className,
  isListRow,
}: PdfThumbnailProps) {
  const [error, setError] = useState(false);

  const file = useMemo(() => {
    try {
      const binary = atob(base64Data);
      const array = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        array[i] = binary.charCodeAt(i);
      }
      return { data: array };
    } catch {
      return null;
    }
  }, [base64Data]);

  if (!file || error) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center bg-zinc-800/50 border-b border-zinc-800",
          className,
        )}
      >
        <FileText
          className={
            isListRow
              ? "w-4 h-4 text-danger/80"
              : "w-10 h-10 text-danger/70 mb-2"
          }
        />
      </div>
    );
  }

  const loadingSkeleton = (
    <div
      role="status"
      aria-label="Loading PDF preview"
      aria-busy="true"
      className={cn(
        "flex h-full w-full flex-col justify-center bg-zinc-900",
        isListRow ? "p-1" : "min-h-24 min-w-24 gap-3 p-4",
      )}
    >
      {isListRow ? (
        <SkeletonBlock className="h-full w-full rounded" />
      ) : (
        <>
          <SkeletonBlock className="h-4 w-2/3" />
          <SkeletonBlock className="h-3 w-full" />
          <SkeletonBlock className="h-3 w-5/6" />
        </>
      )}
    </div>
  );

  return (
    <div
      className={cn(
        "overflow-hidden flex items-center justify-center bg-zinc-800",
        className,
      )}
    >
      <Document
        file={file}
        loading={loadingSkeleton}
        error={() => {
          setError(true);
          return null;
        }}
      >
        <Page
          pageNumber={1}
          width={isListRow ? 80 : 400} // Render width scale
          loading={loadingSkeleton}
          renderTextLayer={false}
          renderAnnotationLayer={false}
          className="opacity-90 group-hover:opacity-100 transition-opacity pointer-events-none"
        />
      </Document>
    </div>
  );
}
