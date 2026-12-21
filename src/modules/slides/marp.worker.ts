import { renderMarp } from "./marp-render";

self.onmessage = ({ data }: MessageEvent<{ id: number; source: string }>) => {
  try {
    self.postMessage({ id: data.id, deck: renderMarp(data.source) });
  } catch {
    self.postMessage({
      id: data.id,
      error:
        "Couldn’t render Marp. Check your front matter, styles and Markdown.",
    });
  }
};
