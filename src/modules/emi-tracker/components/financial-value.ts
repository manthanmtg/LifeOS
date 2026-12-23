import { cn } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function loanDate(iso: string) {
  return dateFormat.format(new Date(iso));
}

export function financialValueClass(
  value: string,
  scale: "hero" | "major" = "major",
) {
  return cn(
    "font-bold tabular-nums leading-tight tracking-tight text-zinc-50 whitespace-nowrap",
    scale === "hero"
      ? value.length > 12
        ? "text-base @[26rem]:text-2xl"
        : "text-[clamp(1.25rem,7.5cqw,3rem)]"
      : value.length > 11
        ? "text-base @[25rem]:text-lg"
        : "text-xl @[25rem]:text-2xl",
  );
}
