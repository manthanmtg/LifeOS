"use client";
import Image from "next/image";
import { useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { covers } from "./model";
import { coverImageUrl } from "./cover-image";

export function Action({
  className,
  secondary,
  ...props
}: ComponentProps<"button"> & { secondary?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-50",
        secondary
          ? "bg-zinc-900 border border-zinc-800 text-zinc-100 hover:bg-zinc-800"
          : "bg-zinc-50 text-zinc-950 hover:bg-zinc-200",
        className,
      )}
      {...props}
    />
  );
}
export function IconButton({
  label,
  className,
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        "inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50 disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
export const panel =
  "min-w-0 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40";
export const input =
  "block w-full min-w-0 min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-50 [color-scheme:dark] [.light_&]:[color-scheme:light] placeholder:text-zinc-400 sm:text-sm";
export function Cover({
  cover,
  small = false,
  priority = false,
}: {
  cover: string;
  small?: boolean;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  const remote = failed === cover ? null : coverImageUrl(cover);
  const preset = Object.hasOwn(covers, cover) ? cover : "alpine";
  return (
    <Image
      key={remote ?? preset}
      src={remote ?? `/trips/${preset}.webp`}
      unoptimized={!!remote}
      referrerPolicy="no-referrer"
      onError={remote ? () => setFailed(cover) : undefined}
      alt=""
      fill
      sizes={small ? "(max-width: 640px) 90vw, 32vw" : "100vw"}
      className="object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
      loading={priority ? "eager" : "lazy"}
    />
  );
}
export function Meter({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={Math.min(max, value)}
      aria-valuemax={max}
      className="h-1.5 overflow-hidden rounded-full bg-zinc-800"
    >
      <div
        className={cn(
          "h-full rounded-full",
          value > max
            ? "bg-danger"
            : value === max
              ? "bg-success"
              : "bg-accent",
        )}
        style={{ width: Math.min(100, (value / max) * 100) + "%" }}
      />
    </div>
  );
}
export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-700 p-6 text-center text-sm leading-relaxed text-zinc-300">
      {children}
    </div>
  );
}
