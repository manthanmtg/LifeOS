"use client";

import { memo } from "react";
import { cn } from "@/lib/utils";
import StoryCover from "./StoryCover";
import { X } from "lucide-react";
import type { EditorDraft } from "../types";

const field =
  "mt-2 block w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-3 py-2.5 text-sm font-normal text-zinc-100 placeholder:text-zinc-500 focus:border-accent";
function PostSettings({
  slug,
  tagsInput,
  excerpt,
  coverImageUrl,
  coverImageAlt,
  seoDesc,
  change,
  slugConflict,
  slugManual,
  setManual,
  editing,
  onClose,
}: {
  slug: string;
  tagsInput: string;
  excerpt?: string;
  coverImageUrl: string;
  coverImageAlt?: string;
  seoDesc: string;
  change: (updates: Partial<EditorDraft>) => void;
  slugConflict: boolean;
  slugManual: boolean;
  setManual: (manual: boolean) => void;
  editing: boolean;
  onClose: () => void;
}) {
  return (
    <aside
      aria-label="Post details"
      className="h-full min-w-0 flex-1 overflow-y-auto border-zinc-800 bg-zinc-950 xl:w-80 xl:flex-none xl:border-l"
    >
      <div className="mx-auto max-w-xl space-y-5 px-5 pb-8 pt-3 text-sm font-medium text-zinc-200">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Post details</h2>
          <button
            className="rounded-lg p-2 hover:bg-zinc-800"
            aria-label="Hide details"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="blog-slug">Post slug</label>
            {slugManual && !editing && (
              <button
                className="text-xs text-accent"
                onClick={() => setManual(false)}
              >
                Use title
              </button>
            )}
          </div>
          <input
            id="blog-slug"
            className={cn(
              field,
              "font-mono text-xs",
              slugConflict && "border-danger",
            )}
            maxLength={200}
            value={slug}
            placeholder="generated-from-title"
            onChange={(e) => {
              setManual(true);
              change({ slug: e.target.value });
            }}
          />
          {editing && (
            <p className="mt-1.5 text-xs font-normal text-zinc-400">
              Changing the slug breaks existing links.
            </p>
          )}
          {slugConflict && (
            <p className="mt-1.5 text-xs text-danger">Slug already exists.</p>
          )}
        </div>
        <label className="block">
          Tags
          <input
            className={field}
            placeholder="Separate tags with commas"
            value={tagsInput}
            onChange={(e) => change({ tagsInput: e.target.value })}
          />
        </label>
        <label className="block">
          Excerpt
          <span className="float-right text-xs font-normal text-zinc-400">
            {excerpt?.length || 0} / 280
          </span>
          <textarea
            aria-label="Excerpt"
            className={field}
            rows={3}
            maxLength={280}
            placeholder="Introduce this post to readers"
            value={excerpt || ""}
            onChange={(e) => change({ excerpt: e.target.value })}
          />
        </label>
        <div className="space-y-3 border-y border-zinc-800 py-5">
          <label className="block">
            Cover image URL
            <input
              type="url"
              className={field}
              maxLength={2048}
              placeholder="https://…"
              value={coverImageUrl}
              onChange={(e) => change({ coverImageUrl: e.target.value })}
            />
          </label>
          <StoryCover
            post={{
              slug,
              cover_image_url: coverImageUrl.trim(),
              cover_image_alt: coverImageAlt,
            }}
            className="aspect-[2/1] rounded-lg"
          />
          {coverImageUrl ? (
            <label className="block">
              Image description
              <input
                className={field}
                value={coverImageAlt || ""}
                onChange={(e) => change({ coverImageAlt: e.target.value })}
                maxLength={200}
                placeholder="Describe the image"
              />
            </label>
          ) : (
            <p className="text-xs font-normal text-zinc-400">
              This illustration appears in the archive when you leave the cover
              blank.
            </p>
          )}
        </div>
        <label className="block">
          Search description
          <span className="float-right text-xs font-normal text-zinc-400">
            {seoDesc.length} / 160
          </span>
          <textarea
            className={field}
            aria-label="Search description"
            maxLength={160}
            rows={3}
            placeholder="Summary for search engines"
            value={seoDesc}
            onChange={(e) => change({ seoDesc: e.target.value })}
          />
        </label>
      </div>
    </aside>
  );
}

export default memo(PostSettings);
