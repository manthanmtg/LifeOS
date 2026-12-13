import type { ReactElement } from "react";
import type { Section, Content } from "./content";
export type Settings = Record<string, string>;
export interface Selection {
  id: string;
  version: number;
  settings: Settings;
  order: Section[];
}
export interface StudioState {
  revision: number;
  published: Selection;
  draft: Selection;
  saved: Record<string, Selection>;
  history: { at: string; selection: Selection }[];
}
export interface Manifest {
  id: string;
  name: string;
  version: number;
  engine: 1;
  thumbnail: string;
  description: string;
  traits: string[];
  controls: Record<string, string[]> & { appearance: ("light" | "dark")[] };
  defaults: Settings;
}
export interface ThemeProps {
  data: Content;
  settings: Settings;
}
export type Layout = (props: ThemeProps) => ReactElement;
export interface Theme extends Manifest {
  load: () => Promise<{ default: Layout }>;
}
export function defineTheme(
  meta: Omit<Theme, "defaults" | "thumbnail">,
): Theme {
  return {
    ...meta,
    thumbnail: `/portfolio/${meta.id}.jpg`,
    defaults: Object.fromEntries(
      Object.entries(meta.controls).map(([key, options]) => [key, options[0]]),
    ),
  };
}
