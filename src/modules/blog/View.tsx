import Link from "next/link";
import BlogCover from "./components/BlogCover";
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
  const hasLeadCover = /^https?:\/\//i.test(
    lead?.payload.cover_image_url || "",
  );
  const rest = lead ? posts.slice(1) : posts;
  const excerpt = (post: BlogPost) =>
    post.payload.excerpt ||
    post.payload.seo_description ||
    getExcerpt(post.payload.content);
  return (
    <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 md:py-20">
      <header className="border-b border-zinc-800 pb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          The archive
        </p>
        <h1 className="mt-3 font-serif text-5xl text-zinc-100 md:text-7xl">
          Writing
        </h1>
        <form action="/blog" className="mt-8 flex max-w-xl gap-2" role="search">
          <input
            type="search"
            name="q"
            aria-label="Search posts"
            defaultValue={query}
            placeholder="Search writing"
            maxLength={120}
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-zinc-100"
          />
          {tag && <input type="hidden" name="tag" value={tag} />}
          <button className="rounded-lg bg-accent px-5 text-sm font-medium text-zinc-50">
            Search
          </button>
        </form>
        {tags.length > 0 && (
          <nav
            aria-label="Topics"
            className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm"
          >
            <Link
              href={urlFor(query, "", 1)}
              aria-current={!tag ? "page" : undefined}
              className={
                !tag ? "text-accent" : "text-zinc-400 hover:text-accent"
              }
            >
              All topics
            </Link>
            {tags.map((topic) => (
              <Link
                key={topic}
                href={urlFor(query, topic, 1)}
                aria-current={
                  topic.toLowerCase() === tag.toLowerCase() ? "page" : undefined
                }
                className={
                  topic.toLowerCase() === tag.toLowerCase()
                    ? "text-accent"
                    : "text-zinc-400 hover:text-accent"
                }
              >
                {topic}
              </Link>
            ))}
          </nav>
        )}
      </header>
      {lead && (
        <article className="grid gap-8 border-b border-zinc-800 py-10 md:grid-cols-2 md:items-center">
          {hasLeadCover && (
            <BlogCover
              src={lead.payload.cover_image_url!}
              alt={lead.payload.cover_image_alt || ""}
              className="aspect-[5/4] w-full rounded-lg bg-zinc-900 object-cover"
            />
          )}
          <div className={!hasLeadCover ? "md:col-span-2" : ""}>
            <p className="text-sm text-zinc-500">
              {formatPostDate(lead.payload.published_at || lead.created_at)} ·{" "}
              {lead.payload.estimated_reading_time ||
                estimateReadingTime(lead.payload.content)}{" "}
              min read
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-tight text-zinc-100 md:text-5xl">
              <Link
                href={`/blog/${lead.payload.slug}`}
                className="hover:text-accent"
              >
                {lead.payload.title}
              </Link>
            </h2>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-zinc-400">
              {excerpt(lead)}
            </p>
          </div>
        </article>
      )}
      {posts.length === 0 && (
        <p className="py-12 text-zinc-400">
          No posts found.{" "}
          <Link href="/blog" className="text-accent underline">
            Clear filters
          </Link>
        </p>
      )}
      {rest.map((post) => (
        <article
          key={post._id}
          className="grid gap-2 border-b border-zinc-800 py-7 md:grid-cols-[11rem_1fr_7rem] md:gap-6"
        >
          <p className="text-sm text-zinc-500">
            {formatPostDate(post.payload.published_at || post.created_at)}
          </p>
          <div>
            <h2 className="font-serif text-2xl text-zinc-100">
              <Link
                href={`/blog/${post.payload.slug}`}
                className="hover:text-accent"
              >
                {post.payload.title}
              </Link>
            </h2>
            <p className="mt-2 text-zinc-400">{excerpt(post)}</p>
          </div>
          <p className="text-sm text-zinc-500">
            {post.payload.estimated_reading_time ||
              estimateReadingTime(post.payload.content)}{" "}
            min read
          </p>
        </article>
      ))}
      {totalPages > 1 && (
        <nav
          aria-label="Archive pages"
          className="mt-8 flex justify-between text-sm text-accent"
        >
          {page > 1 ? (
            <Link href={urlFor(query, tag, page - 1)}>← More recent</Link>
          ) : (
            <span />
          )}
          {page < totalPages && (
            <Link href={urlFor(query, tag, page + 1)}>Older posts →</Link>
          )}
        </nav>
      )}
    </div>
  );
}
