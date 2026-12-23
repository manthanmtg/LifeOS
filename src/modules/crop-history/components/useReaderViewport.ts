import { useRef, useEffect } from "react";

// Follow the visible viewport when a mobile keyboard covers the layout viewport.
export function useReaderViewport() {
  const viewportStyles = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const syncViewport = () => {
      const style = viewportStyles.current?.style;
      if (!style) return;
      if (viewport.scale !== 1) {
        style.removeProperty("--crop-reader-height");
        style.removeProperty("--crop-reader-top");
        return;
      }
      style.setProperty("--crop-reader-height", `${viewport.height}px`);
      style.setProperty("--crop-reader-top", `${viewport.offsetTop}px`);
    };
    syncViewport();
    viewport.addEventListener("resize", syncViewport);
    viewport.addEventListener("scroll", syncViewport);
    return () => {
      viewport.removeEventListener("resize", syncViewport);
      viewport.removeEventListener("scroll", syncViewport);
    };
  }, []);

  return viewportStyles;
}
