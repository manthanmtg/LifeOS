"use client";

import { motion } from "framer-motion";
import { CheckSquare } from "lucide-react";

export default function TodoEmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center px-6 py-24 text-center bg-zinc-900/40 backdrop-blur-md border border-dashed border-zinc-800/70 rounded-3xl"
    >
      <div className="w-16 h-16 rounded-2xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-center mb-6 shadow-xl shadow-zinc-950/30">
        <CheckSquare className="w-8 h-8 text-zinc-500" aria-hidden="true" />
      </div>
      <h3 className="text-xl font-black text-zinc-200 mb-2 italic tracking-tight">
        Clean Slate
      </h3>
      <p className="text-sm text-zinc-500 max-w-xs font-medium leading-relaxed">
        Every great conquest begins with a single objective. Manifest your path
        above.
      </p>
    </motion.div>
  );
}
