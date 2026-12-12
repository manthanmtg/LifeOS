import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Root, RootContent, Heading, PhrasingContent } from "mdast";
import { headingToId } from "./utils";

function headingText(nodes: PhrasingContent[]): string {
  return nodes
    .map((node) => {
      if ("value" in node && typeof node.value === "string") return node.value;
      if ("alt" in node && typeof node.alt === "string") return node.alt;
      if ("children" in node)
        return headingText(node.children as PhrasingContent[]);
      return "";
    })
    .join("");
}

export function blogHeadings(content: string) {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(content) as Root;
  return collectBlogHeadings(tree);
}

export function collectBlogHeadings(tree: Root) {
  const counts = new Map<string, number>();
  const usedIds = new Set<string>();
  const headings: { id: string; text: string; level: 2 | 3 }[] = [];
  function visit(nodes: RootContent[]) {
    for (const node of nodes) {
      if (node.type === "heading" && node.depth <= 3) {
        const heading = node as Heading;
        const text = headingText(heading.children).trim();
        const base = headingToId(text) || `section-${headings.length + 1}`;
        let count = (counts.get(base) || 0) + 1;
        let id = count === 1 ? base : `${base}-${count}`;
        while (usedIds.has(id)) {
          count += 1;
          id = `${base}-${count}`;
        }
        counts.set(base, count);
        usedIds.add(id);
        heading.data = {
          ...heading.data,
          hProperties: { ...heading.data?.hProperties, id },
        };
        headings.push({
          id,
          text,
          level: heading.depth === 3 ? 3 : 2,
        });
      }
      if ("children" in node && node.type !== "heading")
        visit(node.children as RootContent[]);
    }
  }
  visit(tree.children);
  return headings;
}
