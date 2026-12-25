import { Sun, CloudRain, CloudSun, Cloud, CloudLightning } from "lucide-react";

export const moodIcons = {
  Great: Sun,
  Good: CloudSun,
  Okay: Cloud,
  Low: CloudRain,
  Rough: CloudLightning,
};
export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent [html.light_&]:bg-[color-mix(in_srgb,var(--accent)_65%,var(--zinc-50))] [html.light_&]:hover:bg-zinc-200 px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-accent-hover disabled:opacity-50";
export const tool =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-50 disabled:opacity-50";
export const field =
  "h-11 min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100 sm:text-sm";
