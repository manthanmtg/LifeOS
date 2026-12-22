"use client";

import { useState } from "react";
import {
  Check,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderInput,
  Edit3,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ContextMenu from "./ContextMenu";
import type { BillFolder } from "../types";

interface FolderCardProps {
  folder: BillFolder;
  billCount: number;
  subfolderCount: number;
  active?: boolean;
  collapsed?: boolean;
  onToggle?: () => void;
  onClick: () => void;
  onRename: (name: string) => void;
  onMove: () => void;
  onDelete: () => void;
  isDragOver: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

export default function FolderCard({
  folder,
  billCount,
  subfolderCount,
  active,
  collapsed,
  onToggle,
  onClick,
  onRename,
  onMove,
  onDelete,
  isDragOver,
  onDragOver,
  onDragLeave,
  onDrop,
}: FolderCardProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(folder.payload.name);
  const Icon = active ? FolderOpen : Folder;
  if (editing)
    return (
      <form
        className="flex items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          if (name.trim() !== folder.payload.name) onRename(name.trim());
          setEditing(false);
        }}
      >
        <input
          autoFocus
          aria-label="Folder name"
          maxLength={100}
          className="min-w-0 flex-1 rounded-md border border-zinc-700 p-2 text-sm"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
        />
        <button aria-label="Confirm rename" className="p-2 text-accent">
          <Check size={16} />
        </button>
        <button
          type="button"
          aria-label="Cancel rename"
          onClick={() => setEditing(false)}
          className="p-2"
        >
          <X size={16} />
        </button>
      </form>
    );
  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "flex items-center rounded-lg text-zinc-300 hover:bg-zinc-800/60",
        active && "bg-accent/10 text-accent hover:bg-accent/15",
        isDragOver && "ring-2 ring-accent",
      )}
    >
      {subfolderCount > 0 ? (
        <button
          className="grid h-11 w-6 shrink-0 place-items-center rounded hover:bg-zinc-800"
          aria-label={`${collapsed ? "Expand" : "Collapse"} ${folder.payload.name}`}
          aria-expanded={!collapsed}
          onClick={onToggle}
        >
          <ChevronRight
            size={15}
            className={cn("transition-transform", !collapsed && "rotate-90")}
          />
        </button>
      ) : (
        <span className="w-6 shrink-0" />
      )}
      <button
        type="button"
        onClick={onClick}
        aria-label={`Open folder ${folder.payload.name}`}
        aria-current={active ? "page" : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 text-sm py-2.5 text-left font-medium"
      >
        <Icon size={17} className="text-accent fill-accent/15 shrink-0" />
        <span className="flex-1 wrap-anywhere">{folder.payload.name}</span>
        <span className="text-xs tabular-nums text-zinc-400">{billCount}</span>
      </button>
      <ContextMenu
        name={folder.payload.name}
        items={[
          {
            label: "Rename",
            icon: <Edit3 size={15} />,
            onClick: () => {
              setName(folder.payload.name);
              setEditing(true);
            },
          },
          {
            label: "Move to…",
            icon: <FolderInput size={15} />,
            onClick: onMove,
          },
          {
            label: "Delete",
            icon: <Trash2 size={15} />,
            onClick: onDelete,
            danger: true,
          },
        ]}
      />
    </div>
  );
}
