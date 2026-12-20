import type { ContentDoc, SortOption } from "./utils";

export type Details = Pick<
  ContentDoc["payload"],
  "name" | "tags" | "description" | "color_label"
>;
export type Scene = Pick<
  ContentDoc["payload"],
  "elements" | "files" | "app_state"
>;
export type Board = Omit<ContentDoc, "payload"> & {
  payload: Details & { is_favorite: boolean };
  preview: Record<string, unknown>[];
  count: number;
  background?: unknown;
};
export type Changes = {
  is_public?: boolean;
  payload?: Partial<Board["payload"]>;
};
const maxShapes = 96;
// Keep binary attachments and editor state out of both galleries.
const elements = {
  $cond: [{ $isArray: "$payload.elements" }, "$payload.elements", []],
};
export const boardProjection = {
  module_type: 1,
  created_at: 1,
  updated_at: 1,
  is_public: 1,
  "payload.name": 1,
  "payload.description": 1,
  "payload.tags": 1,
  "payload.color_label": 1,
  "payload.is_favorite": 1,
  background: "$payload.app_state.viewBackgroundColor",
  count: { $size: elements },
  preview: { $slice: [elements, maxShapes] },
};

function miniature(items: unknown[]) {
  return items.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const shape = item as Record<string, unknown>;
    if (shape.isDeleted) return [];
    const {
      type,
      x,
      y,
      width,
      height,
      backgroundColor,
      strokeColor,
      angle,
      points,
      text,
      fontSize,
    } = shape;
    const step = Array.isArray(points) ? Math.ceil(points.length / 100) : 1;
    return [
      {
        type,
        x,
        y,
        width,
        height,
        angle,
        backgroundColor,
        strokeColor,
        fontSize,
        text: typeof text === "string" ? text.slice(0, 120) : undefined,
        points: Array.isArray(points)
          ? points.filter((_, i) => i % step === 0 || i === points.length - 1)
          : undefined,
      },
    ];
  });
}
export function compactBoard(row: Board): Board {
  return { ...row, preview: miniature(row.preview ?? []) };
}
export function summary({ payload, ...rest }: ContentDoc): Board {
  const {
    elements,
    app_state,
    name,
    description,
    tags,
    color_label,
    is_favorite,
  } = payload;
  return compactBoard({
    ...rest,
    payload: { name, description, tags, color_label, is_favorite },
    background: app_state.viewBackgroundColor,
    count: elements.length,
    preview: elements.slice(0, maxShapes),
  });
}
export const defaults = {
  query: "",
  tag: "",
  visibility: "all",
  favorites: false,
  sort: "updated" as SortOption,
};
export function filterBoards(rows: Board[], filters: typeof defaults) {
  const { tag, visibility, favorites, sort } = filters;
  const query = filters.query.trim().toLowerCase();
  return rows
    .filter(
      ({ payload: p, is_public }) =>
        (!favorites || p.is_favorite) &&
        (!tag || p.tags.includes(tag)) &&
        (visibility === "all" || is_public === (visibility === "public")) &&
        (!query ||
          [p.name, p.description, ...p.tags].some((s) =>
            s?.toLowerCase().includes(query),
          )),
    )
    .sort((a, b) => {
      if (sort === "name")
        return a.payload.name.localeCompare(b.payload.name, undefined, {
          numeric: true,
        });
      if (
        sort === "favorites" &&
        a.payload.is_favorite !== b.payload.is_favorite
      )
        return a.payload.is_favorite ? -1 : 1;
      const key = sort === "created" ? "created_at" : "updated_at";
      return Date.parse(b[key]) - Date.parse(a[key]);
    });
}
export function parseTags(input: string) {
  const tags = input
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return [...new Set(tags)];
}
