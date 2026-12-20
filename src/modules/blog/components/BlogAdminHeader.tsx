"use client";
import { ArrowUpRight, PenLine, RotateCcw } from "lucide-react";
import Link from "next/link";

export default function BlogAdminHeader({
  onCreatePost,
  onRestoreLocalDraft,
  hasLocalDraft,
}: {
  onCreatePost: () => void;
  onRestoreLocalDraft: () => void;
  hasLocalDraft: boolean;
}) {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h1 className="text-3xl font-semibold text-zinc-50 sm:text-4xl">
            Blog
          </h1>
          <Link
            href="/blog"
            target="_blank"
            className="inline-flex min-h-11 items-center gap-1 text-sm text-zinc-400 hover:text-accent"
          >
            View blog <ArrowUpRight size={15} />
          </Link>
        </div>
        <button
          onClick={onCreatePost}
          aria-label="Create new post"
          className="flex min-h-11 items-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 transition-opacity hover:opacity-85"
        >
          <PenLine size={16} />
          New post
        </button>
      </header>
      {hasLocalDraft && (
        <button
          className="flex min-h-11 items-center gap-2 rounded-xl bg-warning-muted/25 px-4 py-2 text-sm font-medium text-zinc-200 hover:underline"
          onClick={onRestoreLocalDraft}
        >
          <RotateCcw size={16} />
          Restore previous local draft
        </button>
      )}
    </>
  );
}
