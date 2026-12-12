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

  it("avoids collisions between generated suffixes and literal headings", () => {
    const headings = blogHeadings(
      "## Intro\n\n## Intro\n\n## Intro 2\n\n## Intro\n\n## नमस्ते\n\n## Section 5",
    );
    expect(headings.map(({ id }) => id)).toEqual([
      "intro",
      "intro-2",
      "intro-2-2",
      "intro-3",
      "section-5",
      "section-5-2",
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

it("uses the same anchors for the outline and keeps unsafe Markdown inert", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  const { default: MarkdownPreview } = await import("../MarkdownPreview");
  const html = renderToStaticMarkup(
    createElement(MarkdownPreview, {
      content:
        "## Intro\n\n## Intro\n\n[bad](javascript:alert(1))\n\n<script>alert(1)</script>",
      showOutline: true,
    }),
  );
  expect(html).toContain('href="#intro-2"');
  expect(html).toContain('id="intro-2"');
  expect(html).not.toContain('href="javascript:');
  expect(html).not.toContain("<script>");
});
