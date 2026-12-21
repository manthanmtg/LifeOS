"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Presentation,
  X,
} from "lucide-react";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import { MarpPresentation } from "./MarpStage";
import { getIframeSrc } from "./utils";
import { fetchDeck } from "./library";
import { FORMAT_LABELS, type DeckItem } from "./types";

interface Props {
  decks: DeckItem[];
  startIndex: number;
  onClose: () => void;
  publicOnly?: boolean;
}
const control =
  "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl hover:bg-(--ink-text)/10 focus-visible:outline-(--ink-chart) disabled:opacity-35";
function ViewerLoading() {
  return (
    <div
      role="status"
      aria-label="Loading presentation"
      className="absolute inset-0 space-y-5 bg-(--surface) p-6"
    >
      <SkeletonBlock className="h-7 w-2/5" />
      <SkeletonBlock className="h-[80%] w-full rounded-xl" />
    </div>
  );
}

function Content({
  item,
  publicOnly,
}: {
  item: DeckItem;
  publicOnly: boolean;
}) {
  const [deck, setDeck] = useState<DeckItem | null>(
    item.payload.deck_url ? item : null,
  );
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (item.payload.deck_url) return;
    const controller = new AbortController();
    fetchDeck(item._id, controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        if (publicOnly && !value.is_public) setFailed(true);
        else setDeck(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [item._id, item.payload.deck_url, publicOnly, attempt]);
  if (failed)
    return (
      <div
        className="grid h-full place-content-center gap-3 text-center"
        role="alert"
      >
        Deck unavailable.
        <button
          className={control}
          onClick={() => {
            setFailed(false);
            retry((n) => n + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  if (!deck) return <ViewerLoading />;
  if (deck.payload.format === "marp")
    return <MarpPresentation payload={deck.payload} publicOnly={publicOnly} />;
  return <PresentationFrame deck={deck} />;
}

function PresentationFrame({ deck }: { deck: DeckItem }) {
  const p = deck.payload;
  const src = useMemo(() => getIframeSrc(deck), [deck]);
  const [loaded, setLoaded] = useState(false);
  const file = p.deck_url?.startsWith("data:");
  const external = !!p.deck_url && /^https?:\/\//i.test(p.deck_url);
  const powerpoint = file && p.format === "pptx";
  const pdf =
    file &&
    p.format === "pdf" &&
    p.deck_url?.startsWith("data:application/pdf;");
  const canShow = src && (external || src.type === "srcDoc" || pdf);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden bg-zinc-950 text-zinc-50">
        {canShow ? (
          <>
            {!loaded && <ViewerLoading />}
            <iframe
              title={p.title}
              onLoad={() => setLoaded(true)}
              className="absolute inset-0 size-full border-none"
              src={src.type === "src" ? src.value : undefined}
              srcDoc={src.type === "srcDoc" ? src.value : undefined}
              allow="fullscreen; autoplay"
              sandbox={
                src.type === "srcDoc"
                  ? "allow-scripts"
                  : pdf
                    ? undefined
                    : "allow-scripts allow-same-origin allow-forms allow-popups"
              }
            />
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <Presentation className="size-12 text-accent" />
            <p className="font-semibold">
              {powerpoint ? "PowerPoint file" : "Preview unavailable"}
            </p>
            {file && (
              <p className="text-sm text-zinc-400">
                Download the file to view it in a compatible app.
              </p>
            )}
          </div>
        )}
      </div>
      {(file || external) && (
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 text-xs">
          <span className="truncate opacity-80">
            {p.file_name || p.author || FORMAT_LABELS[p.format]}
          </span>
          {file ? (
            <a
              href={p.deck_url}
              download={p.file_name || p.title + "." + p.format}
              className={cn(control, "gap-2 px-2")}
            >
              <Download className="size-4" />
              Download
            </a>
          ) : (
            <a
              href={p.deck_url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(control, "gap-2 px-2")}
            >
              Open original
              <ArrowUpRight className="size-4" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export function SlideViewer({
  decks,
  startIndex,
  onClose,
  publicOnly = false,
}: Props) {
  const [index, setIndex] = useState(
    Math.max(0, Math.min(startIndex, decks.length - 1)),
  );
  const [full, setFull] = useState(false);
  const [error, setError] = useState(false);
  const current = decks[index];
  const container = useDialogAccessibility({
    isOpen: true,
    onClose: () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else onClose();
    },
  });
  const fullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (container.current) await container.current.requestFullscreen();
    } catch {
      setError(true);
    }
  }, [container]);
  const move = useCallback(
    (delta: number) =>
      setIndex((i) => Math.max(0, Math.min(i + delta, decks.length - 1))),
    [decks.length],
  );
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (current?.payload.format === "marp" && e.key.toLowerCase() !== "f")
        return;
      if (
        e.key === "ArrowRight" ||
        e.key === "ArrowDown" ||
        (e.key === " " && !(e.target as HTMLElement)?.closest?.("button,a"))
      )
        move(1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") move(-1);
      else if (e.key.toLowerCase() === "f") void fullscreen();
      else return;
      e.preventDefault();
    }
    function changed() {
      setFull(!!document.fullscreenElement);
      setError(false);
    }
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", changed);
    };
  }, [move, fullscreen, current?.payload.format]);
  if (!current) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deck-heading"
      ref={container}
      className="fixed inset-0 z-[150] flex flex-col overflow-hidden bg-(--ink-panel) text-(--ink-text)"
    >
      <header
        className={cn(
          "flex shrink-0 items-center gap-1 px-2 py-1 sm:gap-2 sm:px-4",
          full &&
            "absolute top-0 right-0 z-10 rounded-bl-2xl bg-(--ink-panel)/90",
        )}
      >
        <h2
          id="deck-heading"
          className={cn(
            "min-w-0 flex-1 truncate px-2 text-sm font-semibold sm:text-base",
            full && "sr-only",
          )}
        >
          {current.payload.title}
        </h2>
        {decks.length > 1 && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Previous deck"
              disabled={!index}
              className={control}
              onClick={() => move(-1)}
            >
              <ChevronLeft className="size-5" />
            </button>
            <span
              className="whitespace-nowrap text-xs tabular-nums"
              aria-live="polite"
            >
              {index + 1} / {decks.length}
            </span>
            <button
              type="button"
              aria-label="Next deck"
              disabled={index === decks.length - 1}
              className={control}
              onClick={() => move(1)}
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        )}
        <button
          type="button"
          className={control}
          aria-label={full ? "Exit fullscreen" : "Enter fullscreen"}
          onClick={fullscreen}
        >
          {full ? (
            <Minimize2 className="size-5" />
          ) : (
            <Maximize2 className="size-5" />
          )}
        </button>
        <button
          type="button"
          className={control}
          aria-label="Close slide viewer"
          onClick={onClose}
        >
          <X className="size-5" />
        </button>
      </header>
      {error && (
        <p role="alert" className="px-4 pb-2 text-sm">
          Fullscreen is unavailable in this browser.
        </p>
      )}
      <div className="relative min-h-0 flex-1">
        <Content key={current._id} item={current} publicOnly={publicOnly} />
      </div>
    </div>,
    document.body,
  );
}
