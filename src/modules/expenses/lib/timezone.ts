import type { ExpenseSettings } from "../components/types";

/**
 * Timezone helpers for the expenses module.
 *
 * Stored entry dates are always UTC ISO instants (`z.string().datetime()`).
 * These helpers let a configured timezone decide:
 * - how a wall-clock "date & time" entered in the form is interpreted when
 *   saving (`zonedTimeToUtc`), and
 * - how stored instants are bucketed into days/months for display and stats
 *   (`zonedParts` consumers, e.g. `stats.ts`).
 */

const FALLBACK_TIME_ZONE = "UTC";

let cachedSystemTimeZone: string | null = null;

/** The device's IANA timezone (best effort; "UTC" when unavailable). */
export function systemTimeZone(): string {
  if (cachedSystemTimeZone) return cachedSystemTimeZone;
  try {
    cachedSystemTimeZone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || FALLBACK_TIME_ZONE;
  } catch {
    cachedSystemTimeZone = FALLBACK_TIME_ZONE;
  }
  return cachedSystemTimeZone;
}

/** Whether `tz` is a timezone Intl can format in. */
export function isValidTimeZone(tz: string): boolean {
  if (!tz || typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * The effective timezone for expense entry times: an explicitly saved
 * setting when valid, otherwise the device timezone.
 */
export function resolveTimeZone(
  settings: Pick<ExpenseSettings, "timezone">,
): string {
  const raw = settings.timezone;
  return typeof raw === "string" && isValidTimeZone(raw)
    ? raw
    : systemTimeZone();
}

/** Small fallback list for engines without Intl.supportedValuesOf. */
const COMMON_TIME_ZONES = [
  "UTC",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Sao_Paulo",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Moscow",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Pacific/Auckland",
];

/** All IANA timezone names the runtime knows about, sorted. */
export function timeZoneOptions(): string[] {
  let list: string[];
  const supported = (
    Intl as unknown as {
      supportedValuesOf?: (key: string) => string[];
    }
  ).supportedValuesOf;
  try {
    const values = supported?.call(Intl, "timeZone");
    list =
      Array.isArray(values) && values.length > 0
        ? [...values]
        : [...COMMON_TIME_ZONES];
  } catch {
    list = [...COMMON_TIME_ZONES];
  }
  const system = systemTimeZone();
  if (!list.includes(system)) list.push(system);
  return list.sort();
}

/**
 * Offset (ms) that must be ADDED to a UTC instant to get wall-clock time
 * in `timeZone` (positive east of Greenwich).
 */
function timeZoneOffsetMs(instant: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const get = (type: string): number => {
    const part = dtf.formatToParts(instant).find((p) => p.type === type);
    return Number(part ? part.value : "0");
  };
  const wallAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return wallAsUtc - instant.getTime();
}

export interface ZonedParts {
  year: number;
  /** 0-11 */
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const INVALID_PARTS: ZonedParts = {
  year: 1970,
  month: 0,
  day: 1,
  hour: 0,
  minute: 0,
};

/**
 * Wall-clock calendar parts of a stored ISO instant in `timeZone`. Returns
 * a safe sentinel for unparseable input (same contract as stats.ts).
 */
export function zonedParts(dateISO: string, timeZone: string): ZonedParts {
  const d = new Date(dateISO);
  if (Number.isNaN(d.getTime())) return { ...INVALID_PARTS };
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const get = (type: string): number => {
    const part = dtf.formatToParts(d).find((p) => p.type === type);
    return Number(part ? part.value : "0");
  };
  const year = get("year");
  if (!Number.isFinite(year)) return { ...INVALID_PARTS };
  return {
    year,
    month: get("month") - 1,
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

/**
 * Convert a wall-clock datetime in `timeZone` — a `datetime-local` string
 * like "2026-06-01T09:30" — into the UTC ISO instant it represents.
 * Falls back to the runtime parser when the input or timezone is invalid.
 */
export function zonedTimeToUtc(
  datetimeLocal: string,
  timeZone: string,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(
    datetimeLocal.trim(),
  );
  if (match) {
    const [, y, mo, d, h, mi, s] = match;
    const wallAsUtc = Date.UTC(
      Number(y),
      Number(mo) - 1,
      Number(d),
      Number(h),
      Number(mi),
      Number(s ?? 0),
    );
    if (!isValidTimeZone(timeZone)) {
      // Invalid zone: interpret the wall clock as UTC so the result is
      // deterministic across machines.
      return new Date(wallAsUtc).toISOString();
    }
    // Solve instant = wallClock − offset(instant), refined once so instants
    // near a DST transition land on the intended wall clock.
    let offset = timeZoneOffsetMs(new Date(wallAsUtc), timeZone);
    let ts = wallAsUtc - offset;
    offset = timeZoneOffsetMs(new Date(ts), timeZone);
    ts = wallAsUtc - offset;
    return new Date(ts).toISOString();
  }
  const parsed = new Date(datetimeLocal);
  return Number.isNaN(parsed.getTime())
    ? new Date(0).toISOString()
    : parsed.toISOString();
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

/**
 * The `datetime-local` string ("YYYY-MM-DDTHH:mm") an instant reads as in
 * `timeZone` — used to hydrate the form from stored entries.
 */
export function utcToZonedInput(dateISO: string, timeZone: string): string {
  const p = zonedParts(dateISO, timeZone);
  return `${p.year}-${pad2(p.month + 1)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** Current wall-clock time in `timeZone`, as a `datetime-local` string. */
export function nowZonedInput(timeZone: string): string {
  return utcToZonedInput(new Date().toISOString(), timeZone);
}

/** Calendar-day key ("YYYY-MM-DD") of an instant in `timeZone`. */
export function zonedDateKey(dateISO: string, timeZone: string): string {
  const p = zonedParts(dateISO, timeZone);
  return `${p.year}-${pad2(p.month + 1)}-${pad2(p.day)}`;
}
