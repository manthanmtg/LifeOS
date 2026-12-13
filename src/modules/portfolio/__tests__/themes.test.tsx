import { existsSync, readdirSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";
import { themes, fallback } from "../engine/registry";
import { sections, normalize } from "../engine/content";
import {
  initial,
  readStudio,
  resolve,
  changeSchema,
  selectionSchema,
  updateStudio,
} from "../engine/state";
import { renderTheme } from "../engine/render";
import { demo } from "../studio/demo";

it("registers each installed directory exactly once", () => {
  const folders = readdirSync("src/modules/portfolio/themes", {
    withFileTypes: true,
  })
    .filter((e) => e.isDirectory() && !e.name.startsWith("_"))
    .map((e) => e.name);
  expect(themes.map((t) => t.id).sort()).toEqual(folders.sort());
  expect(themes.length).toBeGreaterThanOrEqual(6);
  expect(fallback.id).toBe("signature");
});
describe.each(themes)("$id", (theme) => {
  it("has a complete manifest and strictly validated defaults", () => {
    expect(theme.id).toMatch(/^[a-z][a-z0-9-]*$/);
    expect(theme.engine).toBe(1);
    expect(theme.version).toBeGreaterThan(0);
    expect(theme.name && theme.description && theme.traits.length).toBeTruthy();
    expect(existsSync("public" + theme.thumbnail)).toBe(true);
    expect(existsSync("public/portfolio/" + theme.id + ".css")).toBe(true);
    expect(theme.controls.appearance.length).toBeGreaterThan(0);
    expect(selectionSchema.safeParse(initial(theme)).success).toBe(true);
    for (const [key, options] of Object.entries(theme.controls)) {
      expect(options[0]).toBeTruthy();
      expect(theme.defaults[key]).toBe(options[0]);
      for (const value of options)
        expect(
          selectionSchema.safeParse({
            ...initial(theme),
            settings: { ...theme.defaults, [key]: value },
          }).success,
        ).toBe(true);
    }
    expect(
      selectionSchema.safeParse({
        ...initial(theme),
        settings: { ...theme.defaults, css: "*{}" },
      }).success,
    ).toBe(false);
  });
  it("renders a minimal portfolio with no empty sections, photo, contact or résumé", async () => {
    const data = normalize(
      {
        hero_title: "A title",
        social_links: [],
        skills: [],
        available_for_hire: false,
      },
      sections,
    );
    const html = renderToStaticMarkup(await renderTheme(data, initial(theme)));
    expect(html).toContain('data-portfolio="' + theme.id + '"');
    expect(html).toContain("A title");
    expect(html).not.toMatch(/<section|<nav|href="\/resume"/);
  });
  it.each(theme.controls.appearance)(
    "renders all content in %s with reversed sections",
    async (appearance) => {
      const data = normalize(
        {
          ...demo,
          photo: "https://example.org/me.jpg",
          projects: [
            {
              ...demo.projects![0],
              image: "https://example.org/work.png",
              alt: "Work sample",
            },
          ],
        },
        sections,
        true,
      );
      const order = [...sections].reverse();
      const html = renderToStaticMarkup(
        await renderTheme(data, {
          ...initial(theme),
          order,
          settings: { ...theme.defaults, appearance },
        }),
      );
      expect(html).toContain('data-portfolio="' + theme.id + '"');
      expect(html).toContain('data-mode="' + appearance + '"');
      expect(
        Array.from(html.matchAll(/<section id="(\w+)"/g), (m) => m[1]),
      ).toEqual(order);
      for (const value of [
        demo.hero_title,
        "me.jpg",
        "Work sample",
        "Drawing together",
        "Principal engineer",
        "TypeScript",
        "2.4M",
        "/resume",
        "mailto:alex",
        "<strong>design and engineering</strong>",
      ])
        expect(html).toContain(value);
    },
  );
  it("renders long text and collections while respecting hidden sections", async () => {
    const data = normalize(
      {
        ...demo,
        bio: "x".repeat(990),
        projects: Array.from({ length: 35 }, (_, i) => ({
          title: "Work " + i,
          summary: "Test",
        })),
        skills: Array.from({ length: 100 }, (_, i) => "Skill " + i),
      },
      sections,
    );
    const html = renderToStaticMarkup(
      await renderTheme(data, {
        ...initial(theme),
        order: ["about", "projects", "skills"],
      }),
    );
    expect(html).toContain("x".repeat(990));
    expect(html).toContain("Work 34");
    expect(html).toContain("Skill 99");
    expect(html).not.toMatch(
      /mailto:alex|id="experience"|href="#contact"|\/resume/,
    );
  });
});
it("keeps active settings immutable through switches and publication", () => {
  const start = readStudio(null);
  const first = {
    ...initial(),
    settings: { ...fallback.defaults, motion: "off" },
  };
  const draft = updateStudio(start, {
    action: "save",
    selection: first,
    revision: 0,
  });
  expect(draft.published).toEqual(initial());
  const live = updateStudio(draft, { action: "publish", revision: 1 });
  const next = updateStudio(live, {
    action: "save",
    selection: initial(themes[1]),
    revision: 2,
  });
  expect(next.published).toEqual(first);
  expect(next.history[0].selection).toEqual(first);
  expect(readStudio(JSON.parse(JSON.stringify(next))).saved.signature).toEqual(
    first,
  );
});
it("rejects unknown IDs, demo data, invalid controls and duplicate sections", () => {
  for (const value of [
    { id: "constructor" },
    { id: "../foo" },
    { version: 0 },
    { settings: {} },
    { settings: { ...fallback.defaults, motion: "fast" } },
    { demo: true },
    { order: ["about", "about"] },
  ]) {
    const invalid = { ...initial(), ...value };
    expect(
      changeSchema.safeParse({
        action: "save",
        selection: invalid,
        revision: 0,
      }).success,
    ).toBe(false);
    expect(resolve(invalid)).toEqual(initial());
  }
  expect(
    resolve({ ...initial(), id: "removed", order: ["skills"] }).order,
  ).toEqual(["skills"]);
  expect(
    changeSchema.safeParse({
      action: "publish",
      revision: 0,
      selection: initial(),
    }).success,
  ).toBe(false);
});
it("falls back to Signature on a layout failure", async () => {
  const theme = themes.find((t) => t !== fallback)!;
  const spy = vi.spyOn(theme, "load").mockResolvedValueOnce({
    default: () => {
      throw Error("failure");
    },
  });
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const html = renderToStaticMarkup(
      await renderTheme(normalize(demo, sections), initial(theme)),
    );
    expect(html).toContain('data-portfolio="signature"');
  } finally {
    spy.mockRestore();
    error.mockRestore();
  }
});
it("filters unsafe links and incomplete media before rendering", () => {
  const model = normalize(
    {
      ...demo,
      photo: "javascript:void(0)",
      social_links: [{ platform: "bad", url: "javascript:void(0)" }],
    },
    sections,
  );
  expect(model.photo).toBeUndefined();
  expect(model.order).not.toContain("contact");
});
