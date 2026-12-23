"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { FolderPlus, Plus, RefreshCw, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDashboardItem } from "@/hooks/useDashboardItem";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import {
  getArchive,
  getBreadcrumbPath,
  getAllDescendantFolderIds,
  filterBills,
  type BillSort,
} from "./helpers";
import BillsHeader from "./components/BillsHeader";
import FolderNav from "./components/FolderNav";
import BillResults from "./components/BillResults";
import BillDetail from "./components/BillDetail";
import BillModal from "./components/BillModal";
import MoveFolderModal from "./components/MoveFolderModal";
import type { Bill, BillFolder } from "./types";

type Item = Bill | BillFolder;
type Editor =
  | { mode: "detail"; bill: Bill }
  | { mode: "edit"; bill: Bill | null }
  | { mode: "move"; item: Item };

export default function BillsAdminView() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [folders, setFolders] = useState<BillFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState("");
  const [sort, setSort] = useState<BillSort>("recent");
  const [grid, setGrid] = useState(false);
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [toast, setToast] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const notify = useCallback(
    (message: string, error = false) => setToast({ message, error }),
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const responses = await Promise.all([
        fetch("/api/bills?compact=true"),
        fetch("/api/bills/folders"),
      ]);
      if (responses.some((r) => !r.ok)) throw new Error();
      const [records, dirs] = await Promise.all(responses.map((r) => r.json()));
      setBills(records.data ?? []);
      setFolders(dirs.data ?? []);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const showEditor = useCallback((next: Editor | null) => {
    request.current?.abort();
    request.current = null;
    setOpening(null);
    setEditor(next);
  }, []);
  const openBill = useCallback(
    async (bill: Bill, mode: "detail" | "edit" = "detail") => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setOpening(bill._id);
      try {
        const res = await fetch(`/api/bills/${bill._id}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const { data } = await res.json();
        if (!data) throw new Error();
        if (!controller.signal.aborted) showEditor({ mode, bill: data });
      } catch {
        if (!controller.signal.aborted) {
          setOpening(null);
          notify("Couldn’t open this bill. Try again.", true);
        }
      }
    },
    [notify, showEditor],
  );
  useDashboardItem(bills, openBill);

  const { byId, counts, scoped, months } = useMemo(() => {
    return getArchive(bills, folders, current);
  }, [bills, folders, current]);
  const selected = byId.get(current ?? "");
  const visible = useMemo(
    () => filterBills(scoped, query, month, sort),
    [scoped, query, month, sort],
  );
  const reset = () => {
    setQuery("");
    setMonth("");
  };
  function navigate(id: string | null) {
    if (opening) showEditor(null);
    setCurrent(id);
    setNavOpen(false);
    setAdding(false);
    reset();
  }

  async function create(name: string) {
    setCreating(true);
    try {
      const res = await fetch("/api/bills/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: { name, parent_id: selected?._id } }),
      });
      if (!res.ok) throw new Error();
      const { data } = await res.json();
      setFolders((prev) => [...prev, data]);
      setAdding(false);
      notify("Folder created");
    } catch {
      notify("Couldn’t create the folder", true);
    } finally {
      setCreating(false);
    }
  }
  async function rename(id: string, name: string) {
    try {
      const payload = { ...byId.get(id)?.payload, name };
      const res = await fetch(`/api/bills/folders/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      if (!res.ok) throw new Error();
      setFolders((prev) =>
        prev.map((f) => (f._id === id ? { ...f, payload } : f)),
      );
      notify("Folder renamed");
    } catch {
      notify("Couldn’t rename the folder", true);
    }
  }
  async function remove(folder: BillFolder) {
    const ids = new Set([
      folder._id,
      ...getAllDescendantFolderIds(folders, folder._id),
    ]);
    if (
      !confirm(
        `Delete “${folder.payload.name}”${ids.size > 1 ? " and its subfolders" : ""}? All bills inside will be kept in Unfiled.`,
      )
    )
      return;
    try {
      const res = await fetch(`/api/bills/folders/${folder._id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      setFolders((prev) => prev.filter((f) => !ids.has(f._id)));
      setBills((prev) =>
        prev.map((b) =>
          ids.has(b.payload.folder_id ?? "")
            ? { ...b, payload: { ...b.payload, folder_id: undefined } }
            : b,
        ),
      );
      if (current && ids.has(current)) navigate(null);
      notify("Folder deleted");
    } catch {
      notify("Couldn’t delete the folder", true);
    }
  }
  async function move(item: Item, target: string | null) {
    const isBill = item.module_type === "bill";
    try {
      const res = await fetch(
        `/api/bills/${isBill ? "" : "folders/"}${item._id}/move`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isBill ? { folder_id: target } : { parent_id: target },
          ),
        },
      );
      if (!res.ok) throw new Error();
      if (isBill)
        setBills((prev) =>
          prev.map((b) =>
            b._id === item._id
              ? {
                  ...b,
                  payload: { ...b.payload, folder_id: target ?? undefined },
                }
              : b,
          ),
        );
      else
        setFolders((prev) =>
          prev.map((f) =>
            f._id === item._id
              ? {
                  ...f,
                  payload: { ...f.payload, parent_id: target ?? undefined },
                }
              : f,
          ),
        );
      setEditor((prev) =>
        prev?.mode === "move" && prev.item === item ? null : prev,
      );
      notify(
        `Moved to ${byId.get(target ?? "")?.payload.name ?? (isBill ? "Unfiled" : "top level")}`,
      );
    } catch {
      notify("Couldn’t move this item. Try again.", true);
    }
  }
  function storeBill(saved: Bill) {
    const compact = {
      ...saved,
      payload: {
        ...saved.payload,
        attachments: saved.payload.attachments.map(
          ({ id, filename, content_type, size, uploaded_at }) => ({
            id,
            filename,
            content_type,
            size,
            uploaded_at,
          }),
        ),
      },
    };
    setBills((prev) =>
      prev.some((b) => b._id === saved._id)
        ? prev.map((b) => (b._id === saved._id ? compact : b))
        : [compact, ...prev],
    );
  }

  if (loading) return <AdminModuleSkeleton />;
  const moving = editor?.mode === "move" ? editor.item : null;
  const detail = editor?.mode === "detail" ? editor.bill : null;
  const showMove = (item: Item) => showEditor({ mode: "move", item });
  const close = () => showEditor(null);
  return (
    <div className="@container mx-auto max-w-7xl pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl @xl:text-3xl font-semibold text-zinc-50">
          Bills
        </h1>
        <div className="flex gap-2 text-sm font-semibold">
          <button
            onClick={() => {
              setAdding(true);
              setNavOpen(true);
            }}
            className="flex gap-2 h-11 items-center px-3 @xl:px-4 bg-(--surface) rounded-xl border border-zinc-800 hover:border-zinc-600 text-zinc-200"
          >
            <FolderPlus size={17} />
            New folder
          </button>
          <button
            onClick={() => showEditor({ mode: "edit", bill: null })}
            className="flex gap-2 h-11 items-center px-3 @xl:px-4 rounded-xl bg-accent hover:bg-accent-hover text-zinc-950"
          >
            <Plus size={18} />
            Add bill
          </button>
        </div>
      </header>
      <div className="surface grid @4xl:grid-cols-[minmax(16.25rem,23%)_minmax(0,1fr)]">
        <FolderNav
          current={current}
          folders={folders}
          counts={counts}
          open={navOpen}
          setOpen={setNavOpen}
          adding={adding}
          creating={creating}
          cancel={() => setAdding(false)}
          create={create}
          navigate={navigate}
          rename={rename}
          move={showMove}
          remove={remove}
          dropBill={(id, target) => {
            const bill = bills.find((b) => b._id === id);
            if (bill && bill.payload.folder_id !== target)
              void move(bill, target);
          }}
        />
        <section className="@container min-w-0" aria-label="Bill archive">
          {failed ? (
            <div
              role="alert"
              aria-labelledby="bills-load-error-message"
              className="m-5 flex items-center gap-4 flex-wrap text-sm"
            >
              <span id="bills-load-error-message">
                Couldn&apos;t load your bills. Please try again.
              </span>
              <button
                onClick={load}
                aria-label="Retry loading bills"
                className="flex items-center gap-2 p-3 rounded-lg border border-zinc-700"
              >
                <RefreshCw size={15} />
                Retry
              </button>
            </div>
          ) : (
            <>
              {current && (
                <nav
                  aria-label="Bill location"
                  className="hidden @xl:flex items-center flex-wrap gap-2 px-4 pt-4 text-sm text-zinc-400"
                >
                  {(selected
                    ? getBreadcrumbPath(folders, current)
                    : [
                        { name: "All Bills", id: null },
                        { name: "Unfiled", id: current },
                      ]
                  ).map(({ id, name }) =>
                    id === current ? (
                      <span
                        key={name}
                        className="font-semibold text-zinc-100 wrap-anywhere"
                      >
                        {name}
                      </span>
                    ) : (
                      <span key={id} className="flex items-center gap-2">
                        <button
                          className="hover:text-accent wrap-anywhere"
                          onClick={() => navigate(id)}
                        >
                          {name}
                        </button>
                        <ChevronRight size={14} />
                      </span>
                    ),
                  )}
                </nav>
              )}
              <BillsHeader
                query={query}
                onSearch={setQuery}
                month={month}
                months={
                  month && !months.includes(month) ? [month, ...months] : months
                }
                setMonth={setMonth}
                sort={sort}
                setSort={setSort}
                grid={grid}
                setGrid={setGrid}
              />
              <BillResults
                bills={visible}
                folders={byId}
                current={current}
                filtered={!!(query.trim() || month)}
                grid={grid}
                opening={opening}
                reset={reset}
                open={openBill}
                edit={(bill) => openBill(bill, "edit")}
                move={showMove}
              />
            </>
          )}
        </section>
      </div>
      {editor?.mode === "edit" && (
        <BillModal
          folders={folders}
          bill={editor.bill}
          defaultFolderId={selected?._id}
          onClose={close}
          onSaved={(bill) => {
            storeBill(bill);
            close();
            notify(editor.bill ? "Bill updated" : "Bill created");
            if (!editor.bill) navigate(bill.payload.folder_id ?? null);
          }}
        />
      )}
      {detail && (
        <BillDetail
          bill={detail}
          folder={byId.get(detail.payload.folder_id ?? "")}
          onClose={close}
          onEdit={(bill) => showEditor({ mode: "edit", bill })}
          onDelete={() => {
            setBills((prev) => prev.filter((b) => b._id !== detail._id));
            close();
            notify("Bill deleted");
          }}
          onBillUpdated={(bill) => {
            storeBill(bill);
            setEditor((prev) =>
              prev?.mode === "detail" && prev.bill._id === bill._id
                ? { mode: "detail", bill }
                : prev,
            );
          }}
          getReturnFocusTarget={() =>
            document.querySelector<HTMLElement>(
              `[data-bill-trigger-id="${detail._id}"]`,
            )
          }
        />
      )}
      {moving && (
        <MoveFolderModal
          folders={folders}
          title={`Move “${moving.payload.name}”`}
          currentFolderId={
            moving.module_type === "bill"
              ? moving.payload.folder_id
              : moving.payload.parent_id
          }
          excludeFolderIds={
            moving.module_type === "bill"
              ? []
              : [moving._id, ...getAllDescendantFolderIds(folders, moving._id)]
          }
          onClose={close}
          onMove={(target) => move(moving, target)}
        />
      )}
      {toast && (
        <div
          role={toast.error ? "alert" : "status"}
          className={cn(
            "fixed bottom-6 inset-x-4 mx-auto w-fit max-w-[90vw] wrap-anywhere z-[100] rounded-xl border bg-(--surface) px-5 py-3 text-sm font-medium shadow-lg",
            toast.error
              ? "text-danger border-danger/30"
              : "text-zinc-100 border-zinc-700",
          )}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
