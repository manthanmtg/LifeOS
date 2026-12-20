"use client";
import {
  RefObject,
  useCallback,
  useRef,
  useDeferredValue,
  useMemo,
  useState,
  useSyncExternalStore,
  memo,
} from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import {
  Bold,
  ArrowLeft,
  SlidersHorizontal,
  Check,
  Columns2,
  Eye,
  PenLine,
} from "lucide-react";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import type { EditorDraft, PostStatus, ViewMode } from "../types";
import { wordCount } from "../utils";
import PostSettings from "./PostSettings";
import StoryCover from "./StoryCover";

const MarkdownPreview = memo(
  dynamic<{ content: string }>(() => import("../MarkdownPreview"), {
    loading: () => (
      <div className="animate-pulse space-y-4">
        <SkeletonBlock className="h-7 w-2/3" />
        <SkeletonBlock className="h-24 w-full" />
      </div>
    ),
  }),
);

interface ToolbarItem {
  label: string;
  icon: typeof Bold;
  action: () => void;
}

interface BlogEditorProps {
  autoSaveMessage: string;
  autoSaveTone: "muted" | "success" | "danger";
  draft: EditorDraft;
  editingId: string | null;
  savedStatus: PostStatus;
  conflict: boolean;
  onCopyLocal: () => void;
  onReloadLatest: () => void;
  formError: string;
  lastSavedAt: string | null;
  manualSaving: boolean;
  isPrivate: boolean;
  slugConflict: boolean;
  slugManual: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  toolbarItems: ToolbarItem[];
  viewMode: ViewMode;
  onClose: () => void;
  onSave: () => void;
  onSetDraft: (
    updater: EditorDraft | ((previous: EditorDraft) => EditorDraft),
  ) => void;
  onSetSlugManual: (value: boolean) => void;
  onSetViewMode: (value: ViewMode) => void;
}

const settingsMediaQuery = "(min-width: 1280px)";

function subscribeToSettingsViewport(callback: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(settingsMediaQuery);
  if (!media) return () => {};
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getSettingsViewport() {
  return (
    typeof window.matchMedia !== "function" ||
    (window.matchMedia(settingsMediaQuery)?.matches ?? true)
  );
}

export default function BlogEditor({
  autoSaveMessage,
  autoSaveTone,
  draft,
  editingId,
  savedStatus,
  conflict,
  onCopyLocal,
  onReloadLatest,
  formError,
  lastSavedAt,
  manualSaving,
  isPrivate,
  slugConflict,
  slugManual,
  textareaRef,
  toolbarItems,
  viewMode,
  onClose,
  onSave,
  onSetDraft,
  onSetSlugManual,
  onSetViewMode,
}: BlogEditorProps) {
  const desktopSettings = useSyncExternalStore(
    subscribeToSettingsViewport,
    getSettingsViewport,
    () => false,
  );
  const [details, setDetails] = useState<boolean>();
  const settingsOpen = details ?? desktopSettings;
  const mobileDetails = settingsOpen && !desktopSettings;
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const dialog = useDialogAccessibility({
    isOpen: true,
    onClose: () => (mobileDetails ? setDetails(false) : onClose()),
    initialFocusRef: titleRef,
  });
  const mode = !desktopSettings && viewMode === "split" ? "write" : viewMode;
  const words = useMemo(() => wordCount(draft.content), [draft.content]);
  const preview = useDeferredValue(draft);
  const change = useCallback(
    (updates: Partial<EditorDraft>) => {
      onSetDraft((previous) => ({ ...previous, ...updates }));
    },
    [onSetDraft],
  );
  const closeDetails = useCallback(() => setDetails(false), []);
  const saveLabel =
    draft.status !== savedStatus
      ? draft.status === "published"
        ? "Publish"
        : draft.status === "archived"
          ? "Archive"
          : "Restore draft"
      : draft.status === "draft"
        ? "Save draft"
        : "Save changes";
  const statusMessage =
    autoSaveMessage === "Idle"
      ? savedStatus === "draft" && draft.status === "draft"
        ? "Drafts autosave"
        : "Save to apply changes"
      : autoSaveMessage;
  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label="Post editor"
      className="fixed inset-0 z-[100] flex h-dvh flex-col bg-[var(--surface)] text-zinc-100"
    >
      <header className="flex shrink-0 items-center gap-1 border-b border-zinc-800 px-2 py-2 sm:gap-3 sm:px-5 sm:py-3">
        <button
          aria-label="Close editor"
          onClick={onClose}
          className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-zinc-900"
        >
          <ArrowLeft size={19} />
          <span className="hidden sm:inline">Posts</span>
        </button>
        <span className="mr-auto hidden border-l border-zinc-700 pl-4 text-sm text-zinc-400 md:block">
          {editingId ? "Edit post" : "New post"}
        </span>
        <button
          onClick={() => setDetails(!settingsOpen)}
          aria-pressed={settingsOpen}
          aria-label="Post details"
          className={cn(
            "ml-auto flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-zinc-800",
            settingsOpen && "bg-zinc-900 text-accent",
          )}
        >
          <SlidersHorizontal size={17} />
          <span className="hidden sm:inline">Details</span>
        </button>
        <select
          aria-label="Status"
          value={draft.status}
          className="min-h-11 min-w-0 rounded-lg border border-zinc-700 bg-[var(--surface)] px-1 text-sm sm:px-3"
          onChange={(e) => change({ status: e.target.value as PostStatus })}
        >
          {savedStatus !== "published" && <option value="draft">Draft</option>}
          {savedStatus !== "archived" && (
            <option value="published">Published</option>
          )}
          {savedStatus !== "draft" && (
            <option value="archived">Archived</option>
          )}
        </select>
        <button
          onClick={onSave}
          disabled={manualSaving || conflict}
          title="Save (⌘/Ctrl + S)"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-zinc-50 px-3 text-sm font-semibold text-zinc-950 hover:opacity-85 disabled:opacity-50 sm:px-5"
        >
          <Check size={16} className="hidden sm:block" />
          {manualSaving ? "Saving…" : saveLabel}
        </button>
      </header>
      {isPrivate && draft.status === "published" && (
        <p className="bg-warning-muted/20 p-2 text-center text-sm">
          This post stays private until you choose Make public in Posts.
        </p>
      )}
      {conflict && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-center gap-3 bg-warning-muted/20 p-3 text-sm"
        >
          <span>Copy your local Markdown before reloading.</span>
          <button onClick={onCopyLocal} className="underline">
            Copy local Markdown
          </button>
          <button onClick={onReloadLatest} className="underline">
            Reload latest
          </button>
        </div>
      )}
      {formError && (
        <p
          role="alert"
          className="bg-danger/10 p-2 text-center text-sm text-danger"
        >
          {formError}
        </p>
      )}
      <div className="flex min-h-0 flex-1">
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col",
            mobileDetails && "hidden",
          )}
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-zinc-800 px-3 py-2 sm:px-6">
            <div className="flex rounded-lg bg-zinc-900 p-1">
              {(
                [
                  ["write", "Write", PenLine],
                  ["split", "Split", Columns2],
                  ["preview", "Preview", Eye],
                ] as const
              ).map(([key, name, Icon]) =>
                key === "split" && !desktopSettings ? null : (
                  <button
                    key={key}
                    aria-pressed={mode === key}
                    onClick={() => onSetViewMode(key)}
                    className={cn(
                      "flex min-h-9 items-center gap-2 rounded-md px-3 text-sm font-medium",
                      mode === key
                        ? "bg-[var(--surface)] text-zinc-100 shadow-sm"
                        : "text-zinc-400 hover:text-zinc-100",
                    )}
                  >
                    <Icon size={15} />
                    {name}
                  </button>
                ),
              )}
            </div>
            {mode !== "preview" && (
              <div
                role="group"
                aria-label="Markdown formatting"
                className="flex max-w-full overflow-x-auto"
              >
                {toolbarItems.map(({ label, icon: Icon, action }) => (
                  <button
                    key={label}
                    title={label}
                    aria-label={label}
                    onClick={action}
                    className="grid size-10 shrink-0 place-items-center rounded-lg text-zinc-300 hover:bg-zinc-900 hover:text-accent"
                  >
                    <Icon size={17} />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex min-h-0 flex-1">
            <div
              className={cn(
                "min-w-0 flex-1 overflow-auto px-5 sm:px-9",
                mode === "preview" && "hidden",
              )}
            >
              <div className="mx-auto flex h-full max-w-3xl flex-col gap-6 py-8 sm:py-12">
                <textarea
                  ref={titleRef}
                  rows={1}
                  aria-label="Title"
                  placeholder="A clear, specific title..."
                  maxLength={200}
                  value={draft.title}
                  onChange={(e) =>
                    change({ title: e.target.value.replace(/[\r\n]+/g, " ") })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      textareaRef.current?.focus();
                    }
                  }}
                  className="max-h-48 w-full shrink-0 resize-none bg-transparent font-serif text-4xl leading-tight tracking-tight text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent/40 [field-sizing:content] sm:text-5xl"
                />
                <textarea
                  aria-label="Post content"
                  ref={textareaRef}
                  placeholder="Write your post in Markdown..."
                  value={draft.content}
                  onChange={(e) => change({ content: e.target.value })}
                  className="min-h-48 w-full flex-1 resize-none bg-transparent font-mono text-[15px] leading-7 text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent/40"
                />
              </div>
            </div>
            {mode !== "write" && (
              <div
                aria-label="Post preview"
                role="region"
                className={cn(
                  "min-w-0 flex-1 overflow-y-auto px-5 py-10 [overflow-wrap:anywhere] sm:px-9",
                  mode === "split" && "border-l border-zinc-800",
                )}
              >
                <div className="mx-auto max-w-[40rem]">
                  <h1 className="mb-5 text-center font-serif text-4xl tracking-tight sm:text-5xl">
                    {preview.title || "Untitled"}
                  </h1>
                  {(preview.excerpt || preview.seoDesc) && (
                    <p className="mb-7 text-center text-lg text-zinc-300">
                      {preview.excerpt || preview.seoDesc}
                    </p>
                  )}
                  {/^https?:\/\//i.test(preview.coverImageUrl) && (
                    <StoryCover
                      post={{
                        slug: preview.slug,
                        cover_image_url: preview.coverImageUrl,
                        cover_image_alt: preview.coverImageAlt,
                      }}
                      className="mb-8 aspect-[2/1] rounded-lg"
                    />
                  )}
                  <MarkdownPreview content={preview.content} />
                </div>
              </div>
            )}
          </div>
        </div>
        {settingsOpen && (
          <PostSettings
            slug={draft.slug}
            tagsInput={draft.tagsInput}
            excerpt={draft.excerpt}
            coverImageUrl={draft.coverImageUrl}
            coverImageAlt={draft.coverImageAlt}
            seoDesc={draft.seoDesc}
            change={change}
            slugConflict={slugConflict}
            slugManual={slugManual}
            setManual={onSetSlugManual}
            editing={!!editingId}
            onClose={closeDetails}
          />
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 px-4 py-3 text-xs text-zinc-400 sm:px-7">
        <span>
          {words} {words === 1 ? "word" : "words"} ·{" "}
          {Math.max(1, Math.ceil(words / 200))} min read
        </span>
        <span
          role="status"
          className={cn(autoSaveTone === "danger" && "text-danger")}
        >
          {statusMessage}
          {autoSaveTone === "success" && lastSavedAt
            ? " · " +
              new Date(lastSavedAt).toLocaleTimeString(undefined, {
                hour: "2-digit",
                minute: "2-digit",
              })
            : ""}
        </span>
      </footer>
    </div>,
    document.body,
  );
}
