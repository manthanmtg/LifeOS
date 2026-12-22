"use client";

import { useState } from "react";
import { ChevronDown, Folders, Inbox, ReceiptText } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BillFolder } from "../types";
import FolderCard from "./FolderCard";
import NewFolderInlineCard from "./NewFolderInlineCard";

interface Props {
  current: string | null;
  folders: BillFolder[];
  counts: Map<string | null, number>;
  open: boolean;
  setOpen: (open: boolean) => void;
  adding: boolean;
  creating: boolean;
  cancel: () => void;
  create: (name: string) => void;
  navigate: (id: string | null) => void;
  rename: (id: string, name: string) => void;
  move: (folder: BillFolder) => void;
  remove: (folder: BillFolder) => void;
  dropBill: (id: string, target: string) => void;
}
export default function FolderNav({
  current,
  folders,
  counts,
  open,
  setOpen,
  adding,
  creating,
  cancel,
  create,
  navigate,
  rename,
  move,
  remove,
  dropBill,
}: Props) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const selected = folders.find((f) => f._id === current);
  const children = new Map<string | undefined, BillFolder[]>();
  for (const folder of folders) {
    const parent = folder.payload.parent_id ?? undefined;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(folder);
  }
  const renderFolders = (parent?: string, depth = 0): React.ReactNode =>
    children.get(parent)?.map((folder) => {
      const id = folder._id;
      const hidden = collapsed.includes(id);
      return (
        <div key={id}>
          <FolderCard
            folder={folder}
            active={current === id}
            billCount={counts.get(id) ?? 0}
            subfolderCount={children.get(id)?.length ?? 0}
            collapsed={hidden}
            onToggle={() =>
              setCollapsed(
                hidden ? collapsed.filter((x) => x !== id) : [...collapsed, id],
              )
            }
            onClick={() => navigate(id)}
            onRename={(name) => rename(id, name)}
            onMove={() => move(folder)}
            onDelete={() => remove(folder)}
            isDragOver={dragOver === id}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(id);
            }}
            onDragLeave={() => setDragOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(null);
              dropBill(e.dataTransfer.getData("billId"), id);
            }}
          />
          {!hidden && children.has(id) && (
            <div
              className={cn(
                "border-zinc-800",
                depth < 3 && "ml-3 border-l pl-1",
              )}
            >
              {renderFolders(id, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  return (
    <nav
      aria-label="Bill folders"
      className="min-w-0 border-b border-zinc-800 @4xl:border-b-0 @4xl:border-r bg-zinc-950/50 rounded-t-2xl @4xl:rounded-l-2xl @4xl:rounded-tr-none"
    >
      <button
        className="w-full flex @4xl:hidden items-center gap-2 px-4 py-3 text-sm font-semibold"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Folders size={17} className="text-accent" />
        <span className="truncate">
          {selected?.payload.name ??
            (current === "unfiled" ? "Unfiled" : "All Bills")}
        </span>
        <ChevronDown
          size={16}
          className={cn("ml-auto", open && "rotate-180")}
        />
      </button>
      <div className={cn("px-3 pb-4 @4xl:pt-4 @4xl:block", !open && "hidden")}>
        {[
          { id: null, label: "All Bills", Icon: ReceiptText },
          { id: "unfiled", label: "Unfiled", Icon: Inbox },
        ].map(({ id, label, Icon }) => (
          <button
            key={label}
            aria-current={current === id ? "page" : undefined}
            onClick={() => navigate(id)}
            className={cn(
              "flex w-full items-center gap-2.5 py-3 px-3 rounded-lg text-sm font-medium text-zinc-300 hover:bg-zinc-800/60",
              current === id &&
                "bg-accent/10 font-semibold text-accent hover:bg-accent/15",
            )}
          >
            <Icon size={17} />
            {label}
            <span className="ml-auto text-xs tabular-nums">
              {counts.get(id) ?? 0}
            </span>
          </button>
        ))}
        <h2 className="mt-4 mb-2 border-t border-zinc-800 pt-5 px-3 text-xs font-semibold text-zinc-400 tracking-wider uppercase">
          Folders
        </h2>
        {adding && (
          <NewFolderInlineCard
            parent={selected?.payload.name}
            creating={creating}
            onCancel={cancel}
            onSubmit={(name) => {
              if (current) setCollapsed(collapsed.filter((x) => x !== current));
              create(name);
            }}
          />
        )}
        {renderFolders()}
        {!folders.length && !adding && (
          <p className="px-3 py-1 text-sm text-zinc-400">No folders yet</p>
        )}
      </div>
    </nav>
  );
}
