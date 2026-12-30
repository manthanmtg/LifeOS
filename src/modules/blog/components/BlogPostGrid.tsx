"use client";
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Send,
  PenLine,
  Trash2,
  Ellipsis,
  RefreshCw,
} from "lucide-react";
import StoryCover from "./StoryCover";
import { memo, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { BlogPost, PostStatus } from "@/modules/blog/types";
import { estimateReadingTime, formatPostDate } from "@/modules/blog/utils";

const STATUS_STYLES: Record<PostStatus, string> = {
  draft: "bg-warning/15 text-warning",
  published: "bg-success/15 text-success",
  archived: "bg-zinc-500/15 text-zinc-400",
};

interface BlogPostGridProps {
  posts: BlogPost[];
  loading: boolean;
  isDeletingId: string | null;
  isTogglingStatusId: string | null;
  onEdit: (post: BlogPost) => void;
  onDelete: (id: string) => void;
  onToggleStatus: (post: BlogPost) => void;
  onMakePublic: (post: BlogPost) => void;
}

function BlogPostGrid({
  posts,
  loading,
  isDeletingId,
  isTogglingStatusId,
  onDelete,
  onEdit,
  onToggleStatus,
  onMakePublic,
}: BlogPostGridProps) {
  const [actionsId, setActionsId] = useState<string | null>(null);
  const openActions = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!actionsId) return;
    const dismiss = (event: PointerEvent) => {
      if (!openActions.current?.contains(event.target as Node))
        setActionsId(null);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [actionsId]);
  if (loading) {
    return (
      <div
        aria-hidden="true"
        className="divide-y divide-zinc-800 motion-safe:animate-pulse"
      >
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5 lg:flex-nowrap"
          >
            <div className="flex w-full min-w-0 items-center gap-4 lg:flex-1">
              <SkeletonBlock className="h-14 w-20 shrink-0 rounded-lg sm:h-16 sm:w-24" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonBlock className="h-4 w-2/3 rounded" />
                <SkeletonBlock className="h-3 w-1/3 rounded" />
              </div>
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-x-4 lg:flex-none">
              <div className="lg:w-24">
                <SkeletonBlock className="h-6 w-20 rounded-full" />
              </div>
              <div className="hidden space-y-2 sm:block lg:w-40">
                <SkeletonBlock className="h-3 w-28 rounded" />
                <SkeletonBlock className="h-3 w-16 rounded" />
              </div>
            </div>
            <div className="flex items-center justify-end gap-1 lg:w-40">
              <SkeletonBlock className="size-11 rounded-lg lg:size-10" />
              <SkeletonBlock className="size-11 rounded-lg lg:size-10" />
              <SkeletonBlock className="size-11 rounded-lg lg:size-10" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const actionClass =
    "inline-flex size-11 lg:size-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50";
  return (
    <div className="divide-y divide-zinc-800">
      {posts.map((post) => {
        const { payload: p, _id: id } = post;
        const live = p.status === "published" && post.is_public === true;
        const privatePost =
          p.status === "published" && post.is_public === false;
        const busy = isDeletingId === id || isTogglingStatusId === id;
        const [Action, label] =
          p.status === "draft"
            ? ([Send, "Publish post"] as const)
            : p.status === "published"
              ? ([Archive, "Archive post"] as const)
              : ([ArchiveRestore, "Restore to draft"] as const);
        return (
          <article
            key={id}
            aria-label={p.title}
            className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-zinc-900/60 sm:px-5 lg:flex-nowrap"
          >
            <button
              disabled={busy}
              onClick={() => onEdit(post)}
              className="flex w-full min-w-0 items-center gap-4 text-left lg:flex-1"
            >
              <StoryCover
                post={p}
                className="h-14 w-20 shrink-0 rounded-lg sm:h-16 sm:w-24"
              />
              <div className="min-w-0">
                <h2 className="line-clamp-2 text-base font-semibold leading-snug tracking-tight text-zinc-100 [overflow-wrap:anywhere] hover:text-accent">
                  {p.title}
                </h2>
                <p className="mt-1 truncate text-xs text-zinc-400">
                  {p.tags.length ? p.tags.join(" · ") : "/" + p.slug}
                </p>
              </div>
            </button>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400 lg:flex-none">
              <div className="flex flex-col items-start gap-1 lg:w-24">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium capitalize",
                    privatePost
                      ? STATUS_STYLES.archived
                      : STATUS_STYLES[p.status],
                  )}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  <span className="text-zinc-200">
                    {privatePost ? "Private" : p.status}
                  </span>
                </span>
                {privatePost && (
                  <button
                    className="text-zinc-200 underline"
                    disabled={busy}
                    onClick={() => onMakePublic(post)}
                  >
                    Make public
                  </button>
                )}
              </div>
              <div className="hidden text-xs sm:block lg:w-40">
                <p>
                  Edited {formatPostDate(post.updated_at || post.created_at)}
                </p>
                <p className="mt-1">
                  {p.estimated_reading_time || estimateReadingTime(p.content)}{" "}
                  min read
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end lg:w-40">
              {live && (
                <a
                  aria-label="View published post"
                  title="View published post"
                  className={actionClass}
                  target="_blank"
                  rel="noopener noreferrer"
                  href={`/blog/${p.slug}`}
                >
                  <ArrowUpRight size={18} />
                </a>
              )}
              <button
                aria-label="Edit post"
                title="Edit post"
                disabled={busy}
                onClick={() => onEdit(post)}
                className={actionClass}
              >
                <PenLine size={16} />
              </button>
              <button
                aria-label={label}
                title={label}
                disabled={busy}
                onClick={() => onToggleStatus(post)}
                className={actionClass}
              >
                {isTogglingStatusId === id ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Action size={16} />
                )}
              </button>
              <div
                ref={actionsId === id ? openActions : null}
                className="relative"
                onBlur={(event) => {
                  if (
                    event.relatedTarget &&
                    !event.currentTarget.contains(event.relatedTarget)
                  )
                    setActionsId(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setActionsId(null);
                    event.currentTarget.querySelector("button")?.focus();
                  }
                }}
              >
                <button
                  type="button"
                  aria-label={`More actions for ${p.title}`}
                  aria-expanded={actionsId === id}
                  disabled={busy}
                  className={actionClass}
                  onClick={() => setActionsId(actionsId === id ? null : id)}
                >
                  <Ellipsis size={18} />
                </button>
                {actionsId === id && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setActionsId(null);
                      onDelete(id);
                    }}
                    className="absolute right-0 bottom-full z-10 flex min-h-11 w-max items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-semibold text-danger shadow-lg hover:bg-zinc-800"
                  >
                    <Trash2 size={16} /> Delete post
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
export default memo(BlogPostGrid);
