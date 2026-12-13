import { z } from "zod";
import { sections } from "./content";
import type { Manifest, Selection, StudioState } from "./contract";
import { fallback, installed, themes } from "./registry";

export function initial(theme: Manifest = fallback): Selection {
  return {
    id: theme.id,
    version: theme.version,
    settings: { ...theme.defaults },
    order: [...sections],
  };
}
const sectionOrder = z
  .array(z.enum(sections))
  .max(sections.length)
  .refine((ids) => new Set(ids).size === ids.length);
export const selectionSchema = z
  .strictObject({
    id: z.string(),
    version: z.number().int(),
    settings: z.record(z.string(), z.string()),
    order: sectionOrder,
  })
  .refine((value) => {
    const t = installed(value.id);
    return (
      t &&
      value.version === t.version &&
      Object.keys(value.settings).length === Object.keys(t.controls).length &&
      Object.entries(t.controls).every(([key, choices]) =>
        choices.includes(value.settings[key]),
      )
    );
  });
export function resolve(value: unknown) {
  const match = selectionSchema.safeParse(value).data;
  if (match) return match;
  const order = z.object({ order: sectionOrder }).safeParse(value).data?.order;
  return { ...initial(), order: order ?? [...sections] };
}
export function readStudio(raw: Partial<StudioState> | null): StudioState {
  const saved: StudioState["saved"] = {};
  for (const theme of themes) {
    const item = selectionSchema.safeParse(raw?.saved?.[theme.id]).data;
    if (item?.id === theme.id) saved[theme.id] = item;
  }
  const entry = z.object({ at: z.iso.datetime(), selection: selectionSchema });
  const history = Array.isArray(raw?.history)
    ? raw.history
        .flatMap((row) => {
          const match = entry.safeParse(row).data;
          return match ? [match] : [];
        })
        .slice(0, 30)
    : [];
  return {
    revision: z.number().int().nonnegative().safeParse(raw?.revision).data ?? 0,
    draft: resolve(raw?.draft),
    published: resolve(raw?.published),
    saved,
    history: history ?? [],
  };
}
export const changeSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("save"),
    revision: z.number().int().nonnegative(),
    selection: selectionSchema,
  }),
  z.strictObject({
    action: z.literal("publish"),
    revision: z.number().int().nonnegative(),
  }),
]);
export function updateStudio(
  state: StudioState,
  change: z.infer<typeof changeSchema>,
): StudioState {
  const revision = state.revision + 1;
  if (change.action === "save") {
    const draft = change.selection;
    return {
      ...state,
      revision,
      draft,
      saved: { ...state.saved, [draft.id]: draft },
    };
  }
  return {
    ...state,
    revision,
    published: state.draft,
    history: [
      { at: new Date().toISOString(), selection: state.draft },
      ...state.history,
    ].slice(0, 30),
  };
}
