"use client";
import { useState } from "react";
import { Link2, Plus, Tag, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  button,
  field,
  label,
  priorities,
  columns,
  type Payload,
  type Status,
} from "../board";

export default function TaskProperties({
  item,
  update,
  status,
}: {
  item: Payload;
  update: (patch: Partial<Payload>) => void;
  status: (next: Status) => void;
}) {
  const [tag, setTag] = useState("");
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [error, fail] = useState("");
  function addTag() {
    const text = tag.trim();
    if (!text) return;
    if (!item.category_tags.includes(text))
      update({ category_tags: [...item.category_tags, text] });
    setTag("");
  }
  function addLink() {
    try {
      const link = new URL(url.trim());
      if (!/^https?:\/\//i.test(url.trim()))
        return fail("URL must start with http:// or https://.");

      update({
        links: [
          ...item.links,
          {
            label: name.trim() || link.hostname.slice(0, 100),
            url: url.trim(),
          },
        ],
      });
      setName("");
      setUrl("");
      fail("");
    } catch {
      fail("Enter a valid URL.");
    }
  }
  return (
    <aside className="min-w-0 space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-1">
        <label className={label}>
          Status
          <select
            className={field}
            value={item.status}
            onChange={(e) => status(e.target.value as Status)}
          >
            {columns.map((col) => (
              <option value={col.id} key={col.id}>
                {col.title}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Priority
          <select
            className={field}
            value={item.priority}
            onChange={(e) =>
              update({ priority: e.target.value as Payload["priority"] })
            }
          >
            {priorities.map(([value, title]) => (
              <option key={value} value={value}>
                {value.toUpperCase()} · {title}
              </option>
            ))}
          </select>
        </label>
        <label className={cn(label, "max-sm:col-span-2")}>
          Target date
          <input
            className={field}
            type="date"
            value={item.target_date?.slice(0, 10) ?? ""}
            onChange={(e) =>
              update({
                target_date: e.target.value
                  ? e.target.value + "T00:00:00.000Z"
                  : undefined,
              })
            }
          />
        </label>
      </div>
      <section className="space-y-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Tag className="size-4 text-zinc-400" />
          Tags
        </h3>
        <div className="flex flex-wrap gap-1">
          {item.category_tags.map((t) => (
            <button
              key={t}
              aria-label={"Remove tag " + t}
              className="inline-flex min-h-9 min-w-0 items-center gap-2 rounded-lg bg-accent/10 px-2 text-sm hover:bg-accent/20"
              onClick={() =>
                update({
                  category_tags: item.category_tags.filter(
                    (value) => value !== t,
                  ),
                })
              }
            >
              <span className="truncate">{t}</span>
              <X className="size-3.5 shrink-0" />
            </button>
          ))}
        </div>
        {item.category_tags.length < 20 ? (
          <div className="flex gap-1">
            <input
              aria-label="New tag"
              placeholder="Add a tag"
              maxLength={50}
              className={field}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addTag();
              }}
            />
            <button
              aria-label="Add tag"
              className={button}
              disabled={!tag.trim()}
              onClick={addTag}
            >
              <Plus className="size-4" />
            </button>
          </div>
        ) : (
          <p className="text-xs">20 tag limit reached.</p>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Link2 className="size-4 text-zinc-400" />
          Links
        </h3>
        {item.links.map((link, i) => (
          <div key={i} className="flex items-center gap-1">
            <a
              className="min-w-0 flex-1 truncate text-sm underline underline-offset-4"
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {link.label}
            </a>
            <button
              aria-label={"Remove link " + link.label}
              className={button}
              onClick={() =>
                update({ links: item.links.filter((_, j) => i !== j) })
              }
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
        {item.links.length < 50 ? (
          <>
            <input
              className={field}
              aria-label="Link label"
              placeholder="Label (optional)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
            />
            <div className="flex gap-1">
              <input
                className={field}
                aria-label="Link URL"
                maxLength={500}
                placeholder="https://..."
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  fail("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addLink();
                }}
              />
              <button
                className={button}
                disabled={!url.trim()}
                aria-label="Add link"
                onClick={addLink}
              >
                <Plus className="size-4" />
              </button>
            </div>
          </>
        ) : (
          <p className="text-xs">50 link limit reached.</p>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </section>
    </aside>
  );
}
