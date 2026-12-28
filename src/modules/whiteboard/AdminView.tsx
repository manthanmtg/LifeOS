"use client";
import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";
import { useDashboardItem } from "@/hooks/useDashboardItem";
import { cn } from "@/lib/utils";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import Toast from "@/components/ui/Toast";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { type Board, summary, type Changes, type Details } from "./library";
import { createBoard, fetchBoard, patchBoard } from "./api";
import type { ContentDoc } from "./utils";
import { panel, primary } from "./ui";
import type { Actions } from "./WhiteboardCard";
import Gallery from "./Gallery";
import BoardDialog from "./BoardDialog";
import Workspace from "./Workspace";
import Starters, { shapes, type Template } from "./Starters";

export default function WhiteboardAdminView() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [target, open] = useState<{ id: string; initial?: ContentDoc } | null>(
    null,
  );
  const [form, edit] = useState<{ source?: Board; starter?: Template } | null>(
    null,
  );
  const [confirm, ask] = useState<{
    board: Board;
    mode: "share" | "delete";
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, notify] = useState<{
    message: string;
    type: "error" | "success";
  } | null>(null);
  const dismiss = useCallback(() => notify(null), []);
  const close = useCallback(() => open(null), []);
  const openBoard = useCallback((b: Board) => open({ id: b._id }), []);
  useDashboardItem(boards, openBoard);
  useEffect(() => {
    const ac = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          "/api/content?module_type=whiteboard_note&view=library",
          { signal: ac.signal },
        );
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.data)) throw new Error();
        if (!ac.signal.aborted) setBoards(body.data);
      } catch {
        if (!ac.signal.aborted) fail(true);
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => ac.abort();
  }, [attempt]);
  function update(id: string, fn: (b: Board) => Board) {
    const time = new Date().toISOString();
    setBoards((rows) =>
      rows.map((b) => (b._id === id ? { ...fn(b), updated_at: time } : b)),
    );
  }
  async function patch(board: Board, changes: Changes) {
    await patchBoard(board._id, changes);
    update(board._id, (b) => ({
      ...b,
      is_public: changes.is_public ?? b.is_public,
      payload: { ...b.payload, ...changes.payload },
    }));
  }
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch {
      notify({
        message: "Couldn’t update the board. Please try again.",
        type: "error",
      });
    } finally {
      setBusy(false);
    }
  }
  function add(doc: ContentDoc) {
    setBoards((prev) => [summary(doc), ...prev]);
    open({ id: doc._id, initial: doc });
  }
  async function save(details: Details, template: Template) {
    if (form?.source) return patch(form.source, { payload: details });
    const elements =
      template === "blank"
        ? []
        : (await import("@excalidraw/excalidraw")).convertToExcalidrawElements(
            shapes[template],
          );
    add(
      await createBoard({
        ...details,
        is_favorite: false,
        elements: elements as unknown as ContentDoc["payload"]["elements"],
        files: {},
        app_state: {},
      }),
    );
  }
  const actions: Actions = {
    busy,
    favorite: (b) =>
      run(() => patch(b, { payload: { is_favorite: !b.payload.is_favorite } })),
    color: (b, color_label) =>
      run(() => patch(b, { payload: { color_label } })),
    edit: (source) => edit({ source }),
    duplicate: (b) =>
      run(async () => {
        const { payload } = await fetchBoard(b._id);
        add(
          await createBoard({
            ...payload,
            name: ("Copy of " + payload.name).slice(0, 100),
            is_favorite: false,
          }),
        );
      }),
    visibility: (b) =>
      b.is_public
        ? run(() => patch(b, { is_public: false }))
        : ask({ board: b, mode: "share" }),
    remove: (board) => ask({ board, mode: "delete" }),
  };
  if (loading) return <AdminModuleSkeleton />;
  if (error)
    return (
      <div className={cn(panel, "space-y-4 p-10 text-center")} role="alert">
        <p>Couldn’t load your whiteboards.</p>
        <button
          className={primary}
          onClick={() => {
            fail(false);
            setLoading(true);
            retry((n) => n + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  const active = boards.find((b) => b._id === target?.id);
  const deleting = confirm?.mode === "delete";
  return (
    <>
      <div
        inert={!!active}
        className="@container flex flex-col gap-5 text-zinc-50"
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Whiteboard
          </h1>
          <button
            disabled={busy}
            className={primary}
            onClick={() => edit({ starter: "blank" })}
          >
            <Plus className="size-4" />
            New board
          </button>
        </header>
        <div className={boards.length ? "order-last md:order-none" : undefined}>
          <Starters disabled={busy} start={(starter) => edit({ starter })} />
        </div>
        <div className="pt-2">
          <Gallery boards={boards} openBoard={openBoard} actions={actions} />
        </div>
      </div>
      {active && (
        <Workspace
          key={active._id}
          board={active}
          initial={target?.initial}
          close={close}
          actions={actions}
          onSaved={(scene) =>
            update(active._id, (b) =>
              summary({ ...b, payload: { ...b.payload, ...scene } }),
            )
          }
        />
      )}
      {form &&
        createPortal(
          <BoardDialog
            source={form.source?.payload}
            starter={form.starter}
            save={save}
            close={() => edit(null)}
          />,
          document.body,
        )}
      {confirm &&
        createPortal(
          <ConfirmDialog
            isOpen
            title={deleting ? "Delete whiteboard?" : "Make board public?"}
            description={
              deleting
                ? "This permanently deletes “" +
                  confirm.board.payload.name +
                  "” and its drawings."
                : "Anyone with access to the public link can view “" +
                  confirm.board.payload.name +
                  "”, its drawings and attached files."
            }
            confirmLabel={deleting ? "Delete" : "Make public"}
            variant={deleting ? "danger" : "warning"}
            onClose={() => ask(null)}
            onConfirm={() =>
              void run(async () => {
                if (!deleting) return patch(confirm.board, { is_public: true });
                const r = await fetch("/api/content/" + confirm.board._id, {
                  method: "DELETE",
                });
                if (!r.ok) throw new Error();
                setBoards((rows) =>
                  rows.filter((b) => b._id !== confirm.board._id),
                );
                notify({ message: "Whiteboard deleted", type: "success" });
              })
            }
          />,
          document.body,
        )}
      {toast &&
        createPortal(
          <Toast {...toast} isVisible onClose={dismiss} />,
          document.body,
        )}
    </>
  );
}
