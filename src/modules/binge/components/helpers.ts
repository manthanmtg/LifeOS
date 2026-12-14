import type { BingeItem, BingeSortField } from "../types";

export interface BingeStats {
  total: number;
  watching: number;
  completed: number;
  toWatch: number;
  dropped: number;
  avgRating: number;
  ratedCount: number;
  completionRate: number;
  movies: number;
  series: number;
  anime: number;
  docs: number;
  monthlyData: number[];
  completionData: number[];
}

export function formatRelativeDate(dateStr: string, nowMs: number): string {
  const dateMs = Date.parse(dateStr);
  if (!Number.isFinite(dateMs)) return "—";

  const diffMs = nowMs - dateMs;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo ago`;
  return `${Math.floor(diffDays / 365)}y ago`;
}

/**
 * "Next up" suggestions: the most recently queued `to_watch` titles, so the
 * newest additions to the watchlist surface first.
 */
export function pickNextUp(items: BingeItem[], limit = 3): BingeItem[] {
  return items
    .filter((item) => item.payload.status === "to_watch")
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, limit);
}

/**
 * Active watch spotlight: titles currently in progress, newest first.
 */
export function pickCurrentlyWatching(
  items: BingeItem[],
  limit = 6,
): BingeItem[] {
  return items
    .filter((item) => item.payload.status === "watching")
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, limit);
}

export function sortBingeItems(
  items: BingeItem[],
  sortField: BingeSortField,
): BingeItem[] {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (sortField) {
      case "rating": {
        const diff = (b.payload.rating ?? 0) - (a.payload.rating ?? 0);
        if (diff !== 0) return diff;
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      }
      case "title":
        return a.payload.title.localeCompare(b.payload.title);
      case "year": {
        const diff = (b.payload.year ?? 0) - (a.payload.year ?? 0);
        if (diff !== 0) return diff;
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      }
      case "recent":
      default:
        return Date.parse(b.created_at) - Date.parse(a.created_at);
    }
  });
  return copy;
}

export function getRatingDescriptor(rating: number): string {
  if (rating >= 9) return "Masterpiece";
  if (rating === 8) return "Great";
  if (rating === 7) return "Good";
  if (rating === 6) return "Solid";
  if (rating >= 4) return "Mixed";
  return "Weak";
}

export function getTitleMonogram(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function buildBingeStats(
  items: BingeItem[],
  monthAnchor: Date | null,
): BingeStats {
  const anchorYear = monthAnchor?.getUTCFullYear();
  const anchorMonth = monthAnchor?.getUTCMonth();

  const total = items.length;
  let watching = 0;
  let completed = 0;
  let toWatch = 0;
  let dropped = 0;
  let ratingSum = 0;
  let ratedCount = 0;
  let movies = 0;
  let series = 0;
  let anime = 0;
  let docs = 0;

  for (const item of items) {
    if (item.payload.status === "watching") watching += 1;
    else if (item.payload.status === "completed") completed += 1;
    else if (item.payload.status === "to_watch") toWatch += 1;
    else if (item.payload.status === "dropped") dropped += 1;

    if (item.payload.type === "movie") movies += 1;
    else if (item.payload.type === "series") series += 1;
    else if (item.payload.type === "anime") anime += 1;
    else if (item.payload.type === "documentary") docs += 1;

    if (item.payload.rating) {
      ratingSum += item.payload.rating;
      ratedCount += 1;
    }
  }

  const avgRating = ratedCount > 0 ? ratingSum / ratedCount : 0;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  const monthlyData: number[] = [];
  const completionData: number[] = [];

  if (!monthAnchor) {
    for (let m = 0; m < 6; m++) {
      monthlyData.push(0);
      completionData.push(0);
    }
  } else {
    const monthBuckets: number[] = Array.from({ length: 6 }, () => 0);
    const completedMonthBuckets: number[] = Array.from({ length: 6 }, () => 0);

    for (const item of items) {
      const createdAtMs = Date.parse(item.created_at);
      if (!Number.isFinite(createdAtMs)) continue;

      const itemDate = new Date(createdAtMs);
      const monthDiff =
        (anchorYear! - itemDate.getUTCFullYear()) * 12 +
        (anchorMonth! - itemDate.getUTCMonth());
      if (monthDiff < 0 || monthDiff >= 6) continue;

      const idx = 5 - monthDiff;
      monthBuckets[idx] += 1;

      if (item.payload.status === "completed") {
        completedMonthBuckets[idx] += 1;
      }
    }

    monthlyData.push(...monthBuckets);
    completionData.push(...completedMonthBuckets);
  }

  return {
    total,
    watching,
    completed,
    toWatch,
    dropped,
    avgRating,
    ratedCount,
    completionRate,
    movies,
    series,
    anime,
    docs,
    monthlyData,
    completionData,
  };
}
