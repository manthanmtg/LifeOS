import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeckSchema } from "@/lib/schemas";
import { DeckForm } from "../DeckForm";
import { SlideViewer } from "../Viewer";
import { embedMarkup } from "../library";
import { renderMarp } from "../marp-render";
import { marpDocument, slideSize } from "../marp-document";
import { readMarkdown } from "../marp-source";
import type { DeckItem } from "../types";

vi.unmock("framer-motion");

const markdown = [
  "---",
  "marp: true",
  "theme: gaia",
  "size: 4:3",
  "paginate: true",
  "---",
  "# 世界",
  "<!-- first note -->",
  "```txt",
  "---",
  "```",
  "",
  "---",
  "",
  "# Next",
  "$x^2$",
  "<script>alert(1)</script>",
].join("\n");
const deck: DeckItem = {
  _id: "marp",
  created_at: "2026-12-21",
  is_public: true,
  payload: {
    format: "marp",
    title: "Talk",
    visibility: "public",
    tags: [],
    embed_enabled: true,
    deck_url:
      "data:text/markdown;base64," + Buffer.from(markdown).toString("base64"),
  },
};

afterEach(() => vi.unstubAllGlobals());

describe("Marp", () => {
  it("requires valid, non-blank inline UTF-8 Markdown", () => {
    expect(DeckSchema.safeParse(deck.payload).success).toBe(true);
    expect(readMarkdown(deck.payload.deck_url)).toBe(markdown);
    for (const deck_url of [
      undefined,
      "https://example.org/test.md",
      "data:text/markdown;base64,!!!!",
      "data:text/markdown;base64,/w==",
      "data:text/plain;base64,IA==",
      "data:text/html;base64,SGk=",
    ]) {
      expect(DeckSchema.safeParse({ ...deck.payload, deck_url }).success).toBe(
        false,
      );
    }
  });
  it("renders Marp directives, boundaries, math and notes without running authored HTML", () => {
    const result = renderMarp(markdown);
    expect(result.lines).toEqual([0, 12]);
    expect(result.html).toHaveLength(2);
    expect(result.comments[0]).toEqual(["first note"]);
    expect(result.html[0]).toContain('data-theme="gaia"');
    expect(result.html[0]).toContain('data-marpit-pagination-total="2"');
    const { width, height } = slideSize(result.html[0]);
    expect(width / height).toBeCloseTo(4 / 3);
    expect(result.html[1]).toContain("MathJax");
    const html = marpDocument(result);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("first note");
    expect(html).toContain("default-src 'none'");
    expect(embedMarkup({ ...deck, is_public: false }, result)).toBeUndefined();
    expect(embedMarkup(deck)).toBeUndefined();
    const embed = embedMarkup(deck, result)!;
    expect(embed).toContain('sandbox=""');
    expect(embed).toContain(encodeURIComponent(html));
  });
  it("imports Markdown into the source editor and persists edits as Markdown", async () => {
    mockRenderer();
    const onSaved = vi.fn();
    const request = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { _id: "saved" } }),
    });
    vi.stubGlobal("fetch", request);
    render(
      <DeckForm
        editingDeck={null}
        folders={[]}
        onCancel={vi.fn()}
        onSaved={onSaved}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Upload file/i }));
    fireEvent.change(screen.getByLabelText("Choose deck file"), {
      target: { files: [new File([markdown], "Talk.MD")] },
    });
    const editor = await screen.findByLabelText("Marp Markdown");
    expect(editor).toHaveValue(markdown);
    const updated = markdown + "\nMore 🚀";
    fireEvent.change(editor, { target: { value: updated } });
    const save = screen.getByRole("button", { name: "Create deck" });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const { payload } = JSON.parse(request.mock.calls[0][1].body);
    expect(payload).toMatchObject({
      format: "marp",
      file_name: "Talk.MD",
      file_size: Buffer.byteLength(updated),
      title: "Talk",
    });
    expect(readMarkdown(payload.deck_url)).toBe(updated);
  });
  it("navigates slides independently of decks and keeps notes controls off the public viewer", async () => {
    mockRenderer();
    render(
      <SlideViewer
        publicOnly
        decks={[
          deck,
          { ...deck, _id: "two", payload: { ...deck.payload, title: "Other" } },
        ]}
        startIndex={0}
        onClose={vi.fn()}
      />,
    );
    const frame = await screen.findByTitle("Talk");
    expect(frame).toHaveAttribute("sandbox", "");
    expect(frame.getAttribute("srcdoc")).toContain("世界");
    expect(screen.queryByLabelText("Speaker notes")).toBeNull();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(frame.getAttribute("srcdoc")).toContain(">Next<");
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByLabelText("Next slide")).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Next deck"));
    expect(await screen.findByTitle("Other")).toBeInTheDocument();
  });
});

function mockRenderer() {
  vi.stubGlobal(
    "Worker",
    class {
      onmessage?: (event: MessageEvent) => void;
      postMessage({ source, id }: { source: string; id: number }) {
        this.onmessage?.(
          new MessageEvent("message", {
            data: { id, deck: renderMarp(source) },
          }),
        );
      }
      terminate() {}
    },
  );
}
