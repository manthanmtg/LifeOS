"use client";
import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { useRef, useState } from "react";
import {
  toExcalidrawElements,
  toExcalidrawAppState,
  toExcalidrawFiles,
  type ExcalidrawApi,
} from "./types";
import type { Scene } from "./library";

export default function Canvas({
  scene,
  readOnly,
  register,
  changed,
}: {
  scene: Scene;
  readOnly: boolean;
  register: (api: ExcalidrawApi) => void;
  changed: () => void;
}) {
  const [theme] = useState<"light" | "dark">(() =>
    document.documentElement.classList.contains("light") ? "light" : "dark",
  );
  const [initialData] = useState(() => ({
    elements: toExcalidrawElements(scene.elements),
    appState: { ...toExcalidrawAppState(scene.app_state), theme },
    files: toExcalidrawFiles(scene.files),
    scrollToContent: readOnly || scene.app_state.scrollX === undefined,
  }));
  const instance = useRef<ExcalidrawApi | null>(null);
  const last = useRef<string | null>(null);
  return (
    <Excalidraw
      initialData={initialData}
      theme={theme}
      viewModeEnabled={readOnly}
      excalidrawAPI={(api) => {
        instance.current = api;
      }}
      onChange={(elements, state, files) => {
        if (state.isLoading || !instance.current) return;
        const api = instance.current;
        if (last.current === null) {
          register(api);
          if (
            elements.length &&
            (readOnly ||
              scene.app_state.scrollX === undefined ||
              state.width < 740)
          )
            requestAnimationFrame(() =>
              api.scrollToContent(undefined, {
                fitToViewport: true,
                viewportZoomFactor: 0.82,
                maxZoom: 1,
              }),
            );
          if (readOnly) {
            last.current = "view";
            return;
          }
        }
        if (readOnly) return;
        // Opening a board and moving the pointer must not change dashboard recency.
        const version = [
          state.viewBackgroundColor,
          state.gridModeEnabled,
          state.gridSize,
          ...Object.keys(files),
          ...elements
            .filter((e) => !e.isDeleted)
            .map((e) => e.id + ":" + e.version + ":" + e.versionNonce),
        ].join("|");
        if (last.current !== null && last.current !== version) changed();
        last.current = version;
      }}
    />
  );
}
