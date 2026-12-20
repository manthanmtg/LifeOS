"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useEffect, useState } from "react";
import { AlertTriangle, ListChecks, ShoppingBag } from "lucide-react";
import { motion } from "framer-motion";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";

interface ShoppingListWidgetSummary {
  total: number;
  remaining?: number;
}

export default function ShoppingListWidget() {
  const [summary, setSummary] = useState<ShoppingListWidgetSummary | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const ac = new AbortController();

    fetchWidgetSummary("/api/widgets/summary?module_type=shopping_list", {
      signal: ac.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Summary request failed");
        return response.json();
      })
      .then((data) => {
        if (!ac.signal.aborted) setSummary(data.data ?? null);
      })
      .catch(() => {
        if (!ac.signal.aborted) setHasError(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });

    return () => ac.abort();
  }, []);

  const totalLists = summary?.total ?? 0;

  return (
    <WidgetCard
      title="Shopping List"
      icon={ShoppingBag}
      loading={loading}
      href="/admin/shopping-list"
    >
      <motion.div
        className="space-y-3"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
      >
        {hasError ? (
          <>
            <WidgetStat value="—" label="shopping list summary unavailable" />
            <WidgetHighlight
              icon={AlertTriangle}
              text="Unable to load shopping lists"
              subtext="Open Shopping List to retry"
              variant="warning"
            />
          </>
        ) : (
          <>
            <WidgetStat
              value={totalLists}
              label={totalLists === 1 ? "list tracked" : "lists tracked"}
            />
            <WidgetHighlight
              icon={ListChecks}
              text={
                !totalLists
                  ? "No lists yet"
                  : summary?.remaining === undefined
                    ? "Ready for the next trip"
                    : summary.remaining === 0
                      ? "Nothing left to buy"
                      : summary.remaining + " left to buy"
              }
              subtext={
                totalLists > 0
                  ? "Open to add items or mark purchases"
                  : "Create one before your next shop"
              }
              variant={totalLists > 0 ? "accent" : "default"}
            />
          </>
        )}
      </motion.div>
    </WidgetCard>
  );
}
