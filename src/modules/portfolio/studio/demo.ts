import type { PortfolioProfile } from "../engine/content";
export const demo: PortfolioProfile = {
  full_name: "Alex Morgan",
  hero_title: "Engineering for humans.",
  sub_headline:
    "Product engineer and designer crafting digital tools for people who make things.",
  available_for_hire: true,
  bio: "I work at the intersection of **design and engineering**. Over the past decade I’ve built creative tools, led platform teams and helped small studios bring their first products to life.\n\nMy favourite problems start with a conversation and a blank sheet of paper.",
  highlights: [
    { title: "2.4M", summary: "Monthly creators" },
    { title: "38%", summary: "Faster exports" },
    { title: "12", summary: "Open source tools" },
  ],
  projects: [
    {
      title: "Forma Studio",
      summary: "A collaborative canvas for independent type designers.",
      study:
        "### Drawing together\n\nDesigners needed to see every contour at full fidelity, even over a slow connection. We separated presence from document updates and synchronised only the points that changed.\n\n### The result\n\nA smaller editing loop and **38% faster exports** across the entire library.",
      url: "https://example.com",
    },
    {
      title: "Atlas",
      summary:
        "An offline field notebook for scientists mapping coastal change.",
      study:
        "An append-only log keeps observations safe during long stretches without connectivity. A visual merge tool helps teams reconcile overlapping survey areas.",
    },
  ],
  experience: [
    {
      title: "Principal engineer, Forma",
      period: "2022 — Present",
      summary: "Leading the collaborative design platform team.",
    },
    {
      title: "Design engineer, North",
      period: "2018 — 2022",
      summary: "Prototyped and shipped a cross-platform mapping toolkit.",
    },
  ],
  skills: [
    "TypeScript",
    "React",
    "Rust",
    "WebGL",
    "Design systems",
    "PostgreSQL",
    "Figma",
    "WebAssembly",
  ],
  social_links: [
    { platform: "Email", url: "mailto:alex@example.com" },
    { platform: "GitHub", url: "https://example.com" },
    { platform: "LinkedIn", url: "https://example.org" },
  ],
};
