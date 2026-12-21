export interface DeckItem {
  _id: string;
  created_at: string;
  updated_at?: string;
  is_public: boolean;
  payload: {
    title: string;
    description?: string;
    format: (typeof FORMATS)[number];
    visibility: "public" | "private" | "link_only";
    tags: string[];
    author?: string;
    topic?: string;
    folder?: string;
    deck_url?: string;
    file_name?: string;
    file_size?: number;
    thumbnail_url?: string;
    embed_enabled: boolean;
  };
}

export const LINK_FORMATS = [
  "html",
  "pdf",
  "pptx",
  "google_slides",
  "reveal_js",
  "url",
] as const;
export const FORMATS = ["marp", ...LINK_FORMATS] as const;
export const VISIBILITIES = ["public", "private", "link_only"] as const;

export const FORMAT_LABELS: Record<string, string> = {
  marp: "Marp",
  html: "HTML",
  pdf: "PDF",
  pptx: "PowerPoint",
  google_slides: "Google Slides",
  reveal_js: "Reveal.js",
  url: "URL",
};

export const VISIBILITY_LABELS: Record<string, string> = {
  public: "Public",
  private: "Private",
  link_only: "Link Only",
};
