import Link from "./components/BlogLink";
import { ArrowRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import StoryCover from "./components/StoryCover";
import type { BlogPost } from "./types";
import {
  estimateReadingTime,
  formatPostDate,
  getExcerpt,
  getUniqueBlogTags,
  sortPostsByNewest,
} from "./utils";

interface Props {
  initialPosts: BlogPost[];
  query?: string;
  tag?: string;
  page?: number;
  totalPages?: number;
  topics?: string[];
}

function urlFor(query: string, tag: string, page: number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (tag) params.set("tag", tag);
  if (page > 1) params.set("page", String(page));
  const suffix = params.toString();
  return suffix ? `/blog?${suffix}` : "/blog";
}

export default function BlogView({
  initialPosts,
  query = "",
  tag = "",
  page = 1,
  totalPages = 1,
  topics,
}: Props) {
  const posts = sortPostsByNewest(initialPosts);
  const tags = topics ?? getUniqueBlogTags(posts);
  const lead = !query && !tag && page === 1 ? posts[0] : undefined;
  const rest = lead ? posts.slice(1) : posts;
  return (
    <div className="mx-auto max-w-6xl px-5 pb-20 pt-9 sm:px-8 md:pt-14">
      <header>
        <div className="flex flex-wrap items-end justify-between gap-6 pb-7">
          <h1 className="font-serif text-6xl tracking-[-0.055em] text-zinc-100 md:text-8xl">
            Writing<span className="text-accent">.</span>
          </h1>
          <form
            key={query}
            action="/blog"
            className="flex w-full items-center rounded-full border border-zinc-700 bg-[var(--surface)] pl-5 focus-within:ring-2 focus-within:ring-accent sm:mb-1 sm:w-72"
            role="search"
          >
            <input
              type="search"
              name="q"
              aria-label="Search posts"
              defaultValue={query}
              placeholder="Search writing"
              maxLength={120}
              className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none"
            />
            {tag && <input type="hidden" name="tag" value={tag} />}
            <button
              aria-label="Search"
              className="rounded-full p-3 text-zinc-300 hover:text-accent"
            >
              <Search size={18} />
            </button>
          </form>
        </div>
        {tags.length > 0 && (
          <nav
            aria-label="Topics"
            className="flex gap-7 overflow-x-auto [scrollbar-width:none] border-y border-zinc-700 text-sm font-medium"
          >
            {["", ...tags].map((topic) => {
              const active = topic.toLowerCase() === tag.toLowerCase();
              return (
                <Link
                  key={topic}
                  href={urlFor(query, topic, 1)}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "shrink-0 border-b-2 py-3.5",
                    active
                      ? "border-accent text-accent"
                      : "border-transparent text-zinc-400 hover:text-accent",
                  )}
                >
                  {topic || "All topics"}
                </Link>
              );
            })}
          </nav>
        )}
      </header>
      {lead && <Story post={lead} featured />}
      {(query || tag) && (
        <div className="mt-8 flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold [overflow-wrap:anywhere]">
            {query ? `Results for “${query}”` : tag}
          </h2>
          <Link
            className="flex shrink-0 items-center gap-1 text-sm text-zinc-300 hover:text-accent"
            href="/blog"
          >
            <X size={16} />
            Clear filters
          </Link>
        </div>
      )}
      {posts.length === 0 && (
        <p className="py-20 text-center text-zinc-400">
          {query || tag
            ? "No posts found. Try another topic or search."
            : "No posts published yet."}
        </p>
      )}
      {rest.length > 0 && (
        <>
          {lead && (
            <div className="flex items-center gap-5">
              <h2 className="font-serif text-3xl tracking-tight">
                More writing
              </h2>
              <div className="h-px flex-1 bg-zinc-700" />
            </div>
          )}
          <div className="mt-7 grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((post) => (
              <Story key={post._id} post={post} />
            ))}
          </div>
        </>
      )}
      {totalPages > 1 && (
        <nav
          aria-label="Archive pages"
          className="mt-12 flex justify-between border-t border-zinc-800 pt-6 text-sm text-accent"
        >
          {page > 1 ? (
            <Link href={urlFor(query, tag, page - 1)}>← More recent</Link>
          ) : (
            <span />
          )}
          <span className="text-zinc-400">
            {page} / {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={urlFor(query, tag, page + 1)}>Older posts →</Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}

function Story({
  post,
  featured = false,
}: {
  post: BlogPost;
  featured?: boolean;
}) {
  const { payload: p } = post;
  return (
    <article
      className={cn(
        "group relative min-w-0 [overflow-wrap:anywhere]",
        featured &&
          "my-9 grid items-center gap-6 md:mb-14 md:grid-cols-[1.25fr_1fr] md:gap-10 lg:gap-14",
      )}
    >
      <StoryCover
        post={p}
        eager={featured}
        className={cn(
          "w-full rounded-xl",
          featured ? "aspect-[5/3] md:aspect-[3/2]" : "mb-5 aspect-[16/9]",
        )}
      />
      <div>
        {featured && (
          <div className="mb-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            <span className="h-px w-7 bg-current" />
            Latest post
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-400">
          {p.tags[0] && (
            <span className="mr-1 font-semibold text-zinc-200">
              {p.tags[0]}
            </span>
          )}
          {formatPostDate(p.published_at || post.created_at)} <span>·</span>{" "}
          {p.estimated_reading_time || estimateReadingTime(p.content)} min read
        </div>
        <h2
          className={cn(
            "mt-3 text-balance font-serif leading-[1.08] tracking-[-0.035em] text-zinc-100 transition-colors group-hover:text-accent",
            featured ? "text-4xl lg:text-5xl" : "text-[1.8rem]",
          )}
        >
          <Link
            href={`/blog/${p.slug}`}
            prefetch={featured ? null : false}
            className="after:absolute after:inset-0"
          >
            {p.title}
          </Link>
        </h2>
        <p
          className={cn(
            "mt-3 text-zinc-400",
            featured
              ? "line-clamp-4 leading-7 lg:text-lg"
              : "line-clamp-3 text-[15px] leading-6",
          )}
        >
          {p.excerpt || p.seo_description || getExcerpt(p.content)}
        </p>
        {featured && (
          <span className="mt-6 inline-flex items-center gap-3 border-b border-current pb-1 text-sm font-semibold text-zinc-200 group-hover:text-accent">
            Read article <ArrowRight size={16} />
          </span>
        )}
      </div>
    </article>
  );
}
