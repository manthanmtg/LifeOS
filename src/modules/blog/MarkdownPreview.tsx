import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { blogHeadings } from "./markdown-headings";

export default function MarkdownPreview({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const headings = blogHeadings(content);
  let index = 0;
  const components: Components = {
    h1: ({ children }) => <h2 id={headings[index++]?.id}>{children}</h2>,
    h2: ({ children }) => <h2 id={headings[index++]?.id}>{children}</h2>,
    h3: ({ children }) => <h3 id={headings[index++]?.id}>{children}</h3>,
    a: ({ href, children, ...props }) => (
      <a
        href={href}
        rel={href?.startsWith("http") ? "noopener noreferrer" : undefined}
        {...props}
      >
        {children}
      </a>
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
  return (
    <div
      className={cn(
        "prose prose-invert max-w-none prose-headings:scroll-mt-28 prose-headings:text-zinc-100 prose-p:text-zinc-300 prose-p:leading-[1.7] prose-a:text-accent prose-strong:text-zinc-100",
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
