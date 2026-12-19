import { Priority } from "./types";
import { ArrowUpCircle, ArrowRightCircle, ArrowDownCircle } from "lucide-react";

export function parseIsoDate(iso: string): number | null {
  const timestamp = Date.parse(iso);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return "";
  }
}

export function formatDate(iso?: string) {
  if (!iso) return "";
  const parsed = parseIsoDate(iso);
  if (parsed === null) return "";
  return new Date(parsed).toLocaleDateString();
}

export const PRIORITY_STYLES: Record<Priority, string> = {
  high: "bg-danger/15 text-danger border-danger/25",
  medium: "bg-warning/15 text-warning border-warning/25",
  low: "bg-success/15 text-success border-success/25",
};

export const PRIORITY_ICONS: Record<
  Priority,
  React.ComponentType<{ className?: string }>
> = {
  high: ArrowUpCircle,
  medium: ArrowRightCircle,
  low: ArrowDownCircle,
};

export const PRIORITY_ORDER: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function webLink(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url;
  } catch {
    // Incomplete input while typing.
  }
}

export function suggestLink(value: string, types: string[], fallback: string) {
  const url = webLink(value);
  if (!url) return { title: "", type: fallback };
  const domain = extractDomain(value);
  const path = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
  let title = "";
  try {
    const slug = decodeURIComponent(path)
      .replace(/\.(html?|aspx?|pdf|md)$/i, "")
      .replace(/[-_]+/g, " ")
      .trim();
    if (
      slug &&
      !/^(?:index|watch|home|\d+|[a-f0-9]{16,})$/i.test(slug) &&
      !domain.endsWith("youtu.be")
    ) {
      title = slug.charAt(0).toUpperCase() + slug.slice(1);
    }
  } catch {
    // Keep the domain for malformed escape sequences.
  }
  const guess = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(domain)
    ? "video"
    : /\.pdf$/i.test(path) || domain === "arxiv.org"
      ? "paper"
      : domain === "podcasts.apple.com" || url.pathname.includes("/podcast/")
        ? "podcast"
        : /\/courses?\//.test(url.pathname)
          ? "course"
          : fallback;
  return {
    title: (title || domain).slice(0, 500),
    type: types.includes(guess) ? guess : fallback,
  };
}
