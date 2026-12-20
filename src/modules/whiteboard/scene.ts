import type { ExcalidrawApi } from "./types";
import type { Scene } from "./library";

const keys = [
  "viewBackgroundColor",
  "currentItemStrokeColor",
  "currentItemBackgroundColor",
  "currentItemFillStyle",
  "currentItemStrokeWidth",
  "currentItemStrokeStyle",
  "currentItemRoughness",
  "currentItemOpacity",
  "currentItemFontFamily",
  "currentItemFontSize",
  "currentItemTextAlign",
  "currentItemStartArrowhead",
  "currentItemEndArrowhead",
  "currentItemRoundness",
  "gridSize",
  "gridStep",
  "gridModeEnabled",
  "zenModeEnabled",
  "viewModeEnabled",
  "scrollX",
  "scrollY",
  "zoom",
  "objectsSnapModeEnabled",
] as const;

export function capture(api: ExcalidrawApi): Scene {
  const state = api.getAppState();
  const app_state = Object.fromEntries(
    keys.filter((k) => k in state).map((k) => [k, state[k]]),
  );
  // Keep image data with the scene. Never replace it with an empty object on a read error.
  const files = api.getFiles();
  if (!files) throw new Error("Could not read files");
  return {
    elements: api
      .getSceneElements()
      .filter((el) => !el.isDeleted) as unknown as Scene["elements"],
    app_state,
    files,
  };
}
export type SaveStatus = "saved" | "dirty" | "saving" | "failed";
// A single writer for manual save, autosave and exit. Coalesce edits made during a write.
export function sceneWriter(
  write: () => Promise<void>,
  report: (value: SaveStatus) => void,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<boolean> | null = null;
  let dirty = false;
  async function drain() {
    try {
      while (dirty) {
        dirty = false;
        report("saving");
        await write();
      }
      report("saved");
      return true;
    } catch {
      dirty = true;
      report("failed");
      return false;
    }
  }
  function flush(force = false) {
    clearTimeout(timer);
    if (force && !saving) dirty = true;
    if (!saving && dirty)
      saving = drain().finally(() => {
        saving = null;
      });
    return saving ?? Promise.resolve(true);
  }
  return {
    flush,
    pending: () => dirty || !!saving,
    changed() {
      dirty = true;
      if (saving) return;
      report("dirty");
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), 1800);
    },
  };
}
