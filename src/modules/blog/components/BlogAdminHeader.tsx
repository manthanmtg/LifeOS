"use client";

import { BlogAdminStats } from "@/modules/blog/types";

export default function BlogAdminHeader({ stats }: { stats: BlogAdminStats }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-800 pb-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent">
          Writing
        </p>
        <h1 className="mt-2 font-serif text-3xl text-zinc-50">
          Publication queue
        </h1>
      </div>
      <p className="text-sm text-zinc-500">
        {stats.published} published · {stats.drafts} drafts · {stats.archived}{" "}
        archived
      </p>
    </header>
  );
}
