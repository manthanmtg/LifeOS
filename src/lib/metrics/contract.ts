// Shared by the collector, dispatcher, browser and report. Missing source = legacy web event.
export const METRIC_VERSION = 1;
export type MetricSource = "browser" | "api" | "cli";
export const VISITS = ["session_start", "page_view"] as const;
export function isVisit(action: string) {
  return VISITS.some((name) => name === action);
}

export interface MetricEvent {
  _id: string;
  source?: MetricSource;
  schema_version?: number;
  path: string;
  module: string;
  action: string;
  label?: string | null;
  value?: number | null;
  metadata?: Record<string, unknown>;
  referrer?: string | null;
  device_type: string;
  session_id?: string;
  is_admin?: boolean;
  timestamp: string;
}

export interface BrowserEvent {
  action: string;
  module?: string;
  path?: string;
  label?: string | null;
}

export function interactionLabel(event: {
  action: string;
  module?: string;
  label?: string | null;
}) {
  return event.action === "click" &&
    event.module === "portfolio" &&
    event.label &&
    /^[a-z_-]{1,48}$/.test(event.label)
    ? event.label
    : null;
}

export function browserPath(raw: string) {
  try {
    const url = new URL(raw, "https://lifeos.invalid");
    if (url.origin !== "https://lifeos.invalid") return null;
    const path = url.pathname.replace(/\/{2,}/g, "/");
    if (
      /^\/(shared|portfolio-preview|admin\/cli)(\/|$)/i.test(
        decodeURIComponent(path),
      )
    )
      return null;
    // Keep blog post slugs, but never capture an admin record identifier.
    if (path.startsWith("/admin/"))
      return path.split("/").slice(0, 3).join("/");
    return path.slice(0, 400);
  } catch {
    return null;
  }
}

export function browserModule(path: string) {
  const [, first, second] = path.split("/");
  if (!first || first === "resume") return "portfolio";
  const slug = first === "admin" ? second : first;
  return !slug || slug === "login" || !/^[a-z0-9_-]{1,100}$/.test(slug)
    ? "core"
    : slug;
}

export function referrerOrigin(referrer?: string | null) {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    return ["https:", "http:"].includes(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
}

export function browserDevice(width: number) {
  return width < 768 ? "mobile" : width < 1024 ? "tablet" : "desktop";
}
