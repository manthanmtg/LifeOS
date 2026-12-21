"use client";
import { useRef, useState } from "react";
import { Plus, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";
import { button, field } from "./library";
import { MarpStage } from "./MarpStage";
import type { MarpDeck } from "./marp-render";

export const starter = `---
marp: true
theme: gaia
paginate: true
---

<!-- _class: lead invert -->
# A new direction
From idea to launch

<!-- Open with the story behind the idea. -->

---

## The roadmap

1. **Discover** the problem
2. **Prototype** a solution
3. **Test** with real people

---

<!-- _class: lead -->
## What should we try first?`;

export function MarpEditor({
  source,
  change,
  title,
  deck,
  error,
  pending,
}: {
  source: string;
  change: (value: string) => void;
  title: string;
  deck?: MarpDeck;
  error?: string;
  pending?: boolean;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [line, setLine] = useState(0);
  const index = Math.max(
    0,
    (deck?.lines.filter((start) => start <= line).length ?? 1) - 1,
  );
  function follow(editor: HTMLTextAreaElement) {
    setLine(
      editor.value.slice(0, editor.selectionStart).split("\n").length - 1,
    );
  }
  function insert(text: string) {
    const editor = input.current;
    if (!editor) return;
    editor.focus();
    if (editor.selectionStart <= header.length) {
      // The toolbar may be clicked before the user places a caret.
      editor.setSelectionRange(editor.value.length, editor.value.length);
    }
    editor.setRangeText(
      text,
      editor.selectionStart,
      editor.selectionEnd,
      "end",
    );
    change(editor.value);
    follow(editor);
    if (editor.selectionEnd === editor.value.length)
      editor.scrollTop = editor.scrollHeight;
  }
  const frontMatter = source.match(/^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*\r?$/m);
  const header = frontMatter?.index === 0 ? frontMatter[0] : "";
  const theme = header.match(/^theme:[ \t]*(default|gaia|uncover)[ \t]*\r?$/m);
  function setTheme(value: string) {
    const directive = "theme: " + value;
    if (!header) change("---\nmarp: true\n" + directive + "\n---\n\n" + source);
    else
      change(
        (theme
          ? header.replace(theme[0], directive)
          : header.replace("\n", "\n" + directive + "\n")) +
          source.slice(header.length),
      );
  }
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between">
          <select
            aria-label="Marp theme"
            className="min-h-11 rounded-lg bg-zinc-800 px-2 text-sm"
            value={theme?.[1] ?? "default"}
            disabled={!theme && /^theme:/m.test(header)}
            onChange={(e) => setTheme(e.target.value)}
          >
            <option value="default">Default</option>
            <option value="gaia">Gaia</option>
            <option value="uncover">Uncover</option>
          </select>
          <div className="flex">
            <button
              type="button"
              className={cn(button, "px-2")}
              onClick={() => insert("\n\n---\n\n## ")}
            >
              <Plus className="size-4" />
              Slide
            </button>
            <button
              type="button"
              className={cn(button, "px-2")}
              onClick={() => insert("\n\n<!-- Speaker notes -->\n")}
            >
              <StickyNote className="size-4" />
              Note
            </button>
          </div>
        </div>
        <textarea
          aria-label="Marp Markdown"
          ref={input}
          spellCheck={false}
          required
          className={cn(
            field,
            "min-h-52 flex-1 resize-y py-3 font-mono leading-relaxed",
          )}
          value={source}
          onSelect={(e) => follow(e.currentTarget)}
          onChange={(e) => {
            change(e.target.value);
            follow(e.target);
          }}
        />
      </div>
      <div className="min-w-0 space-y-2">
        <MarpStage
          title={title || "Marp preview"}
          deck={deck}
          pending={pending}
          follow={{ index, go: (page) => setLine(deck?.lines[page] ?? 0) }}
          error={error}
          notes
        />
        <p className="text-xs leading-relaxed text-zinc-400">
          Separate slides with <code>---</code> on its own line. Use HTTPS
          images, fenced code blocks and <code>$math$</code>.{" "}
          <a
            className="text-accent underline"
            href="https://marpit.marp.app/directives"
            target="_blank"
            rel="noopener noreferrer"
          >
            Directive guide
          </a>
        </p>
      </div>
    </div>
  );
}
