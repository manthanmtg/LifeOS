"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Scan,
  Save,
  Lock,
  Globe,
  Pencil,
  X,
  CloudCheck,
  CloudAlert,
} from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import { type Board, type Scene } from "./library";
import type { ContentDoc } from "./utils";
import type { ExcalidrawApi } from "./types";
import { type Actions, Favorite } from "./WhiteboardCard";
import { button, primary } from "./ui";
import { capture, sceneWriter, type SaveStatus } from "./scene";
import { fetchBoard, patchBoard } from "./api";

function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading whiteboard"
      className="flex h-full w-full animate-pulse flex-col gap-6 p-5"
    >
      <SkeletonBlock className="mx-auto h-12 w-2/3 rounded-xl" />
      <SkeletonBlock className="flex-1 rounded-2xl" />
    </div>
  );
}
const Canvas = dynamic(() => import("./Canvas"), {
  ssr: false,
  loading: () => <Loading />,
});
type Props = {
  board: Board;
  initial?: ContentDoc;
  close: () => void;
  actions?: Actions;
  onSaved?: (scene: Scene) => void;
};
const messages = {
  saved: "Saved",
  dirty: "Unsaved changes",
  saving: "Saving…",
  failed: "Save failed · Retry",
};
export default function Workspace({
  board,
  initial,
  close,
  actions,
  onSaved,
}: Props) {
  const [scene, load] = useState<Scene | undefined>(initial?.payload);
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [leaving, leave] = useState(false);
  const [ready, enable] = useState(false);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [writer] = useState(() => {
    let api: ExcalidrawApi | null = null;
    const queue = sceneWriter(async () => {
      if (!api) throw new Error("Editor unavailable");
      const next = capture(api);
      await patchBoard(board._id, { payload: next });
      onSaved?.(next);
    }, setStatus);
    return {
      ...queue,
      register(instance: ExcalidrawApi) {
        api = instance;
        enable(true);
      },
      fit() {
        api?.scrollToContent(undefined, {
          fitToViewport: true,
          viewportZoomFactor: 0.82,
        });
      },
    };
  });
  const readOnly = !actions;
  useEffect(() => {
    if (initial) return;
    const ac = new AbortController();
    // Start downloading the editor while the board data is in flight.
    Promise.all([fetchBoard(board._id, ac.signal), import("./Canvas")])
      .then(([doc]) => {
        if (readOnly && !doc.is_public) throw new Error();
        if (!ac.signal.aborted) load(doc.payload);
      })
      .catch(() => {
        if (!ac.signal.aborted) fail(true);
      });
    return () => ac.abort();
  }, [initial, attempt, board._id, readOnly]);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function warn(event: BeforeUnloadEvent) {
      if (writer.pending()) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    function saveWhenHidden() {
      if (document.hidden && writer.pending()) void writer.flush();
    }
    function keys(e: KeyboardEvent) {
      if (readOnly && e.key === "Escape") close();
      if (
        !readOnly &&
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "s" &&
        ready
      ) {
        e.preventDefault();
        e.stopPropagation();
        void writer.flush(true);
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", saveWhenHidden);
    window.addEventListener("keydown", keys, true);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", saveWhenHidden);
      window.removeEventListener("keydown", keys, true);
    };
  }, [writer, readOnly, close, ready]);
  useEffect(
    () => () => {
      if (writer.pending()) void writer.flush();
    },
    [writer],
  );
  async function back() {
    leave(true);
    if (await writer.flush()) close();
    else leave(false);
  }
  const Visibility = board.is_public ? Globe : Lock;
  return createPortal(
    <section
      role="dialog"
      aria-modal="true"
      aria-label={board.payload.name}
      className="fixed inset-0 z-[85] flex h-dvh flex-col bg-(--surface) text-zinc-50"
    >
      <header className="flex shrink-0 items-center gap-1 border-b border-zinc-800 px-1 py-2 sm:gap-3 sm:px-4">
        <button
          autoFocus
          disabled={leaving || actions?.busy}
          className={button}
          aria-label={readOnly ? "Close whiteboard viewer" : "Back to boards"}
          onClick={() => void back()}
        >
          {readOnly ? (
            <X className="size-5" />
          ) : (
            <ArrowLeft className="size-5" />
          )}
        </button>
        <div className="mr-auto min-w-0">
          {actions ? (
            <button
              disabled={actions.busy}
              aria-label="Edit board details"
              onClick={() => actions.edit(board)}
              className="flex min-h-11 max-w-full flex-col justify-center text-left"
            >
              <span className="flex max-w-full items-center gap-1.5 font-semibold">
                <span className="truncate">{board.payload.name}</span>
                <Pencil className="size-3 shrink-0 text-zinc-400" />
              </span>
              <span
                role="status"
                className={cn(
                  "flex items-center gap-1 text-xs text-zinc-400",
                  status === "failed" && "text-danger",
                )}
              >
                {status === "saved" && ready && (
                  <CloudCheck className="size-3" />
                )}
                {error ? "Unavailable" : ready ? messages[status] : "Loading…"}
              </span>
            </button>
          ) : (
            <h2 className="truncate font-semibold">{board.payload.name}</h2>
          )}
        </div>
        <button
          className={cn(button, "px-2")}
          disabled={!ready}
          title="Fit drawing"
          aria-label="Fit drawing"
          onClick={() => writer.fit()}
        >
          <Scan className="size-4" />
        </button>
        {actions && (
          <>
            <button
              disabled={actions.busy}
              className={cn(button, "px-2")}
              onClick={() => actions.visibility(board)}
              aria-label={board.is_public ? "Make private" : "Make public"}
            >
              <Visibility className="size-4" />
              <span className="hidden sm:inline">
                {board.is_public ? "Public" : "Private"}
              </span>
            </button>
            <Favorite
              board={board}
              disabled={actions.busy}
              toggle={() => actions.favorite(board)}
            />
            <button
              disabled={leaving || !ready || status === "saving"}
              className={cn(primary, "px-2 sm:px-4")}
              onClick={() => void writer.flush(true)}
              aria-label={status === "failed" ? "Retry save" : "Save board"}
            >
              {status === "failed" ? (
                <CloudAlert className="size-4" />
              ) : (
                <Save className="size-4" />
              )}
              <span className="hidden sm:inline">
                {status === "failed" ? "Retry" : "Save"}
              </span>
            </button>
          </>
        )}
      </header>
      <div className="min-h-0 flex-1" inert={leaving}>
        {error ? (
          <div role="alert" className="space-y-4 p-10 text-center">
            <p>Couldn’t open this whiteboard.</p>
            <button
              className={primary}
              onClick={() => {
                fail(false);
                retry((n) => n + 1);
              }}
            >
              Retry
            </button>
          </div>
        ) : scene ? (
          <Canvas
            scene={scene}
            readOnly={readOnly}
            register={writer.register}
            changed={writer.changed}
          />
        ) : (
          <Loading />
        )}
      </div>
    </section>,
    document.body,
  );
}
