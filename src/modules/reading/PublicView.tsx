"use client";

import { useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import { ReadingItem } from "./types";
import { ReadingMetrics } from "./components/ReadingMetrics";
import { ReadingFilters } from "./components/ReadingFilters";
import { ReadingPublicItemCard } from "./components/ReadingPublicItemCard";
import { getQueue, initialFilters } from "./queue";
import { AnimatePresence, motion } from "framer-motion";

export default function ReadingPublicView({
  items,
}: {
  items: Record<string, unknown>[];
}) {
  const readings = items as unknown as ReadingItem[];
  const [filters, setFilters] = useState(initialFilters);
  const availableTypes = useMemo(() => {
    return [...new Set(readings.map((item) => item.payload.type))].sort(
      (a, b) => a.localeCompare(b),
    );
  }, [readings]);

  const allUniqueTags = useMemo(() => {
    const tags = new Set<string>();
    readings.forEach((item) => {
      item.payload.tags?.forEach((tag) => tags.add(tag));
    });
    return Array.from(tags).sort();
  }, [readings]);

  const { rows: filtered, counts } = useMemo(
    () => getQueue(readings, filters),
    [readings, filters],
  );
  if (readings.length === 0) {
    return (
      <div className="text-center text-zinc-500 py-20 animate-fade-in">
        <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p>No reading items shared yet.</p>
      </div>
    );
  }

  return (
    <div className="@container space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-zinc-800/60 bg-zinc-900/60 backdrop-blur-xl p-6 sm:p-8 shadow-2xl shadow-black/20">
        <div className="absolute -top-20 -right-10 h-64 w-64 rounded-full bg-accent/20 blur-[80px] animate-pulse" />
        <div className="absolute -bottom-20 left-1/4 h-60 w-60 rounded-full bg-warning/10 blur-[80px]" />

        <div className="relative space-y-6">
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-zinc-50 leading-tight max-w-2xl">
            My reading queue and{" "}
            <span className="text-accent underline decoration-accent/30 decoration-4 underline-offset-4">
              curated references.
            </span>
          </h2>

          <ReadingMetrics items={readings} />
        </div>
      </div>

      <ReadingFilters
        filters={filters}
        onChange={setFilters}
        counts={counts}
        allTypes={availableTypes}
        allUniqueTags={allUniqueTags}
      />

      {filtered.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center text-zinc-500 py-14 border border-zinc-800 rounded-2xl bg-zinc-900/40"
        >
          <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No reading items found for current filters.</p>
        </motion.div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence mode="popLayout">
            {filtered.map((item) => (
              <ReadingPublicItemCard key={item._id} item={item} />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
