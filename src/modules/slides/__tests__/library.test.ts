import { describe, expect, it } from "vitest";
import { embedMarkup, filterDecks, initialFilters } from "../library";
import type { DeckItem } from "../types";

const upload: DeckItem = {
  _id: "upload",
  is_public: false,
  created_at: "2026-01-01",
  updated_at: "2026-12-01",
  payload: {
    title: "Report",
    visibility: "link_only",
    format: "html",
    tags: ["planning"],
    folder: "Work",
    file_name: "review.html",
    deck_url: "data:text/html;base64,SGk=",
    embed_enabled: true,
  },
};
const link: DeckItem = {
  _id: "link",
  is_public: true,
  created_at: "2026-05-01",
  payload: {
    title: 'A "brief"',
    visibility: "public",
    format: "url",
    tags: [],
    deck_url: "https://example.org/?x=1&y=2",
    embed_enabled: true,
  },
};

describe("slide library", () => {
  it("combines visibility, format and folder with filename and tag search", () => {
    const filters = {
      ...initialFilters,
      access: "link_only",
      format: "html",
      folder: "Work",
    };
    for (const query of ["REVIEW.html", " planning ", "work"]) {
      expect(filterDecks([link, upload], { ...filters, query })).toEqual([
        upload,
      ]);
    }
    expect(
      filterDecks([link, upload], { ...filters, access: "private" }),
    ).toEqual([]);
  });
  it("sorts without mutating the library and falls back to creation date", () => {
    const decks = [link, upload];
    expect(filterDecks(decks, initialFilters)).toEqual([upload, link]);
    for (const sort of ["created", "title"])
      expect(filterDecks(decks, { ...initialFilters, sort })).toEqual([
        link,
        upload,
      ]);
    expect(decks[0]).toBe(link);
  });
  it("limits embed code to supported and explicitly enabled public decks", () => {
    expect(embedMarkup(upload)).toBeUndefined();
    expect(
      embedMarkup({
        ...link,
        payload: { ...link.payload, embed_enabled: false },
      }),
    ).toBeUndefined();
    expect(
      embedMarkup({
        ...upload,
        is_public: true,
        payload: { ...upload.payload, format: "pptx" },
      }),
    ).toBeUndefined();
    expect(embedMarkup({ ...upload, is_public: true })).toContain(
      'sandbox="allow-scripts"',
    );
    expect(embedMarkup(link)).toContain('title="A &quot;brief&quot;"');
    expect(embedMarkup(link)).toContain("x=1&amp;y=2");
  });
});
