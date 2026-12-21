"use client";
import { useEffect, useRef, useState } from "react";
import type { MarpDeck } from "./marp-render";
import { markdownLimit } from "./marp-source";

type Result = { deck?: MarpDeck; error?: string };
export function useMarp(source: string): Result & { pending?: boolean } {
  const worker = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const [result, setResult] = useState<Result & { source: string }>();
  const invalid = !source.trim()
    ? "Write some Markdown to preview your deck."
    : source.includes("\0") || new Blob([source]).size > markdownLimit
      ? "Use UTF-8 Markdown up to 10 MB."
      : "";

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  useEffect(() => {
    if (invalid) return;
    const id = ++sequence.current;
    let deadline: number;
    const failed = () => {
      window.clearTimeout(deadline);
      worker.current?.terminate();
      worker.current = null;
      setResult({
        source,
        error:
          "Marp couldn’t start or took too long. Try a smaller deck or reload.",
      });
    };
    const timer = window.setTimeout(() => {
      try {
        const renderer = (worker.current ??= new Worker(
          new URL("./marp.worker.ts", import.meta.url),
        ));
        renderer.onmessage = ({
          data,
        }: MessageEvent<Result & { id: number }>) => {
          if (data.id !== id) return;
          window.clearTimeout(deadline);
          setResult({ source, ...data });
        };
        renderer.onerror = failed;
        deadline = window.setTimeout(failed, 20000);
        renderer.postMessage({ id, source });
      } catch {
        failed();
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(deadline);
      if (worker.current)
        worker.current.onmessage = worker.current.onerror = null;
    };
  }, [source, invalid]);

  if (invalid) return { error: invalid };
  if (result?.source !== source) return { deck: result?.deck, pending: true };
  return { deck: result.deck, error: result.error };
}
