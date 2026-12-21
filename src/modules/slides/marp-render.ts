import { Marp } from "@marp-team/marp-core";

export function renderMarp(markdown: string) {
  const engine = new Marp({ html: false, script: false });
  // Use parser boundaries so fenced code, front matter and headingDivider
  // behave exactly like the rendered slides.
  const lines: number[] = [];
  engine.markdown.core.ruler.push(
    "slide_lines",
    ({ tokens }: { tokens: { type: string; map?: number[] }[] }) => {
      for (const token of tokens)
        if (token.type === "marpit_slide_open") lines.push(token.map?.[0] ?? 0);
    },
  );
  const { html, css, comments } = engine.render(markdown, {
    htmlAsArray: true,
  });
  if (!html.length) throw new Error("No slides");
  return { html, css, comments, lines };
}

export type MarpDeck = ReturnType<typeof renderMarp>;
