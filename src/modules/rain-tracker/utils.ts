import { Cloud, CloudDrizzle, CloudLightning, CloudRain } from "lucide-react";
import type {
  RainAnalytics,
  RainArea,
  RainAreaPortfolioSummary,
  RainAreaListItem,
  RainEntry,
  RainEntryListItem,
  RainFilters,
  RainFilterPreset,
  RainDisplayUnit,
  RainSettings,
  RainSource,
  RainUnit,
} from "./types";

export const DEFAULT_RAIN_SETTINGS: RainSettings = {
  defaultUnit: "mm",
  chartType: "bar",
};

export const ENTRY_UNIT_OPTIONS: RainUnit[] = ["mm", "cm", "in"];
export const UNIT_OPTIONS: RainDisplayUnit[] = [
  "mm",
  "cm",
  "in",
  "in-cents",
  "cents",
];
export const UNIT_LABELS: Record<RainDisplayUnit, string> = {
  mm: "Millimeters",
  cm: "Centimeters",
  in: "Inches (decimal)",
  "in-cents": "Inches + cents",
  cents: "Cents (0.01 in)",
};
export const DISPLAY_UNIT_LABELS: Record<RainDisplayUnit, string> = {
  mm: "mm",
  cm: "cm",
  in: "in",
  "in-cents": "in + cents",
  cents: "cents",
};
export function getEntryUnitForDisplay(unit: RainDisplayUnit): RainUnit {
  return unit === "in-cents" || unit === "cents" ? "in" : unit;
}
export const CHART_OPTIONS: RainSettings["chartType"][] = ["bar", "area"];
export const QUICK_FILTER_PRESETS: Array<{
  id: RainFilterPreset;
  label: string;
}> = [
  { id: "all", label: "All readings" },
  { id: "last7", label: "Last 7 days" },
  { id: "last30", label: "Last 30 days" },
  { id: "heavy", label: "Heavy rain" },
  { id: "sensor", label: "Sensor readings" },
];
const RAIN_SOURCE_OPTIONS: RainSource[] = ["manual", "sensor", "imported"];

export const CONVERSION_TO_MM: Record<RainUnit, number> = {
  mm: 1,
  cm: 10,
  in: 25.4,
};

export const CONVERSION_FROM_MM: Record<RainDisplayUnit, number> = {
  mm: 1,
  cm: 0.1,
  in: 0.0393701,
  "in-cents": 100 / 25.4,
  cents: 100 / 25.4,
};

export function getDefaultEntryDateTime(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

export function parseDateInputToISO(dateOnly: string, timeOnly = "00:00") {
  return new Date(`${dateOnly}T${timeOnly}`).toISOString();
}

export function coerceRainSource(value: unknown): RainSource {
  return RAIN_SOURCE_OPTIONS.includes(value as RainSource)
    ? (value as RainSource)
    : "manual";
}

function formatRainSourceLabel(value: unknown) {
  const source = coerceRainSource(value);
  return source.charAt(0).toUpperCase() + source.slice(1);
}

export function formatRainValue(
  mmValue: number,
  unit: RainDisplayUnit,
  digits = 2,
) {
  const precision = unit === "in-cents" || unit === "cents" ? 0 : digits;
  return Number((mmValue * CONVERSION_FROM_MM[unit]).toFixed(precision));
}

export function rainAmountParts(value: number, unit: RainDisplayUnit) {
  if (unit === "in-cents" || unit === "cents") {
    const total = Math.max(0, Math.round(value));
    const inches = unit === "in-cents" ? Math.floor(total / 100) : 0;
    const cents = total - inches * 100;
    const parts = [];
    if (inches) parts.push({ value: inches.toLocaleString(), unit: "in" });
    if (cents || !inches) {
      parts.push({
        value: cents.toLocaleString(),
        unit: cents === 1 ? "cent" : "cents",
      });
    }
    return parts;
  }
  return [
    {
      value: value.toLocaleString(undefined, { maximumFractionDigits: 2 }),
      unit,
    },
  ];
}

export function formatRainDisplay(value: number, unit: RainDisplayUnit) {
  return rainAmountParts(value, unit)
    .map((part) => `${part.value} ${part.unit}`)
    .join(" ");
}

function formatRainAmount(mmValue: number, unit: RainDisplayUnit) {
  return formatRainDisplay(formatRainValue(mmValue, unit), unit);
}

// The CLI analytics response uses the original compact unit notation.
function formatCliAmount(mmValue: number, unit: RainDisplayUnit) {
  const cents = Math.max(0, formatRainValue(mmValue, unit));
  if (unit === "in-cents") {
    return `${Math.floor(cents / 100)}'in ${String(cents % 100).padStart(2, "0")}'ce`;
  }
  if (unit === "cents") return `${cents}'ce`;
  return formatRainAmount(mmValue, unit);
}

export function getRainIntensity(mmAmount: number) {
  if (mmAmount === 0) {
    return {
      label: "No rain",
      color: "text-zinc-400",
      bgColor: "bg-zinc-900 border-zinc-800",
      icon: Cloud,
    };
  }

  if (mmAmount <= 2.5) {
    return {
      label: "Light",
      color: "text-accent",
      bgColor: "bg-accent/10 border-accent/20",
      icon: CloudDrizzle,
    };
  }

  if (mmAmount <= 7.5) {
    return {
      label: "Moderate",
      color: "text-warning",
      bgColor: "bg-warning/10 border-warning/20",
      icon: Cloud,
    };
  }

  if (mmAmount <= 35) {
    return {
      label: "Heavy",
      color: "text-accent",
      bgColor: "bg-accent/10 border-accent/20",
      icon: CloudRain,
    };
  }

  return {
    label: "Very Heavy",
    color: "text-danger",
    bgColor: "bg-danger/10 border-danger/20",
    icon: CloudLightning,
  };
}

export function matchesRainFilters(
  entry: RainEntry,
  filters: RainFilters,
  displayUnit: RainDisplayUnit,
  now = new Date(),
) {
  let match = true;
  const entryValue =
    entry.payload.rainfall_amount * CONVERSION_FROM_MM[displayUnit];
  const entryDate = new Date(entry.payload.date);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  if (filters.preset === "last7" && entryDate < sevenDaysAgo) {
    match = false;
  }

  if (filters.preset === "last30" && entryDate < thirtyDaysAgo) {
    match = false;
  }

  if (filters.preset === "heavy" && entry.payload.rainfall_amount <= 7.5) {
    match = false;
  }

  if (filters.preset === "sensor" && entry.payload.source !== "sensor") {
    match = false;
  }

  if (filters.amountMin) {
    const minimum = Number.parseFloat(filters.amountMin);
    if (!Number.isNaN(minimum) && entryValue < minimum) {
      match = false;
    }
  }

  if (filters.amountMax) {
    const maximum = Number.parseFloat(filters.amountMax);
    if (!Number.isNaN(maximum) && entryValue > maximum) {
      match = false;
    }
  }

  if (filters.notes) {
    const notes = entry.payload.notes?.toLowerCase() ?? "";
    if (!notes.includes(filters.notes.toLowerCase())) {
      match = false;
    }
  }

  return match;
}

export function getAreaListItems(areas: RainArea[], entries: RainEntry[]) {
  const counts: Record<string, number> = {};
  const latestDates: Record<string, string> = {};

  for (const entry of entries) {
    const areaId = entry.payload.area_id;
    counts[areaId] = (counts[areaId] ?? 0) + 1;

    if (
      !latestDates[areaId] ||
      new Date(entry.payload.date).getTime() >
        new Date(latestDates[areaId]).getTime()
    ) {
      latestDates[areaId] = entry.payload.date;
    }
  }

  return areas.map<RainAreaListItem>((area) => ({
    area,
    entryCount: counts[area._id] ?? 0,
    lastRainLabel: latestDates[area._id]
      ? new Date(latestDates[area._id]).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })
      : undefined,
  }));
}

export function getVisibleRainEntries(
  entries: RainEntry[],
  selectedAreaId: string | null,
  filters: RainFilters,
  displayUnit: RainDisplayUnit,
  searchQuery: string,
  now = new Date(),
) {
  const query = searchQuery.trim().toLowerCase();

  return entries
    .filter((entry) => entry.payload.area_id === selectedAreaId)
    .filter((entry) => matchesRainFilters(entry, filters, displayUnit, now))
    .filter((entry) => {
      if (!query) {
        return true;
      }

      const searchText = [
        entry.payload.notes,
        entry.payload.source,
        new Date(entry.payload.date).toLocaleDateString(),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchText.includes(query);
    })
    .sort(
      (left, right) =>
        new Date(right.payload.date).getTime() -
        new Date(left.payload.date).getTime(),
    )
    .map<RainEntryListItem>((entry) => {
      const entryDate = new Date(entry.payload.date);
      return {
        entry,
        displayAmount: formatRainAmount(
          entry.payload.rainfall_amount,
          displayUnit,
        ),
        sourceLabel: formatRainSourceLabel(entry.payload.source),
        monthLabel: entryDate.toLocaleDateString(undefined, { month: "short" }),
        dayLabel: String(entryDate.getDate()),
        dateLabel: entryDate.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
        timeLabel: entryDate.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
    });
}

export function buildRainAreaPortfolioSummary(
  areas: RainArea[],
  entries: RainEntry[],
  displayUnit: RainDisplayUnit,
  now = new Date(),
): RainAreaPortfolioSummary {
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const areaTotals = new Map<string, number>();
  const latestDates = new Map<string, string>();
  let last7TotalMm = 0;

  for (const entry of entries) {
    const areaId = entry.payload.area_id;
    const entryDate = new Date(entry.payload.date);
    const nextTotal =
      (areaTotals.get(areaId) ?? 0) + entry.payload.rainfall_amount;
    areaTotals.set(areaId, nextTotal);

    const latestDate = latestDates.get(areaId);
    if (!latestDate || entryDate.getTime() > new Date(latestDate).getTime()) {
      latestDates.set(areaId, entry.payload.date);
    }

    if (entryDate >= sevenDaysAgo) {
      last7TotalMm += entry.payload.rainfall_amount;
    }
  }

  const wettestAreaEntry = areas
    .map((area) => ({
      area,
      totalMm: areaTotals.get(area._id) ?? 0,
    }))
    .sort((left, right) => right.totalMm - left.totalMm)[0];

  const staleAreaCount = areas.filter((area) => {
    const latestDate = latestDates.get(area._id);
    if (!latestDate) {
      return true;
    }

    return new Date(latestDate) < sevenDaysAgo;
  }).length;

  return {
    totalAreas: areas.length,
    activeAreas: areas.filter((area) => area.payload.is_active).length,
    last7Total: formatRainValue(last7TotalMm, displayUnit),
    wettestArea:
      wettestAreaEntry && wettestAreaEntry.totalMm > 0
        ? {
            label: "Wettest area",
            value: wettestAreaEntry.area.payload.name,
            sublabel: `${formatRainAmount(wettestAreaEntry.totalMm, displayUnit)} total`,
          }
        : undefined,
    staleAreaCount,
  };
}

export function buildRainAnalytics(
  entries: RainEntry[],
  selectedAreaId: string | null,
  displayUnit: RainDisplayUnit,
  now = new Date(),
): RainAnalytics {
  return buildRainOverview(
    entries,
    selectedAreaId,
    displayUnit,
    now,
    formatCliAmount,
  ).analytics;
}

export function buildRainOverview(
  entries: RainEntry[],
  selectedAreaId: string | null,
  displayUnit: RainDisplayUnit,
  now = new Date(),
  formatAmount = formatRainAmount,
): {
  analytics: RainAnalytics;
  monthlyAggregate: Record<string, number>;
  latestAmount?: number;
} {
  const areaEntries = entries
    .filter((entry) => entry.payload.area_id === selectedAreaId)
    .sort(
      (left, right) =>
        new Date(left.payload.date).getTime() -
        new Date(right.payload.date).getTime(),
    );

  if (areaEntries.length === 0) {
    return {
      monthlyAggregate: {},
      analytics: {
        total: 0,
        last7: 0,
        last30: 0,
        prevLast30: 0,
        avgPerEntry: 0,
        maxSingle: 0,
        rainyDays: 0,
        chartData: [],
        dailyData: [],
      },
    };
  }

  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  let totalMm = 0;
  let last7Mm = 0;
  let last30Mm = 0;
  let prevLast30Mm = 0;
  let maxSingleMm = 0;

  const monthlyAggregate: Record<string, number> = {};
  const dailyAggregate: Record<string, number> = {};
  const rainyDays = new Set<string>();

  for (const entry of areaEntries) {
    const entryDate = new Date(entry.payload.date);
    const amountMm = entry.payload.rainfall_amount;

    totalMm += amountMm;
    maxSingleMm = Math.max(maxSingleMm, amountMm);

    if (entryDate >= sevenDaysAgo) {
      last7Mm += amountMm;
    }

    if (entryDate >= thirtyDaysAgo) {
      last30Mm += amountMm;
    }

    if (entryDate >= sixtyDaysAgo && entryDate < thirtyDaysAgo) {
      prevLast30Mm += amountMm;
    }

    const monthKey = `${entryDate.getFullYear()}-${String(entryDate.getMonth() + 1).padStart(2, "0")}`;
    monthlyAggregate[monthKey] = (monthlyAggregate[monthKey] ?? 0) + amountMm;

    const dayKey = entryDate.toISOString().slice(0, 10);
    dailyAggregate[dayKey] = (dailyAggregate[dayKey] ?? 0) + amountMm;
    rainyDays.add(dayKey);
  }

  const latestEntry = areaEntries[areaEntries.length - 1];
  const wettestMonthEntry = Object.entries(monthlyAggregate).sort(
    (left, right) => right[1] - left[1],
  )[0];
  const wettestDayEntry = Object.entries(dailyAggregate).sort(
    (left, right) => right[1] - left[1],
  )[0];
  const latestEntryDate = latestEntry
    ? new Date(latestEntry.payload.date)
    : null;
  const daysSinceLastEntry = latestEntryDate
    ? Math.max(
        0,
        Math.floor(
          (now.getTime() - latestEntryDate.getTime()) / (24 * 60 * 60 * 1000),
        ),
      )
    : 0;

  const analytics: RainAnalytics = {
    total: formatRainValue(totalMm, displayUnit),
    last7: formatRainValue(last7Mm, displayUnit),
    last30: formatRainValue(last30Mm, displayUnit),
    prevLast30: formatRainValue(prevLast30Mm, displayUnit),
    avgPerEntry: formatRainValue(totalMm / areaEntries.length, displayUnit),
    maxSingle: formatRainValue(maxSingleMm, displayUnit),
    rainyDays: rainyDays.size,
    chartData: Object.entries(monthlyAggregate)
      .sort(([left], [right]) => left.localeCompare(right))
      .slice(-12)
      .map(([month, amountMm]) => {
        const [year, monthNumber] = month.split("-");
        const labelDate = new Date(Number(year), Number(monthNumber) - 1);
        return {
          name: labelDate.toLocaleDateString(undefined, {
            month: "short",
            year: "2-digit",
          }),
          displayAmount: formatRainValue(amountMm, displayUnit),
        };
      }),
    dailyData: Array.from({ length: 30 }, (_, index) => {
      const date = new Date(now.getTime() - (29 - index) * 24 * 60 * 60 * 1000);
      const key = date.toISOString().slice(0, 10);
      return {
        day: date.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
        amount: formatRainValue(dailyAggregate[key] ?? 0, displayUnit),
      };
    }),
    latestEntry: latestEntry
      ? {
          label: "Latest reading",
          value: formatAmount(latestEntry.payload.rainfall_amount, displayUnit),
          sublabel: new Date(latestEntry.payload.date).toLocaleDateString(
            undefined,
            {
              month: "short",
              day: "numeric",
              year: "numeric",
            },
          ),
        }
      : undefined,
    wettestDay: wettestDayEntry
      ? {
          label: "Wettest day",
          value: formatAmount(wettestDayEntry[1], displayUnit),
          sublabel: new Date(
            `${wettestDayEntry[0]}T00:00:00`,
          ).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          }),
        }
      : undefined,
    averageRainyDay:
      rainyDays.size > 0
        ? {
            label: "Average rainy day",
            value: formatAmount(totalMm / rainyDays.size, displayUnit),
            sublabel: `${rainyDays.size} ${rainyDays.size === 1 ? "day" : "days"} with rain`,
          }
        : undefined,
    drySpell: latestEntryDate
      ? {
          label: daysSinceLastEntry === 0 ? "Updated today" : "Dry spell",
          value:
            daysSinceLastEntry === 0
              ? "Fresh reading"
              : `${daysSinceLastEntry} ${daysSinceLastEntry === 1 ? "day" : "days"}`,
          sublabel: `Last reading ${latestEntryDate.toLocaleDateString(
            undefined,
            {
              month: "short",
              day: "numeric",
              year: "numeric",
            },
          )}`,
        }
      : undefined,
    wettestMonth: wettestMonthEntry
      ? {
          label: "Wettest month",
          value: formatAmount(wettestMonthEntry[1], displayUnit),
          sublabel: new Date(
            `${wettestMonthEntry[0]}-01T00:00:00`,
          ).toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          }),
        }
      : undefined,
  };
  return {
    analytics,
    monthlyAggregate,
    latestAmount: formatRainValue(
      latestEntry.payload.rainfall_amount,
      displayUnit,
    ),
  };
}

export function getLast30Trend(last30: number, prevLast30: number) {
  if (prevLast30 === 0) {
    return undefined;
  }

  return {
    value: ((last30 - prevLast30) / prevLast30) * 100,
    label: "vs prev 30d",
  };
}
