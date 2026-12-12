import { describe, expect, it } from "vitest";
import { blogHeadings } from "../markdown-headings";

describe("Blog Markdown outline", () => {
  it("keeps stable duplicate and non-Latin heading anchors and ignores code", () => {
    expect(
      blogHeadings(
        "# Intro\n\n## Intro\n\n## नमस्ते\n\n```\n## ignored\n```\n\n### Intro",
      ),
    ).toEqual([
      { id: "intro", text: "Intro", level: 2 },
      { id: "intro-2", text: "Intro", level: 2 },
      { id: "section-3", text: "नमस्ते", level: 2 },
      { id: "intro-3", text: "Intro", level: 3 },
    ]);
  });
});

it("renders unique anchors and demotes Markdown H1s", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  const { default: MarkdownPreview } = await import("../MarkdownPreview");
  const html = renderToStaticMarkup(
    createElement(MarkdownPreview, {
      content: "# Intro\n\n## Intro\n\n## नमस्ते",
    }),
  );
  expect(html).toContain('<h2 id="intro">');
  expect(html).toContain('<h2 id="intro-2">');
  expect(html).toContain('<h2 id="section-3">');
  expect(html).not.toContain("<h1");
});
