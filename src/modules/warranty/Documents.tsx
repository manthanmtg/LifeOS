"use client";
import { useState, useRef, useEffect } from "react";
import { Check, Download, FileText, Pencil, Trash2, X } from "lucide-react";
import DocPreview from "@/components/ui/DocPreview";
import DocumentUpload from "@/components/ui/DocumentUpload";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { canPreviewWarrantyDocument } from "@/lib/warranty/files";
import {
  splitDocumentFilename,
  validateDocumentFilename,
} from "@/lib/expense-spaces/document-filename";
import { button, heading, panel, type Item } from "./inventory";
import { cn } from "@/lib/utils";
type WarrantyDocument = {
  _id: string;
  payload: {
    filename: string;
    content_type: string;
    size: number;
    kind: string;
  };
};

const kinds = {
  invoice: "Invoice",
  warranty: "Warranty",
  manual: "Manual",
  service_receipt: "Service receipt",
  photo: "Photo",
  other: "Other",
};
export default function Documents({ selected }: { selected: Item }) {
  const [kind, setKind] = useState("invoice");
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const path = "/api/warranty/" + selected._id + "/documents";
  const [documents, setDocuments] = useState<WarrantyDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [preview, setPreview] = useState<{
    document: WarrantyDocument;
    src: string | null;
    loading: boolean;
    error: string;
  } | null>(null);
  const previewRequestRef = useRef(0);
  const [editingDocumentId, setEditingDocumentId] = useState<string | null>(
    null,
  );
  const [draftDocumentName, setDraftDocumentName] = useState("");
  const [renameError, setRenameError] = useState("");
  const [renaming, setRenaming] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function loadDocuments() {
      setDocumentsLoading(true);
      setFailed(false);
      try {
        const response = await fetch(path, { signal });
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.data?.documents))
          throw new Error();
        if (!signal.aborted) setDocuments(body.data.documents);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) setDocumentsLoading(false);
      }
    }
    void loadDocuments();
    return () => {
      controller.abort();
      previewRequestRef.current++;
    };
  }, [path, retry]);

  useEffect(() => {
    const src = preview?.src;
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  }, [preview?.src]);

  const previewDocument = async (item: Item, document: WarrantyDocument) => {
    const requestId = ++previewRequestRef.current;
    setPreview({ document, src: null, loading: true, error: "" });
    try {
      const response = await fetch(
        `/api/warranty/${item._id}/documents/${document._id}`,
      );
      if (!response.ok) throw new Error("Failed to open document");
      const src = URL.createObjectURL(await response.blob());
      if (requestId !== previewRequestRef.current) {
        URL.revokeObjectURL(src);
        return;
      }
      setPreview({ document, src, loading: false, error: "" });
    } catch (cause) {
      if (requestId === previewRequestRef.current) {
        setPreview({
          document,
          src: null,
          loading: false,
          error:
            cause instanceof Error ? cause.message : "Failed to open document",
        });
      }
    }
  };

  const closePreview = () => {
    previewRequestRef.current += 1;
    setPreview(null);
  };

  const beginRenameDocument = (document: WarrantyDocument) => {
    setEditingDocumentId(document._id);
    setDraftDocumentName(
      splitDocumentFilename(document.payload.filename).basename,
    );
    setRenameError("");
  };

  const cancelRenameDocument = () => {
    setEditingDocumentId(null);
    setDraftDocumentName("");
    setRenameError("");
  };

  const saveRenameDocument = async (item: Item, document: WarrantyDocument) => {
    const { extension } = splitDocumentFilename(document.payload.filename);
    const filename = `${draftDocumentName.trim()}${extension}`;
    const validationError = validateDocumentFilename(filename);
    if (validationError) {
      setRenameError(validationError);
      return;
    }
    if (filename === document.payload.filename) {
      cancelRenameDocument();
      return;
    }

    setRenaming(true);
    setRenameError("");
    try {
      const response = await fetch(
        `/api/warranty/${item._id}/documents/${document._id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: draftDocumentName.trim() }),
        },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || "Failed to rename document");
      const renamed = body.data as WarrantyDocument;
      setDocuments((current) =>
        current.map((entry) => (entry._id === renamed._id ? renamed : entry)),
      );
      if (preview?.document._id === renamed._id) {
        setPreview({ ...preview, document: renamed });
      }
      cancelRenameDocument();
    } catch (cause) {
      setRenameError(
        cause instanceof Error ? cause.message : "Failed to rename document",
      );
    } finally {
      setRenaming(false);
    }
  };

  async function remove(doc: WarrantyDocument) {
    if (
      !window.confirm(
        "Delete " +
          doc.payload.filename +
          "? This can only be recovered from a backup.",
      )
    )
      return;
    setError("");
    try {
      const response = await fetch(path + "/" + doc._id, { method: "DELETE" });
      if (!response.ok) throw new Error();
      setDocuments((current) => current.filter((d) => d._id !== doc._id));
    } catch {
      setError("Could not delete this file. Please try again.");
    }
  }
  return (
    <section
      aria-labelledby="warranty-documents-heading"
      className={cn(panel, "space-y-3 p-4 sm:p-5")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id="warranty-documents-heading"
          className={cn(heading, "flex items-center gap-2")}
        >
          <FileText className="size-5 text-accent" aria-hidden="true" />
          Documents
        </h3>
        <select
          aria-label="Upload document type"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="min-h-11 rounded-xl border border-zinc-700 bg-(--surface) px-2 text-sm"
        >
          {Object.entries(kinds).map(([key, value]) => (
            <option key={key} value={key}>
              {value}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {documentsLoading ? (
        <div
          role="status"
          aria-label="Loading documents"
          className="animate-pulse space-y-2"
        >
          <SkeletonBlock className="h-12 rounded-xl" />
          <SkeletonBlock className="h-12 rounded-xl" />
        </div>
      ) : failed ? (
        <div role="alert" className="text-sm">
          Couldn’t load documents.{" "}
          <button
            type="button"
            className={button}
            onClick={() => setRetry((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      ) : documents.length === 0 ? (
        <p className="text-sm text-zinc-400">
          No documents yet. Upload a file to keep it with this item.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-800">
          {documents.map((document) => {
            const {
              filename,
              content_type,
              size,
              kind: docKind,
            } = document.payload;
            const previewable = canPreviewWarrantyDocument(content_type);
            return (
              <li
                key={document._id}
                className="flex min-w-0 flex-wrap items-center gap-1 py-1"
              >
                {editingDocumentId === document._id ? (
                  <>
                    <div className="flex w-full min-w-0 items-center gap-1">
                      <input
                        autoFocus
                        aria-label={`File name for ${document.payload.filename}`}
                        value={draftDocumentName}
                        onChange={(event) =>
                          setDraftDocumentName(event.target.value)
                        }
                        disabled={renaming}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent"
                      />
                      <span className="text-sm text-zinc-500">
                        {
                          splitDocumentFilename(document.payload.filename)
                            .extension
                        }
                      </span>
                      <button
                        type="button"
                        disabled={renaming}
                        onClick={() =>
                          void saveRenameDocument(selected, document)
                        }
                        aria-label={`Save file name for ${document.payload.filename}`}
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-success hover:bg-success-muted/20 disabled:opacity-50"
                      >
                        <Check aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={renaming}
                        onClick={cancelRenameDocument}
                        aria-label="Discard file name"
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-danger hover:bg-danger-muted/20 disabled:opacity-50"
                      >
                        <X aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                    {renameError && (
                      <p role="alert" className="mt-1 text-xs text-danger">
                        {renameError}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        className="block min-h-7 max-w-full truncate text-left text-sm font-semibold enabled:hover:underline"
                        title={filename}
                        disabled={!previewable}
                        aria-label={"View " + filename}
                        onClick={() => previewDocument(selected, document)}
                      >
                        {filename}
                      </button>
                      <div className="text-xs text-zinc-400">
                        {kinds[docKind as keyof typeof kinds] ?? docKind} ·{" "}
                        {Math.ceil(size / 1024)} KB
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={"Rename " + filename}
                      onClick={() => beginRenameDocument(document)}
                      className={button}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <a
                      href={path + "/" + document._id}
                      download={filename}
                      aria-label={"Download " + filename}
                      className={button}
                    >
                      <Download className="size-4" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      aria-label={"Delete " + filename}
                      onClick={() => remove(document)}
                      className={cn(button, "hover:text-danger")}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!documentsLoading && !failed && (
        <DocumentUpload
          variant="compact"
          inputLabel="Upload warranty document"
          helpText="Up to 5 MB per file"
          validateFile={(file) =>
            file.size === 0 ? "Empty files cannot be uploaded" : null
          }
          onUpload={async (file) => {
            const response = await fetch(path, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ ...file, kind }),
            });
            const body = await response.json();
            if (!response.ok) throw new Error(body.error || "Upload failed");
            setDocuments((current) => [body.data, ...current]);
          }}
        />
      )}
      {preview && (
        <DocPreview
          src={preview.src}
          contentType={preview.document.payload.content_type}
          filename={preview.document.payload.filename}
          size={preview.document.payload.size}
          loading={preview.loading}
          error={preview.error}
          onRetry={() =>
            selected && void previewDocument(selected, preview.document)
          }
          onClose={closePreview}
        />
      )}
    </section>
  );
}
