import { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { cn } from "@/lib/utils";
import { collectBlogHeadings } from "./markdown-headings";

export default function MarkdownPreview({
  content,
  className,
  showOutline = false,
}: {
  content: string;
  className?: string;
  showOutline?: boolean;
}) {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype);
  const tree = processor.parse(content);
  const headings = collectBlogHeadings(tree);
  const components: Components = {
    h1: ({ children, ...props }) => <h2 {...props}>{children}</h2>,
    a: ({ href, children, ...props }) => (
      <a
        href={href ? defaultUrlTransform(href) : undefined}
        rel={href?.startsWith("http") ? "noopener noreferrer" : undefined}
        {...props}
      >
        {children}
      </a>
    ),
    img: ({ src, alt, ...props }) => (
      // Markdown images must use the same URL policy as links.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt={alt || ""}
        loading="lazy"
        src={typeof src === "string" ? defaultUrlTransform(src) : undefined}
        {...props}
      />
    ),
    pre: ({ children }) => (
      <pre className="overflow-x-auto rounded-lg border border-zinc-700 bg-zinc-900 p-4">
        {children}
      </pre>
    ),
    table: ({ children }) => (
      <div className="overflow-x-auto">
        <table>{children}</table>
      </div>
    ),
  };
  const rendered = toJsxRuntime(processor.runSync(tree), {
    Fragment,
    jsx,
    jsxs,
    components,
    ignoreInvalidStyle: true,
    passKeys: true,
  });
  const outline = (
    <ol className="space-y-3 text-sm text-zinc-400">
      {headings.map((heading) => (
        <li key={heading.id} className={heading.level === 3 ? "ml-4" : ""}>
          <a className="hover:text-accent" href={`#${heading.id}`}>
            {heading.text}
          </a>
        </li>
      ))}
    </ol>
  );
  return (
    <>
      {showOutline && headings.length >= 2 && (
        <>
          <details className="mb-8 rounded-lg border border-zinc-800 p-4 xl:hidden">
            <summary className="cursor-pointer text-sm text-zinc-300">
              Contents
            </summary>
            <div className="mt-4">{outline}</div>
          </details>
          <aside className="absolute left-full top-0 ml-10 hidden h-full w-48 xl:block">
            <div className="sticky top-24 max-h-[calc(100dvh-8rem)] overflow-auto border-l border-zinc-700 pl-5">
              <p className="mb-4 text-xs uppercase tracking-wider text-zinc-500">
                Contents
              </p>
              {outline}
            </div>
          </aside>
        </>
      )}
      <div
        className={cn(
          "prose prose-lg max-w-none [overflow-wrap:anywhere] prose-headings:font-serif prose-headings:font-medium prose-headings:tracking-tight prose-blockquote:border-accent prose-blockquote:font-serif prose-blockquote:text-2xl prose-a:underline-offset-4 prose-img:rounded-lg [--tw-prose-body:var(--zinc-300)] [--tw-prose-headings:var(--zinc-100)] [--tw-prose-lead:var(--zinc-300)] [--tw-prose-links:var(--accent)] [--tw-prose-bold:var(--zinc-100)] [--tw-prose-counters:var(--zinc-400)] [--tw-prose-bullets:var(--zinc-400)] [--tw-prose-hr:var(--zinc-700)] [--tw-prose-quotes:var(--zinc-200)] [--tw-prose-quote-borders:var(--zinc-700)] [--tw-prose-captions:var(--zinc-400)] [--tw-prose-code:var(--zinc-100)] [--tw-prose-pre-code:var(--zinc-200)] [--tw-prose-pre-bg:var(--zinc-900)] [--tw-prose-th-borders:var(--zinc-700)] [--tw-prose-td-borders:var(--zinc-800)] prose-headings:scroll-mt-28 prose-p:leading-[1.7]",
          className,
        )}
      >
        {rendered}
      </div>
    </>
  );
}
