import { z } from "zod";
import type { PublicModuleLink } from "@/lib/public-data";

const web = z.url({ protocol: /^https?$/ }).max(2048);
const title = z.string().trim().min(1).max(160);
const story = z.string().max(20000);
export const additions = {
  photo: web.or(z.literal("")).optional(),
  projects: z
    .array(
      z.object({
        title,
        summary: story,
        alt: z.string().max(240).optional(),
        image: web.or(z.literal("")).optional(),
        url: web.or(z.literal("")).optional(),
        study: story.optional(),
      }),
    )
    .max(100)
    .optional(),
  experience: z
    .array(z.object({ title, period: z.string().max(100), summary: story }))
    .max(100)
    .optional(),
  highlights: z
    .array(z.object({ title, summary: story }))
    .max(50)
    .optional(),
};
export type Extras = z.infer<z.ZodObject<typeof additions>>;
export interface PortfolioProfile extends Extras {
  full_name?: string;
  hero_title: string;
  sub_headline?: string;
  bio?: string;
  skills: string[];
  social_links: { platform: string; url: string }[];
  available_for_hire: boolean;
}
export const labels = {
  about: "About",
  highlights: "Highlights",
  projects: "Projects",
  experience: "Experience",
  skills: "Expertise",
  contact: "Contact",
};
export type Section = keyof typeof labels;
export const sections = Object.keys(labels) as Section[];
export function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
export function link(value: unknown) {
  const url = clean(value);
  return web.safeParse(url).success || /^mailto:[^\s@]+@[^\s@]+$/i.test(url)
    ? url
    : undefined;
}
function rows<T>(value: unknown, schema: z.ZodType<T>) {
  return Array.isArray(value)
    ? value.flatMap((item) => {
        const result = schema.safeParse(item);
        return result.success ? [result.data] : [];
      })
    : [];
}
export function normalize(
  raw: PortfolioProfile,
  order: Section[],
  resume: boolean | "demo" = false,
  modules: PublicModuleLink[] = [],
) {
  const data = {
    name: clean(raw.full_name) || clean(raw.hero_title) || "Portfolio",
    title: clean(raw.hero_title) || clean(raw.full_name) || "Portfolio",
    intro: clean(raw.sub_headline),
    available: raw.available_for_hire === true,
    photo: additions.photo.safeParse(raw.photo).data,
    about: clean(raw.bio),
    skills: Array.isArray(raw.skills)
      ? raw.skills.map(clean).filter(Boolean)
      : [],
    projects: rows(raw.projects, additions.projects.unwrap().element),
    experience: rows(raw.experience, additions.experience.unwrap().element),
    highlights: rows(raw.highlights, additions.highlights.unwrap().element),
    contact: Array.isArray(raw.social_links)
      ? raw.social_links.flatMap((item) => {
          const url = link(item?.url),
            platform = clean(item?.platform);
          return url && platform ? [{ url, platform }] : [];
        })
      : [],
    resume:
      resume === "demo"
        ? "/portfolio-preview?demo=resume"
        : resume
          ? "/resume"
          : null,
    modules: modules.filter((m) => m.slug !== "portfolio"),
  };
  return { ...data, order: order.filter((id) => data[id].length > 0) };
}
export type Content = ReturnType<typeof normalize>;
export function publicationDate(timestamp: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}
