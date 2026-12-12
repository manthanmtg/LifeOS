/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import MarkdownPreview from "./MarkdownPreview";
import { blogHeadings } from "./markdown-headings";
import { estimateReadingTime, formatPostDate } from "./utils";
import type { BlogPost } from "./types";

export default function PostReader({
  post,
  relatedPosts,
}: {
  post: BlogPost;
  relatedPosts: BlogPost[];
}) {
  const headings = blogHeadings(post.payload.content);
  const outline = (
    <ol className="space-y-2 text-sm text-zinc-400">
      {headings.map((heading) => (
        <li key={heading.id} className={heading.level === 3 ? "ml-4" : ""}>
          <a className="hover:text-accent" href={`#${heading.id}`}>
            {heading.text}
          </a>
        </li>
      ))}
    </ol>
  );
  const cover = post.payload.cover_image_url;
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-12 sm:px-8">
      <Link href="/blog" className="text-sm text-accent">
        ← All writing
      </Link>
      <header className="mx-auto mt-10 max-w-[66ch]">
        <h1 className="font-serif text-4xl leading-[1.08] text-zinc-100 sm:text-6xl">
          {post.payload.title}
        </h1>
        <p className="mt-5 text-sm text-zinc-500">
          {formatPostDate(post.payload.published_at || post.created_at)} ·{" "}
          {post.payload.estimated_reading_time ||
            estimateReadingTime(post.payload.content)}{" "}
          min read
        </p>
        {(post.payload.excerpt || post.payload.seo_description) && (
          <p className="mt-6 text-xl leading-8 text-zinc-400">
            {post.payload.excerpt || post.payload.seo_description}
          </p>
        )}
      </header>
      {cover && /^https?:\/\//i.test(cover) && (
        <div className="mx-auto mt-10 max-w-4xl">
          <img
            src={cover}
            alt={post.payload.cover_image_alt || ""}
            className="aspect-[5/3] w-full rounded-lg bg-zinc-900 object-cover"
          />
        </div>
      )}
      <div className="relative mx-auto mt-12 max-w-[66ch]">
        {headings.length >= 2 && (
          <details className="mb-8 min-[1100px]:hidden">
            <summary className="cursor-pointer text-sm text-zinc-300">
              Contents
            </summary>
            <div className="mt-4">{outline}</div>
          </details>
        )}
        {headings.length >= 2 && (
          <aside className="absolute left-full top-0 ml-16 hidden h-full w-48 min-[1100px]:block">
            <div className="sticky top-24">
              <p className="mb-4 text-xs uppercase tracking-wider text-zinc-500">
                Contents
              </p>
              {outline}
            </div>
          </aside>
        )}
        <article className="text-lg leading-[1.7]">
          <MarkdownPreview content={post.payload.content} />
        </article>
        {relatedPosts.length > 0 && (
          <section className="mt-16 border-t border-zinc-800 pt-8">
            <h2 className="font-serif text-3xl text-zinc-100">
              Related reading
            </h2>
            <ul className="mt-5 space-y-3">
              {relatedPosts.map((item) => (
                <li key={item._id}>
                  <Link
                    className="text-zinc-300 hover:text-accent"
                    href={`/blog/${item.payload.slug}`}
                  >
                    {item.payload.title} →
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
