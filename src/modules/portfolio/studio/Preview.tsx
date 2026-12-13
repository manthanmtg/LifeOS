"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Maximize2,
  Minimize2,
  Monitor,
  Smartphone,
  Tablet,
  X,
} from "lucide-react";
import { labels, sections, type Section } from "../engine/content";
import type { Manifest, Selection } from "../engine/contract";
import { PortfolioSkeleton } from "@/components/ui/Skeletons";
import s from "./studio.module.css";

function Viewport({ width, src }: { width: number; src: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setScale(Math.min(1, entry.contentRect.width / width)),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [width]);
  return (
    <div ref={box} className={s.canvas}>
      {loading && (
        <div className="absolute inset-0 bg-zinc-950">
          <PortfolioSkeleton />
        </div>
      )}
      <iframe
        title="Interactive portfolio preview"
        src={src}
        onLoad={() => setLoading(false)}
        style={{
          width,
          height: 100 / scale + "%",
          transform: "scale(" + scale + ")",
          opacity: loading ? 0 : 1,
        }}
      />
    </div>
  );
}
interface Props {
  initial: Selection;
  published: Selection;
  themes: Manifest[];
  demo: boolean;
  close: () => void;
  save: (selection: Selection) => void;
  saving: boolean;
  error: string;
}
export default function Preview({
  initial,
  published,
  themes,
  demo,
  close,
  save,
  saving,
  error,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, edit] = useState(initial);
  const [sample, setSample] = useState(demo);
  const [width, resize] = useState(1280);
  const [live, compare] = useState(false);
  const [full, expand] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const current = live ? published : draft;
  const theme = themes.find((t) => t.id === current.id)!;
  const url =
    "/portfolio-preview?demo=" +
    Number(sample) +
    "&theme=" +
    encodeURIComponent(JSON.stringify(current));
  const order = draft.order;
  function move(id: Section, step: number) {
    const next = [...order],
      i = next.indexOf(id);
    next.splice(i, 1);
    next.splice(i + step, 0, id);
    edit({ ...draft, order: next });
  }
  return (
    <dialog
      aria-label="Theme preview"
      ref={dialog}
      className={s.dialog}
      data-full={full}
      onCancel={close}
    >
      <div className={s.toolbar}>
        <strong>{theme.name}</strong>
        <button aria-pressed={!live} onClick={() => compare(false)}>
          Preview
        </button>
        <button aria-pressed={live} onClick={() => compare(true)}>
          Published
        </button>
        <select
          aria-label="Preview content"
          value={sample ? "demo" : "owner"}
          onChange={(e) => setSample(e.target.value === "demo")}
        >
          <option value="owner">Saved profile</option>
          <option value="demo">Demo content</option>
        </select>
        <div className={s.row}>
          {(
            [
              ["Desktop", 1280, Monitor],
              ["Tablet", 768, Tablet],
              ["Mobile", 375, Smartphone],
            ] as const
          ).map(([label, w, Icon]) => (
            <button
              key={label}
              aria-label={label}
              aria-pressed={w === width}
              onClick={() => resize(w)}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
        <button
          aria-label={full ? "Exit full screen" : "Full screen"}
          onClick={() => expand(!full)}
        >
          {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
        <button aria-label="Close preview" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className={s.body}>
        <Viewport width={width} key={url} src={url} />
        {!full && (
          <div className={s.panel}>
            {live ? (
              <>
                <h3>Published design</h3>
                <p>Switch to Preview to edit the draft.</p>
              </>
            ) : (
              <>
                <h3>Customise {theme.name}</h3>
                {Object.entries(theme.controls).map(([key, values]) => (
                  <label key={key}>
                    {key}
                    <select
                      aria-label={key}
                      value={draft.settings[key]}
                      onChange={(e) =>
                        edit({
                          ...draft,
                          settings: {
                            ...draft.settings,
                            [key]: e.target.value,
                          },
                        })
                      }
                    >
                      {values.map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <button
                  onClick={() => edit({ ...draft, settings: theme.defaults })}
                >
                  Reset theme settings
                </button>
                <h3>Sections</h3>
                <p>
                  Order and visibility carry across designs. Empty sections stay
                  hidden.
                </p>
                {[
                  ...order,
                  ...sections.filter((id) => !order.includes(id)),
                ].map((id, i) => {
                  const shown = order.includes(id);
                  return (
                    <div key={id} className={s.row}>
                      <label>
                        <input
                          type="checkbox"
                          checked={shown}
                          onChange={() =>
                            edit({
                              ...draft,
                              order: shown
                                ? order.filter((k) => k !== id)
                                : [...order, id],
                            })
                          }
                        />
                        {labels[id]}
                      </label>
                      {shown && (
                        <>
                          <button
                            aria-label={"Move " + labels[id] + " up"}
                            disabled={!i}
                            onClick={() => move(id, -1)}
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            aria-label={"Move " + labels[id] + " down"}
                            disabled={i === order.length - 1}
                            onClick={() => move(id, 1)}
                          >
                            <ArrowDown size={15} />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
                {error && (
                  <p role="alert" className="text-danger">
                    {error}
                  </p>
                )}
                <button
                  className={s.primary}
                  disabled={saving}
                  onClick={() => save(draft)}
                >
                  Save as draft
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
