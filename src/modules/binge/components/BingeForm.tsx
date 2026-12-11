"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check, RefreshCw, Star, Plus, Edit3, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BingeItem, BingeItemPayload } from "../types";
import { STATUSES, TYPES, STATUS_LABELS, TYPE_LABELS } from "../types";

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
  }, []);

  useEffect(() => {
    if (editingItem) {
      populateForm(editingItem);
    } else {
      clearForm();
    }
  }, [editingItem, populateForm, clearForm]);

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
    if (rewatchCount.trim() && parseBoundedInt(rewatchCount, 1, 999) === null) {
      setFormError("Rewatch count must be a whole number between 1 and 999.");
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

  const inputClassName =
    "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40 transition-shadow";

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, height: 0 }}
      animate={{ opacity: 1, y: 0, height: "auto" }}
      exit={{ opacity: 0, y: -10, height: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {isEditing ? (
              <Edit3 className="w-4 h-4 text-accent" />
            ) : (
              <Plus className="w-4 h-4 text-accent" />
            )}
            <h2 className="text-lg font-semibold text-zinc-50">
              {isEditing ? "Edit" : "Add"} Item
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-300 transition-colors"
            aria-label="Close form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {/* Title */}
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1.5 gap-2">
              <label
                htmlFor="binge-title"
                className="text-xs text-zinc-500 whitespace-nowrap"
              >
                Title <span className="text-danger">*</span>
              </label>
              {tmdbEnabled && (
                <button
                  type="button"
                  onClick={handleTmdbSearch}
                  disabled={isSubmitting || tmdbSearching}
                  className="flex items-center gap-1.5 text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                >
                  {tmdbSearching ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <Search className="w-3 h-3" />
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
            {tmdbEnabled && tmdbError && (
              <p className="text-xs text-danger mt-1.5">{tmdbError}</p>
            )}
            {tmdbEnabled && tmdbResults && (
              <div className="mt-2 space-y-1.5 max-h-56 overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-xl p-2">
                {tmdbResults.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-2">
                    No matches on TMDB. Keep the manual entry.
                  </p>
                ) : (
                  tmdbResults.map((match) => (
                    <button
                      key={match.tmdb_id}
                      type="button"
                      onClick={() => applyTmdbMatch(match)}
                      className="w-full text-left flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-zinc-800/70 transition-colors"
                    >
                      {match.poster_url && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={match.poster_url}
                          alt=""
                          className="w-8 h-12 object-cover rounded"
                        />
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm text-zinc-100 truncate">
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
          </div>

          {/* Type */}
          <div>
            <label
              htmlFor="binge-type"
              className="block text-xs text-zinc-500 mb-1.5"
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

          {/* Status */}
          <div>
            <label
              htmlFor="binge-status"
              className="block text-xs text-zinc-500 mb-1.5"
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

          {/* Genre */}
          <div>
            <label
              htmlFor="binge-genre"
              className="block text-xs text-zinc-500 mb-1.5"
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

          {/* Platform */}
          <div>
            <label
              htmlFor="binge-platform"
              className="block text-xs text-zinc-500 mb-1.5"
            >
              Platform
            </label>
            <input
              id="binge-platform"
              type="text"
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              placeholder="Netflix, Prime, HBO..."
              maxLength={100}
              className={inputClassName}
              disabled={isSubmitting}
            />
          </div>

          {/* Year */}
          <div>
            <label
              htmlFor="binge-year"
              className="block text-xs text-zinc-500 mb-1.5"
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

          {/* Poster URL */}
          <div>
            <label
              htmlFor="binge-poster"
              className="block text-xs text-zinc-500 mb-1.5"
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

          {/* Recommended By */}
          <div>
            <label
              htmlFor="binge-rec-by"
              className="block text-xs text-zinc-500 mb-1.5"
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

          {/* Series fields */}
          {isSeriesType && (
            <>
              <div>
                <label
                  htmlFor="binge-season"
                  className="block text-xs text-zinc-500 mb-1.5"
                >
                  Current Season
                </label>
                <input
                  id="binge-season"
                  type="number"
                  min={1}
                  max={999}
                  value={currentSeason}
                  onChange={(e) => setCurrentSeason(e.target.value)}
                  placeholder="1"
                  className={inputClassName}
                  disabled={isSubmitting}
                />
              </div>
              <div>
                <label
                  htmlFor="binge-episode"
                  className="block text-xs text-zinc-500 mb-1.5"
                >
                  Current Episode
                </label>
                <input
                  id="binge-episode"
                  type="number"
                  min={1}
                  max={10000}
                  value={currentEpisode}
                  onChange={(e) => setCurrentEpisode(e.target.value)}
                  placeholder="1"
                  className={inputClassName}
                  disabled={isSubmitting}
                />
              </div>
              <div>
                <label
                  htmlFor="binge-total-seasons"
                  className="block text-xs text-zinc-500 mb-1.5"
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
                  className={inputClassName}
                  disabled={isSubmitting}
                />
              </div>
            </>
          )}

          {/* Rating (1-10) */}
          <div>
            <label className="block text-xs text-zinc-500 mb-1.5">
              Rating (1-10)
            </label>
            <div className="flex items-center gap-1 flex-wrap">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n === rating ? 0 : n)}
                  onMouseEnter={() => setHoveredStar(n)}
                  onMouseLeave={() => setHoveredStar(0)}
                  disabled={isSubmitting}
                  aria-label={`Rate ${n}`}
                  className={cn(
                    "w-7 h-7 rounded-md text-xs font-medium transition-all border",
                    n <= (hoveredStar || rating)
                      ? "bg-warning/20 text-warning border-warning/40 scale-105"
                      : "bg-zinc-800 text-zinc-500 border-zinc-700 hover:text-zinc-300",
                  )}
                >
                  {n}
                </button>
              ))}
              {rating > 0 && (
                <span className="ml-1 text-xs text-warning flex items-center gap-0.5">
                  <Star className="w-3 h-3" fill="currentColor" /> {rating}/10
                </span>
              )}
            </div>
          </div>

          {/* Rewatch */}
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rewatched}
                onChange={(e) => setRewatched(e.target.checked)}
                disabled={isSubmitting}
                className="w-4 h-4 rounded accent-accent"
              />
              <span className="text-sm text-zinc-300">Rewatched</span>
            </label>
            {rewatched && (
              <div>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={rewatchCount}
                  onChange={(e) => setRewatchCount(e.target.value)}
                  placeholder="Times"
                  className="w-24 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
                  disabled={isSubmitting}
                />
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="md:col-span-2">
            <label
              htmlFor="binge-notes"
              className="block text-xs text-zinc-500 mb-1.5"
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
              className={cn(inputClassName, "resize-y")}
              disabled={isSubmitting}
            />
          </div>

          <div className="md:col-span-2 flex justify-end gap-3">
            <AnimatePresence>
              {formError && (
                <motion.span
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  className="text-danger text-xs self-center"
                >
                  {formError}
                </motion.span>
              )}
            </AnimatePresence>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="bg-accent hover:bg-accent-hover text-zinc-50 font-medium px-5 py-2.5 rounded-lg text-sm transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {isSubmitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {isSubmitting ? "Saving..." : isEditing ? "Update" : "Add"}
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  );
}
