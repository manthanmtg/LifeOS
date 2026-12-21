"use client";
import { useMemo, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, StickyNote } from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import type { MarpDeck } from "./marp-render";
import { marpDocument, slideSize } from "./marp-document";
import { markdownName, readMarkdown } from "./marp-source";
import { useMarp } from "./useMarp";
import type { DeckItem } from "./types";

const control =
  "inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 rounded-lg hover:bg-(--ink-text)/10 disabled:opacity-35";

function downloadHtml(deck: MarpDeck, title: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([marpDocument(deck)], { type: "text/html" }),
  );
  link.download = markdownName(title).replace(/\.md$/, ".html");
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

// Size the isolated document at Marp's native dimensions. Scale only the frame,
// keeping the complete slide visible on high-DPI displays and in fullscreen.
function SlideFrame({
  deck,
  page,
  title,
}: {
  deck: MarpDeck;
  page: number;
  title: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { width, height } = slideSize(deck.html[page]);
  useLayoutEffect(() => {
    const element = frame.current;
    const parent = element?.parentElement;
    if (!element || !parent || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const scale = Math.min(
        parent.clientWidth / width,
        parent.clientHeight / height,
      );
      element.style.transform = `translate(-50%, -50%) scale(${scale})`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [width, height]);
  return (
    <iframe
      ref={frame}
      title={title || "Marp preview"}
      sandbox=""
      tabIndex={-1}
      className="pointer-events-none absolute top-1/2 left-1/2 max-w-none border-0"
      style={{ width, height }}
      srcDoc={marpDocument(deck, page)}
    />
  );
}

export function MarpStage({
  deck,
  error,
  title,
  presenting = false,
  source,
  notes = false,
  follow,
  pending,
}: {
  deck?: MarpDeck;
  error?: string;
  title: string;
  presenting?: boolean;
  source?: DeckItem["payload"];
  notes?: boolean;
  pending?: boolean;
  follow?: { index: number; go: (index: number) => void };
}) {
  const [localPage, setPage] = useState(0);
  const { index, go } = follow ?? { index: localPage, go: setPage };
  const [showNotes, toggleNotes] = useState(false);
  const touch = useRef(0);
  const count = deck?.html.length ?? 0;
  const page = Math.max(0, Math.min(index, count - 1));
  useLayoutEffect(() => {
    if (!presenting || !count) return;
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (
        ["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) ||
        (e.key === " " && !(e.target as HTMLElement)?.closest?.("button,a"))
      )
        go(Math.min(page + 1, count - 1));
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key))
        go(Math.max(page - 1, 0));
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(count - 1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [presenting, page, count, go]);
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col bg-(--ink-panel) text-(--ink-text)",
        presenting ? "h-full" : "rounded-xl overflow-hidden",
      )}
    >
      <div
        className={cn(
          "relative grid overflow-hidden place-items-center",
          presenting ? "min-h-0 flex-1" : "aspect-video",
        )}
        onTouchStart={(e) => {
          touch.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 48)
            go(Math.max(0, Math.min(count - 1, page + (dx < 0 ? 1 : -1))));
        }}
      >
        {deck ? (
          <SlideFrame deck={deck} page={page} title={title} />
        ) : error ? (
          <p className="p-5 text-center text-sm" role="status">
            {error}
          </p>
        ) : (
          <div
            className="w-full space-y-3 p-8"
            role="status"
            aria-label="Rendering Marp"
          >
            <SkeletonBlock className="h-6 w-1/2" />
            <SkeletonBlock className="h-3 w-3/4" />
            <SkeletonBlock className="h-3 w-2/3" />
          </div>
        )}
      </div>
      {showNotes && deck && (
        <div className="max-h-32 overflow-auto border-t border-current/15 px-4 py-3 text-sm whitespace-pre-wrap wrap-anywhere">
          {deck.comments[page]?.join("\n\n") || "No notes for this slide."}
        </div>
      )}
      <div className="h-0.5 bg-current/10">
        <div
          className={cn("h-full bg-(--ink-chart)", pending && "animate-pulse")}
          style={{ width: count ? ((page + 1) / count) * 100 + "%" : 0 }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-1 px-1 text-xs">
        <div className="flex items-center">
          <button
            type="button"
            aria-label="Previous slide"
            className={control}
            disabled={!page}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="tabular-nums whitespace-nowrap" aria-live="polite">
            {count ? `${page + 1} / ${count}` : "—"}
          </span>
          <button
            type="button"
            aria-label="Next slide"
            className={control}
            disabled={page + 1 >= count}
            onClick={() => go(page + 1)}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="flex items-center">
          {notes && deck?.comments.some((list) => list.length) && (
            <button
              type="button"
              className={cn(control, "px-2")}
              aria-pressed={showNotes}
              aria-label="Speaker notes"
              title="Speaker notes"
              onClick={() => toggleNotes(!showNotes)}
            >
              <StickyNote className="size-4" />
              <span className="hidden sm:inline">Notes</span>
            </button>
          )}
          {source?.deck_url && (
            <a
              className={cn(control, "px-2")}
              href={source.deck_url}
              download={source.file_name || markdownName(title)}
              aria-label="Download Markdown"
            >
              <Download className="size-4" />
              MD
            </a>
          )}
          <button
            type="button"
            className={cn(control, "px-2")}
            aria-label="Download HTML"
            disabled={!deck || pending}
            onClick={() => deck && downloadHtml(deck, title)}
          >
            <Download className="size-4" />
            HTML
          </button>
        </div>
      </div>
    </div>
  );
}

export function MarpPresentation({
  payload,
  publicOnly,
}: {
  payload: DeckItem["payload"];
  publicOnly: boolean;
}) {
  const markdown = useMemo(
    () => readMarkdown(payload.deck_url),
    [payload.deck_url],
  );
  const result = useMarp(markdown);
  return (
    <MarpStage
      {...result}
      presenting
      title={payload.title}
      notes={!publicOnly}
      source={markdown ? payload : undefined}
      error={
        markdown ? result.error : "This Markdown file is missing or invalid."
      }
    />
  );
}
