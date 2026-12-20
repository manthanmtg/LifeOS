import Link from "./components/BlogLink";
import { ArrowLeft, ArrowUp, ArrowUpRight } from "lucide-react";
import MarkdownPreview from "./MarkdownPreview";
import CopyPostLink from "./components/CopyPostLink";
import StoryCover from "./components/StoryCover";
import { estimateReadingTime, formatPostDate } from "./utils";
import type { BlogPost } from "./types";

export default function PostReader({
  post,
  relatedPosts,
  author,
}: {
  post: BlogPost;
  relatedPosts: BlogPost[];
  author?: string;
}) {
  const { payload: p } = post;
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-6 [overflow-wrap:anywhere] sm:px-8">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
        <Link
          href="/blog"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-zinc-300 hover:text-accent"
        >
          <ArrowLeft size={16} />
          All writing
        </Link>
        <CopyPostLink />
      </div>
      <header className="mx-auto my-10 max-w-3xl text-center sm:my-14">
        {p.tags.length > 0 && (
          <div className="mb-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-medium text-accent">
            {p.tags.map((tag) => (
              <Link
                key={tag}
                href={`/blog?tag=${encodeURIComponent(tag)}`}
                prefetch={false}
                className="hover:underline"
              >
                {tag}
              </Link>
            ))}
          </div>
        )}
        <h1 className="text-balance font-serif text-[2.65rem] leading-[1.04] tracking-[-0.045em] text-zinc-100 sm:text-6xl lg:text-7xl">
          {p.title}
        </h1>
        {(p.excerpt || p.seo_description) && (
          <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-8 text-zinc-300 sm:text-xl">
            {p.excerpt || p.seo_description}
          </p>
        )}
        <p className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-zinc-400">
          {author && author !== "Life OS" && (
            <>
              <span className="font-medium text-zinc-200">{author}</span>
              <span>·</span>
            </>
          )}
          {formatPostDate(p.published_at || post.created_at)} ·{" "}
          {p.estimated_reading_time || estimateReadingTime(p.content)} min read
        </p>
      </header>
      {p.cover_image_url && /^https?:\/\//i.test(p.cover_image_url) ? (
        <StoryCover
          post={p}
          eager
          className="mx-auto mb-12 aspect-[2/1] w-full max-w-4xl rounded-xl"
        />
      ) : (
        <div className="mx-auto mb-10 h-px w-16 bg-accent" />
      )}
      <article className="relative mx-auto max-w-[40rem]">
        <MarkdownPreview content={p.content} showOutline />
      </article>
      <div className="mx-auto mt-12 flex max-w-[40rem] justify-end border-t border-zinc-800 py-3">
        <a
          href="#top"
          className="flex min-h-11 items-center gap-2 text-sm text-zinc-400 hover:text-accent"
        >
          Back to top <ArrowUp size={15} />
        </a>
      </div>
      {relatedPosts.length > 0 && (
        <section className="mt-12">
          <h2 className="font-serif text-3xl tracking-tight text-zinc-100">
            Related reading
          </h2>
          <ul className="mt-5 grid gap-6 sm:grid-cols-3">
            {relatedPosts.map(({ _id, payload: item, created_at }) => (
              <li key={_id} className="border-t border-zinc-700 pt-4">
                <span className="text-xs text-zinc-400">
                  {formatPostDate(item.published_at || created_at)}
                </span>
                <Link
                  className="mt-2 flex justify-between gap-4 font-serif text-2xl leading-tight tracking-tight text-zinc-100 hover:text-accent"
                  href={`/blog/${item.slug}`}
                >
                  {item.title}
                  <ArrowUpRight size={18} className="mt-1 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
