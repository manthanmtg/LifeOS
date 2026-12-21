import type { MarpDeck } from "./marp-render";

export function slideSize(svg: string) {
  const box = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  return { width: Number(box?.[1]) || 1280, height: Number(box?.[2]) || 720 };
}

// Share the same script-free document across preview, presentation, export and embed.
// Keep Marp's print rules intact. For a full deck, scroll by one viewport per slide.
export function marpDocument(deck: MarpDeck, page?: number) {
  const slides = page === undefined ? deck.html.join("") : deck.html[page];
  const size =
    page === undefined
      ? "width:100%; height:100vh;"
      : `width:${slideSize(slides).width}px; height:auto;`;
  const css = deck.css.replace(/<\/style/gi, "<\\/style");
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' https://fonts.bunny.net; img-src https: data:; font-src https: data:; base-uri 'none'; form-action 'none'">
<style>${css}
body { margin:0 }
@media screen {
  html { scroll-snap-type:y mandatory }
  div.marpit > svg[data-marpit-svg] { display:block; ${size} scroll-snap-align:start; scroll-snap-stop:always }
}
</style></head><body><div class="marpit">${slides}</div></body></html>`;
}
