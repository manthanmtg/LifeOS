"use client";

import { Pencil, Plus, Sprout } from "lucide-react";
import type { CropConfig } from "../AdminView";
import { cn } from "@/lib/utils";
import styles from "./CropArtwork.module.css";

export const cropNames = [
  "Coffee",
  "Areca",
  "Pepper",
  "Coconut",
  "Cardamom",
] as const;
export function cropArt(name: string) {
  const key = name.toLowerCase().trim().replace(/[-_]+/g, " ");
  if (/\b(coffee|arabica|robusta)\b/.test(key)) return "coffee";
  if (/\b(areca|arecanut|betel nut|supari|adike)\b/.test(key)) return "areca";
  if (/^(black |white |green )?pepper(corns?)?$|^piper nigrum$/.test(key))
    return "pepper";
  if (/\bcoconuts?\b/.test(key)) return "coconut";
  if (/\b(cardamom|elaichi)\b/.test(key)) return "cardamom";
  return "generic";
}

export function CropIcon({ name }: { name: string }) {
  const art = cropArt(name);
  return art === "generic" ? (
    <Sprout aria-hidden="true" className="size-6 text-success" />
  ) : (
    <span aria-hidden="true" className={cn(styles.icon, styles[art])} />
  );
}
export function CropCover({ name }: { name: string }) {
  const art = cropArt(name);
  return (
    <div aria-hidden="true" className={styles.cover}>
      <div className={art === "coffee" ? styles.farm : styles.hills} />
      {art !== "coffee" && art !== "generic" && (
        <div className={cn(styles.branch, styles[art])} />
      )}
    </div>
  );
}
export function CropPicker({
  crops,
  crop,
  onSelect,
  onConfigure,
}: {
  crops: CropConfig[];
  crop: CropConfig;
  onSelect: (id: string) => void;
  onConfigure?: (mode: "add" | "edit") => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1">
      <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-1">
        {crops.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={crop.id === c.id}
            onClick={() => onSelect(c.id)}
            className="inline-flex min-h-11 min-w-0 items-center gap-1 rounded-xl px-1.5 text-[13px] sm:gap-2 sm:text-sm font-semibold text-zinc-300 transition-colors hover:bg-zinc-800 aria-pressed:bg-success/15 aria-pressed:text-zinc-50 sm:px-4"
          >
            <CropIcon name={c.name} />
            <span className="[overflow-wrap:anywhere]">{c.name}</span>
          </button>
        ))}
        {onConfigure && (
          <button
            type="button"
            onClick={() => onConfigure("add")}
            aria-label="Add crop"
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">Add crop</span>
          </button>
        )}
      </div>
      {onConfigure && (
        <button
          type="button"
          onClick={() => onConfigure("edit")}
          aria-label="Edit fields"
          title="Edit fields"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 sm:text-sm"
        >
          <Pencil className="size-4" />
          <span className="hidden sm:inline">Edit fields</span>
        </button>
      )}
    </div>
  );
}
