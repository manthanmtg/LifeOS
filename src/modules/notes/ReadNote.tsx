"use client";

import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Root, RootContent } from "mdast";
import { referencePattern, type NoteRecord } from "./model";
import { noteBody } from "./client";
import { cn } from "@/lib/utils";

// Only link prose, leaving code spans, blocks and existing links intact.
function wikiLinks() {
  function visit(nodes: RootContent[]) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      if (
        "children" in node &&
        node.type !== "link" &&
        node.type !== "linkReference"
      ) {
        visit(node.children);
      }
      if (node.type !== "text") continue;
      const parts = node.value.split(referencePattern);
      if (parts.length === 1) continue;
      nodes.splice(
        i,
        1,
        ...parts.map(
          (value, index): RootContent =>
            index % 2 === 0
              ? { type: "text", value }
              : {
                  type: "link",
                  url: "#",
                  data: { hProperties: { "data-note": value.trim() } },
                  children: [{ type: "text", value: "[[" + value + "]]" }],
                },
        ),
      );
    }
  }
  return (tree: Root) => visit(tree.children);
}

export default function ReadNote({
  body,
  resolveLink,
  select,
}: {
  body: string;
  resolveLink: (name: string) => NoteRecord | undefined;
  select: (row: NoteRecord) => void;
}) {
  return (
    <div
      className={cn(
        noteBody,
        "min-h-72 border-t border-zinc-800 px-5 py-4 sm:px-8",
      )}
    >
      {body.trim() ? (
        <Markdown
          remarkPlugins={[remarkGfm, wikiLinks]}
          skipHtml
          components={{
            a({ node, children, ...props }) {
              const name = node?.properties["data-note"];
              if (typeof name !== "string") return <a {...props}>{children}</a>;
              const target = resolveLink(name);
              return target ? (
                <button
                  className="text-accent underline underline-offset-4"
                  aria-label={"Open " + name}
                  onClick={() => select(target)}
                >
                  {children}
                </button>
              ) : (
                <span className="text-zinc-400">{children}</span>
              );
            },
          }}
        >
          {body}
        </Markdown>
      ) : (
        <p className="text-zinc-500">Empty note</p>
      )}
    </div>
  );
}
