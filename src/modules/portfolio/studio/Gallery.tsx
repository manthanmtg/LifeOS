"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Layers,
  Sun,
  Moon,
  History,
  Eye,
  SlidersHorizontal,
} from "lucide-react";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { publicationDate } from "../engine/content";
import type { Manifest, Selection, StudioState } from "../engine/contract";
import Preview from "./Preview";
import s from "./studio.module.css";

const endpoint = "/api/portfolio/themes";
export default function Gallery({ hasProfile }: { hasProfile: boolean }) {
  const [state, setState] = useState<StudioState>();
  const [themes, setThemes] = useState<Manifest[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<Selection>();
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const { themes, state } = await res.json();
        setThemes(themes);
        setState(state);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load themes. Reopen Themes to retry.");
      });
    return () => controller.abort();
  }, []);
  if (!state)
    return error ? <p role="alert">{error}</p> : <AdminModuleSkeleton />;
  const { published, draft, saved, history } = state;
  const name = (id: string) => themes.find((theme) => theme.id === id)!.name;
  function choose(theme: Manifest): Selection {
    return {
      id: theme.id,
      version: theme.version,
      settings: saved[theme.id]?.settings ?? theme.defaults,
      order: draft.order,
    };
  }
  const changed = JSON.stringify(draft) !== JSON.stringify(published);
  async function save(selection?: Selection) {
    setError("");
    setSaving(true);
    setFeedback("");
    try {
      const res = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: selection ? "save" : "publish",
          selection,
          revision: state!.revision,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw Error(body.error);
      setState(body.state);
      setPreview(undefined);
      setFeedback(
        selection
          ? "Draft saved. Your live site is unchanged."
          : "Theme published.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save theme.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className={s.studio}>
      <div className={s.bar}>
        <div>
          <span className={s.live}>Published</span>
          <h2>{name(published.id)}</h2>
        </div>
        <ArrowUpRight size={18} aria-hidden />
        <div>
          <span>Draft</span>
          <h2>{name(draft.id)}</h2>
        </div>
        <div className={s.actions}>
          <button onClick={() => setPreview(draft)}>
            <Layers size={16} /> Compare & edit
          </button>
          <button
            className={s.primary}
            disabled={saving || !changed}
            onClick={() => save()}
          >
            Publish theme
          </button>
        </div>
      </div>
      {error && !preview && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <p role="status" className="text-sm text-zinc-300">
        {feedback ||
          "Thumbnails show demo content. Preview with your saved profile before publishing."}
      </p>
      <div className={s.grid}>
        {themes.map((theme) => {
          const active = theme.id === published.id,
            selected = theme.id === draft.id;
          return (
            <article key={theme.id} data-selected={selected}>
              <button
                aria-label={"Preview " + theme.name}
                className={s.image}
                onClick={() => setPreview(choose(theme))}
              >
                <Image
                  src={theme.thumbnail}
                  alt={theme.name + " theme with demo content"}
                  width={1280}
                  height={800}
                  unoptimized
                />
              </button>
              <div className={s.copy}>
                <div className={s.row}>
                  <h3>{theme.name}</h3>
                  {active && <span className={s.live}>Published</span>}
                  {selected && <span>Draft</span>}
                </div>
                <p>{theme.description}</p>
                <div className={s.meta}>
                  {theme.traits.join(" · ")}
                  <div>
                    {theme.controls.appearance.map((mode) => (
                      <span key={mode}>
                        {mode === "light" ? (
                          <Sun size={14} />
                        ) : (
                          <Moon size={14} />
                        )}
                        {mode}
                      </span>
                    ))}
                  </div>
                </div>
                <div className={s.actions}>
                  <button onClick={() => setPreview(choose(theme))}>
                    <Eye size={16} /> Preview
                  </button>
                  {selected ? (
                    <button
                      className={s.primary}
                      onClick={() => setPreview(draft)}
                    >
                      <SlidersHorizontal size={16} /> Customise
                    </button>
                  ) : (
                    <button
                      disabled={saving}
                      onClick={() => save(choose(theme))}
                    >
                      Select for draft
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {history.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">
            <History className="mr-2 inline" size={18} />
            Publication history
          </summary>
          {history.map(({ at, selection }) => (
            <div key={at} className={s.row}>
              <strong>{name(selection.id)}</strong>
              <time>{publicationDate(at)}</time>
              <button onClick={() => setPreview(selection)}>
                Preview & restore
              </button>
            </div>
          ))}
        </details>
      )}
      {preview && (
        <Preview
          initial={preview}
          themes={themes}
          published={published}
          demo={!hasProfile}
          close={() => {
            setPreview(undefined);
            setError("");
          }}
          save={save}
          saving={saving}
          error={error}
        />
      )}
    </div>
  );
}
