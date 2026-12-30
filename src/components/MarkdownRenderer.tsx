"use client";

import { memo } from "react";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface Props {
  content: string;
  className?: string;
}

const REMARK_PLUGINS = [remarkGfm];
const MARKDOWN_COMPONENTS: Components = {
  table({ className, ...props }) {
    return (
      <div
        role="region"
        aria-label="Scrollable table"
        tabIndex={0}
        className="w-full overflow-x-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <table className={cn("min-w-max", className)} {...props} />
      </div>
    );
  },
};

export default memo(function MarkdownRenderer({ content, className }: Props) {
  return (
    <div
      className={cn(
        "prose prose-invert prose-sm max-w-none break-words sm:break-normal",
        "prose-headings:text-zinc-50 prose-headings:font-bold",
        "prose-p:text-zinc-300 prose-p:leading-relaxed",
        "prose-strong:text-zinc-50 prose-strong:font-semibold",
        "prose-code:text-accent prose-code:bg-zinc-800 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:font-mono prose-code:before:content-none prose-code:after:content-none",
        "prose-a:text-accent prose-a:no-underline hover:prose-a:underline",
        "prose-ul:list-disc prose-ol:list-decimal",
        "prose-li:text-zinc-300",
        className,
      )}
    >
      <ReactMarkdown
        components={MARKDOWN_COMPONENTS}
        remarkPlugins={REMARK_PLUGINS}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
