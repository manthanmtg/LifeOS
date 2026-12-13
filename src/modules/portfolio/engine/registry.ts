import signature from "../themes/signature";
import obsidian from "../themes/obsidian";
import bento from "../themes/bento";
import editorial from "../themes/editorial";
import architect from "../themes/architect";
import horizon from "../themes/horizon";

export const themes = [
  signature,
  obsidian,
  bento,
  editorial,
  architect,
  horizon,
];
export const fallback = signature;
export function installed(id: string) {
  return themes.find((t) => t.id === id && t.engine === 1);
}
