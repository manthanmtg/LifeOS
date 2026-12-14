"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Check,
  RefreshCw,
  Star,
  Plus,
  Minus,
  Edit3,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { BingeItem, BingeItemPayload } from "../types";
import { STATUSES, TYPES, STATUS_LABELS, TYPE_LABELS } from "../types";
import { getRatingDescriptor } from "./helpers";
import PosterArt from "./PosterArt";

interface TmdbMatch {
  tmdb_id: number;
  type: "movie" | "series";
  title: string;
  year: number | undefined;
  poster_url: string | undefined;
  overview: string | undefined;
}

interface BingeFormProps {
  editingItem: BingeItem | null;
  onSave: () => Promise<void>;
  onClose: () => void;
  /** TMDB metadata lookup is configured and offered inside the form. */
  tmdbEnabled?: boolean;
}

export default function BingeForm({
  editingItem,
  onSave,
  onClose,
  tmdbEnabled = false,
}: BingeFormProps) {
  const isEditing = !!editingItem;

  const [title, setTitle] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number]>("movie");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("to_watch");
  const [rating, setRating] = useState(0);
  const [hoveredStar, setHoveredStar] = useState(0);
  const [notes, setNotes] = useState("");
  const [genre, setGenre] = useState("");
  const [platform, setPlatform] = useState("");
  const [year, setYear] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [recommendedBy, setRecommendedBy] = useState("");
  const [rewatched, setRewatched] = useState(false);
  const [rewatchCount, setRewatchCount] = useState("");
  const [currentSeason, setCurrentSeason] = useState("");
  const [currentEpisode, setCurrentEpisode] = useState("");
  const [totalSeasons, setTotalSeasons] = useState("");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tmdbResults, setTmdbResults] = useState<TmdbMatch[] | null>(null);
  const [tmdbSearching, setTmdbSearching] = useState(false);
  const [tmdbError, setTmdbError] = useState("");

  const clearForm = useCallback(() => {
    setTitle("");
    setType("movie");
    setStatus("to_watch");
    setRating(0);
    setHoveredStar(0);
    setNotes("");
    setGenre("");
    setPlatform("");
    setYear("");
    setPosterUrl("");
    setRecommendedBy("");
    setRewatched(false);
    setRewatchCount("");
    setCurrentSeason("");
    setCurrentEpisode("");
    setTotalSeasons("");
    setFormError("");
    setTmdbResults(null);
    setTmdbError("");
  }, []);

  const populateForm = useCallback((item: BingeItem) => {
    setTitle(item.payload.title);
    setType(item.payload.type);
    setStatus(item.payload.status);
    setRating(item.payload.rating || 0);
    setNotes(item.payload.notes || "");
    setGenre(item.payload.genre || "");
    setPlatform(item.payload.platform || "");
    setYear(item.payload.year?.toString() || "");
    setPosterUrl(item.payload.poster_url || "");
    setRecommendedBy(item.payload.recommended_by || "");
    setRewatched(item.payload.rewatched || false);
    setRewatchCount((item.payload.rewatch_count || 0).toString());
    setCurrentSeason(item.payload.current_season?.toString() || "");
    setCurrentEpisode(item.payload.current_episode?.toString() || "");
    setTotalSeasons(item.payload.total_seasons?.toString() || "");
    setFormError("");
    setTmdbResults(null);
    setTmdbError("");
  }, []);

  useEffect(() => {
    if (editingItem) {
      populateForm(editingItem);
    } else {
      clearForm();
    }
  }, [editingItem, populateForm, clearForm]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSubmitting, onClose]);

  const applyTmdbMatch = (match: TmdbMatch) => {
    setTitle(match.title);
    setType(match.type);
    setYear(match.year ? String(match.year) : "");
    setPosterUrl(match.poster_url || "");
    if (!notes.trim() && match.overview) setNotes(match.overview);
    setTmdbResults(null);
    setTmdbError("");
  };

  const handleTmdbSearch = async () => {
    const query = title.trim();
    if (!query) {
      setTmdbError("Type a title to search first.");
      return;
    }
    setTmdbSearching(true);
    setTmdbError("");
    try {
      const res = await fetch(
        `/api/binge/search?q=${encodeURIComponent(query)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "TMDB search failed");
      setTmdbResults(data.data?.matches ?? []);
    } catch (err: unknown) {
      setTmdbError(err instanceof Error ? err.message : "TMDB search failed");
    } finally {
      setTmdbSearching(false);
    }
  };

  /**
   * Parse an optional bounded integer field. `undefined` = empty (unset),
   * `null` = invalid or out of range.
   */
  const parseBoundedInt = (
    raw: string,
    min: number,
    max: number,
  ): number | undefined | null => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (!/^\d+$/.test(trimmed)) return null;
    const value = Number(trimmed);
    if (!Number.isInteger(value) || value < min || value > max) return null;
    return value;
  };

  const stepNumericField = (
    current: string,
    setter: (val: string) => void,
    delta: number,
    min: number,
    max: number,
  ) => {
    const parsed = Number.parseInt(current, 10);
    const base = Number.isFinite(parsed) ? parsed : 0;
    const next = Math.max(min, Math.min(max, base + delta));
    setter(String(next));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError("");

    if (!title.trim()) {
      setFormError("Title is required");
      return;
    }

    if (year.trim() && parseBoundedInt(year, 1900, 2100) === null) {
      setFormError("Year must be a whole number between 1900 and 2100.");
      return;
    }
    if (posterUrl.trim() && !/^https?:\/\/\S+$/i.test(posterUrl.trim())) {
      setFormError("Poster URL must start with http:// or https://");
      return;
    }
    if (rewatchCount.trim() && parseBoundedInt(rewatchCount, 0, 999) === null) {
      setFormError("Rewatch count must be a whole number between 0 and 999.");
      return;
    }
    if (type === "series" || type === "anime") {
      for (const [label, raw, max] of [
        ["Current season", currentSeason, 999],
        ["Current episode", currentEpisode, 10000],
        ["Total seasons", totalSeasons, 999],
      ] as const) {
        if (raw.trim() && parseBoundedInt(raw, 1, max) === null) {
          setFormError(`${label} must be a whole number between 1 and ${max}.`);
          return;
        }
      }
    }

    const payload: Partial<BingeItemPayload> = {
      title: title.trim(),
      type,
      status,
      rating: rating || undefined,
      notes: notes.trim() || undefined,
      genre: genre.trim() || undefined,
      platform: platform.trim() || undefined,
      year: year ? Number.parseInt(year, 10) : undefined,
      poster_url: posterUrl.trim() || undefined,
      recommended_by: recommendedBy.trim() || undefined,
      rewatched,
      rewatch_count: rewatchCount ? Number.parseInt(rewatchCount, 10) : 0,
    };

    if (type === "series" || type === "anime") {
      if (currentSeason)
        payload.current_season = Number.parseInt(currentSeason, 10);
      if (currentEpisode)
        payload.current_episode = Number.parseInt(currentEpisode, 10);
      if (totalSeasons)
        payload.total_seasons = Number.parseInt(totalSeasons, 10);
    }

    setIsSubmitting(true);
    try {
      const res = editingItem
        ? await fetch(`/api/content/${editingItem._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ payload }),
          })
        : await fetch("/api/content", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              module_type: "binge_item",
              is_public: false,
              payload,
            }),
          });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");

      await onSave();
      onClose();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSeriesType = type === "series" || type === "anime";
  const activeRating = hoveredStar || rating;

  const inputClassName =
    "w-full min-h-11 bg-zinc-800/90 border border-zinc-700 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40 transition-shadow";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="binge-form-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/80 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="w-full sm:max-w-2xl bg-zinc-900 border border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
              {isEditing ? (
                <Edit3 className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
            </span>
            <h2
              id="binge-form-title"
              className="text-lg font-semibold text-zinc-50"
            >
              {isEditing ? "Edit" : "Add"} Item
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors touch-manipulation"
            aria-label="Close form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          <div className="p-5 overflow-y-auto space-y-5">
            {/* Live Poster Preview + Title + TMDB Lookup */}
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              <PosterArt
                title={title || "Title"}
                type={type}
                posterUrl={posterUrl.trim() || undefined}
                className="w-20 sm:w-24 aspect-[2/3] rounded-xl self-center sm:self-start shadow-md"
                sizes="96px"
              />

              <div className="flex-1 w-full min-w-0 space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <label
                      htmlFor="binge-title"
                      className="text-xs font-medium text-zinc-400 whitespace-nowrap"
                    >
                      Title <span className="text-danger">*</span>
                    </label>
                    {tmdbEnabled && (
                      <button
                        type="button"
                        onClick={handleTmdbSearch}
                        disabled={isSubmitting || tmdbSearching}
                        className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium bg-accent/15 hover:bg-accent/25 border border-accent/30 text-accent px-3 py-1.5 rounded-xl transition-colors disabled:opacity-50 touch-manipulation"
                      >
                        {tmdbSearching ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Search className="w-3.5 h-3.5" />
                        )}
                        Find on TMDB
                      </button>
                    )}
                  </div>
                  <input
                    id="binge-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Movie or series title"
                    maxLength={200}
                    className={inputClassName}
                    autoFocus
                    disabled={isSubmitting}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="binge-type"
                      className="block text-xs font-medium text-zinc-400 mb-1.5"
                    >
                      Type
                    </label>
                    <select
                      id="binge-type"
                      value={type}
                      onChange={(e) =>
                        setType(e.target.value as (typeof TYPES)[number])
                      }
                      className={inputClassName}
                      disabled={isSubmitting}
                    >
                      {TYPES.map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="binge-status"
                      className="block text-xs font-medium text-zinc-400 mb-1.5"
                    >
                      Status
                    </label>
                    <select
                      id="binge-status"
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as (typeof STATUSES)[number])
                      }
                      className={inputClassName}
                      disabled={isSubmitting}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {tmdbEnabled && tmdbError && (
              <p className="text-xs text-danger">{tmdbError}</p>
            )}
            {tmdbEnabled && tmdbResults && (
              <div className="space-y-1.5 max-h-56 overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-2xl p-2">
                {tmdbResults.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-3">
                    No matches on TMDB. Keep the manual entry.
                  </p>
                ) : (
                  tmdbResults.map((match) => (
                    <button
                      key={match.tmdb_id}
                      type="button"
                      onClick={() => applyTmdbMatch(match)}
                      className="w-full min-h-11 text-left flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-zinc-800/70 transition-colors touch-manipulation"
                    >
                      {match.poster_url && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={match.poster_url}
                          alt=""
                          className="w-9 h-13 object-cover rounded-lg shrink-0"
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-zinc-100 truncate">
                          {match.title}
                        </span>
                        <span className="block text-xs text-zinc-500">
                          {match.type === "series" ? "Series" : "Movie"}
                          {match.year ? ` · ${match.year}` : ""}
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Metadata grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="binge-genre"
                  className="block text-xs font-medium text-zinc-400 mb-1.5"
                >
                  Genre
                </label>
                <input
                  id="binge-genre"
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  placeholder="Action, Comedy, Thriller..."
                  maxLength={100}
                  className={inputClassName}
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <label
                  htmlFor="binge-platform"
                  className="block text-xs font-medium text-zinc-400 mb-1.5"
                >
                  Platform
                </label>
                <input
                  id="binge-platform"
                  type="text"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  placeholder="Netflix, Prime, Apple TV+..."
                  maxLength={100}
                  className={inputClassName}
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <label
                  htmlFor="binge-year"
                  className="block text-xs font-medium text-zinc-400 mb-1.5"
                >
                  Year
                </label>
                <input
                  id="binge-year"
                  type="number"
                  min={1900}
                  max={2100}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2024"
                  className={inputClassName}
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <label
                  htmlFor="binge-rec-by"
                  className="block text-xs font-medium text-zinc-400 mb-1.5"
                >
                  Recommended By
                </label>
                <input
                  id="binge-rec-by"
                  type="text"
                  value={recommendedBy}
                  onChange={(e) => setRecommendedBy(e.target.value)}
                  placeholder="Friend, Reddit..."
                  maxLength={100}
                  className={inputClassName}
                  disabled={isSubmitting}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="binge-poster"
                  className="block text-xs font-medium text-zinc-400 mb-1.5"
                >
                  Poster URL
                </label>
                <input
                  id="binge-poster"
                  type="url"
                  value={posterUrl}
                  onChange={(e) => setPosterUrl(e.target.value)}
                  placeholder="https://..."
                  maxLength={500}
                  className={inputClassName}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            {/* Series fields with touch steppers */}
            {isSeriesType && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Episode Progress
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="binge-season"
                      className="block text-xs font-medium text-zinc-400 mb-1.5"
                    >
                      Current Season
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() =>
                          stepNumericField(
                            currentSeason,
                            setCurrentSeason,
                            -1,
                            1,
                            999,
                          )
                        }
                        aria-label="Decrease season"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 touch-manipulation"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        id="binge-season"
                        type="number"
                        min={1}
                        max={999}
                        value={currentSeason}
                        onChange={(e) => setCurrentSeason(e.target.value)}
                        placeholder="1"
                        className={cn(
                          inputClassName,
                          "text-center tabular-nums px-2",
                        )}
                        disabled={isSubmitting}
                      />
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() =>
                          stepNumericField(
                            currentSeason,
                            setCurrentSeason,
                            1,
                            1,
                            999,
                          )
                        }
                        aria-label="Increase season"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 touch-manipulation"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="binge-episode"
                      className="block text-xs font-medium text-zinc-400 mb-1.5"
                    >
                      Current Episode
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() =>
                          stepNumericField(
                            currentEpisode,
                            setCurrentEpisode,
                            -1,
                            1,
                            10000,
                          )
                        }
                        aria-label="Decrease episode"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 touch-manipulation"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        id="binge-episode"
                        type="number"
                        min={1}
                        max={10000}
                        value={currentEpisode}
                        onChange={(e) => setCurrentEpisode(e.target.value)}
                        placeholder="1"
                        className={cn(
                          inputClassName,
                          "text-center tabular-nums px-2",
                        )}
                        disabled={isSubmitting}
                      />
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() =>
                          stepNumericField(
                            currentEpisode,
                            setCurrentEpisode,
                            1,
                            1,
                            10000,
                          )
                        }
                        aria-label="Increase episode"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 touch-manipulation"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="binge-total-seasons"
                      className="block text-xs font-medium text-zinc-400 mb-1.5"
                    >
                      Total Seasons
                    </label>
                    <input
                      id="binge-total-seasons"
                      type="number"
                      min={1}
                      max={999}
                      value={totalSeasons}
                      onChange={(e) => setTotalSeasons(e.target.value)}
                      placeholder="Optional"
                      className={cn(inputClassName, "tabular-nums")}
                      disabled={isSubmitting}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Touch-friendly Rating (1-10) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-zinc-400">
                  Rating (1–10)
                </label>
                {activeRating > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning tabular-nums">
                    <Star className="w-3.5 h-3.5" fill="currentColor" />
                    {activeRating}/10 · {getRatingDescriptor(activeRating)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n === rating ? 0 : n)}
                    onMouseEnter={() => setHoveredStar(n)}
                    onMouseLeave={() => setHoveredStar(0)}
                    disabled={isSubmitting}
                    aria-label={`Rate ${n}`}
                    aria-pressed={n === rating}
                    className={cn(
                      "h-11 rounded-xl text-sm font-semibold transition-all border tabular-nums touch-manipulation",
                      n <= activeRating
                        ? "bg-warning/20 text-warning border-warning/40"
                        : "bg-zinc-800/80 text-zinc-400 border-zinc-700 hover:text-zinc-200 hover:border-zinc-600",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Rewatch */}
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-11 items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-2 cursor-pointer select-none touch-manipulation">
                <input
                  type="checkbox"
                  checked={rewatched}
                  onChange={(e) => setRewatched(e.target.checked)}
                  disabled={isSubmitting}
                  className="w-4 h-4 rounded accent-accent"
                />
                <span className="text-sm text-zinc-200">Rewatched</span>
              </label>
              {rewatched && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="binge-rewatch-count"
                    className="text-xs text-zinc-400"
                  >
                    Count
                  </label>
                  <input
                    id="binge-rewatch-count"
                    type="number"
                    min={0}
                    max={999}
                    value={rewatchCount}
                    onChange={(e) => setRewatchCount(e.target.value)}
                    placeholder="1"
                    className="w-24 min-h-11 bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-base sm:text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40 tabular-nums"
                    disabled={isSubmitting}
                  />
                </div>
              )}
            </div>

            {/* Notes */}
            <div>
              <label
                htmlFor="binge-notes"
                className="block text-xs font-medium text-zinc-400 mb-1.5"
              >
                Notes
              </label>
              <textarea
                id="binge-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={5000}
                rows={3}
                placeholder="Thoughts, review, context..."
                className={cn(inputClassName, "min-h-24 resize-y")}
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="border-t border-zinc-800 bg-zinc-900/95 px-5 py-4 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5">
            <AnimatePresence>
              {formError && (
                <motion.p
                  role="alert"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  className="text-danger text-xs font-medium"
                >
                  {formError}
                </motion.p>
              )}
            </AnimatePresence>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-4 py-2.5 rounded-xl text-sm font-medium text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors touch-manipulation"
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-11 flex-1 sm:flex-initial justify-center bg-accent hover:bg-accent-hover text-zinc-50 font-semibold px-6 py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50 flex items-center gap-2 touch-manipulation"
              >
                {isSubmitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {isSubmitting ? "Saving..." : isEditing ? "Update" : "Add"}
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
