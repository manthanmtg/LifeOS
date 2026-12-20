"use client";

import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { referencePattern } from "./model";
import { useEditor, EditorContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Markdown } from "@tiptap/markdown";
import {
  Bold,
  Italic,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  ListChecks,
  SquareCode,
  Table,
  Columns2,
  Rows2,
  TableProperties,
  Undo2,
  Redo2,
  type LucideIcon,
} from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";

// Decorations preserve the underlying Markdown and keep references editable.
const wikiLinks = Extension.create({
  name: "wikiLinks",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations({ doc }) {
            const links: Decoration[] = [];
            doc.descendants((node, pos, parent) => {
              if (
                !node.text ||
                parent?.type.spec.code ||
                node.marks.some((mark) => mark.type.spec.code)
              )
                return;
              for (const match of node.text.matchAll(referencePattern)) {
                const start = pos + match.index;
                links.push(
                  Decoration.inline(start, start + match[0].length, {
                    "data-note": match[1],
                    class:
                      "cursor-pointer text-accent underline underline-offset-4",
                  }),
                );
              }
            });
            return DecorationSet.create(doc, links);
          },
        },
      }),
    ];
  },
});

export default function RichEditor({
  body,
  edit,
  openLink,
}: {
  openLink: (name: string) => void;
  body: string;
  edit: (body: string) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false }, underline: false }),
      wikiLinks,
      Markdown,
      TableKit,
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content: body,
    contentType: "markdown",
    editorProps: {
      handleClick(_view, _pos, event) {
        const name =
          event.target instanceof HTMLElement
            ? event.target.closest<HTMLElement>("[data-note]")?.dataset.note
            : undefined;
        if (!name) return false;
        openLink(name);
        return true;
      },
      attributes: {
        role: "textbox",
        "aria-label": "Rich text",
        class: "min-h-72 px-5 py-4 outline-none sm:px-8",
      },
    },
    onUpdate: ({ editor }) => {
      // Tiptap escapes literal brackets in prose. Keep wiki references readable in source mode.
      edit(
        editor
          .getMarkdown()
          .replace(
            /\\\[\\\[([^\n[\]]+?)\\\]\\\]/g,
            (_, name: string) =>
              "[[" + name.replace(/\\([_*~`])/g, "$1") + "]]",
          ),
      );
    },
  });
  if (!editor) return <SkeletonBlock className="h-80" />;
  const chain = () => editor.chain().focus();
  const tools: [string, LucideIcon, () => boolean, boolean?][] = [
    ["Bold", Bold, () => chain().toggleBold().run(), editor.isActive("bold")],
    [
      "Italic",
      Italic,
      () => chain().toggleItalic().run(),
      editor.isActive("italic"),
    ],
    [
      "Heading 1",
      Heading1,
      () => chain().toggleHeading({ level: 1 }).run(),
      editor.isActive("heading", { level: 1 }),
    ],
    [
      "Heading 2",
      Heading2,
      () => chain().toggleHeading({ level: 2 }).run(),
      editor.isActive("heading", { level: 2 }),
    ],
    [
      "Bullet list",
      List,
      () => chain().toggleBulletList().run(),
      editor.isActive("bulletList"),
    ],
    [
      "Numbered list",
      ListOrdered,
      () => chain().toggleOrderedList().run(),
      editor.isActive("orderedList"),
    ],
    [
      "Checklist",
      ListChecks,
      () => chain().toggleTaskList().run(),
      editor.isActive("taskList"),
    ],
    [
      "Code block",
      SquareCode,
      () => chain().toggleCodeBlock().run(),
      editor.isActive("codeBlock"),
    ],
    [
      "Insert table",
      Table,
      () =>
        chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    ],
    ["Undo", Undo2, () => chain().undo().run()],
    ["Redo", Redo2, () => chain().redo().run()],
  ];
  if (editor.isActive("table"))
    tools.push(
      ["Add row", Rows2, () => chain().addRowAfter().run()],
      ["Add column", Columns2, () => chain().addColumnAfter().run()],
      ["Delete table", TableProperties, () => chain().deleteTable().run()],
    );
  return (
    <>
      <div className="flex flex-wrap gap-0.5 border-y border-zinc-800 bg-zinc-900/50 px-3 py-1.5 sm:px-6">
        {tools.map(([label, Icon, run, active]) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={run}
            className={cn(
              "rounded-md p-2.5 hover:bg-zinc-800",
              active ? "bg-accent/10 text-accent" : "text-zinc-400",
            )}
          >
            <Icon size={16} />
          </button>
        ))}
      </div>
      <EditorContent
        editor={editor}
        className="min-w-0 overflow-x-auto text-base leading-7 text-zinc-200 [overflow-wrap:anywhere] [&_h1]:my-4 [&_h1]:text-3xl [&_h2]:my-3 [&_h2]:text-2xl [&_h3]:text-xl [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_p]:my-1 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-6 [&_ol]:pl-6 [&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-0 [&_li[data-checked]]:flex [&_li[data-checked]]:items-baseline [&_li[data-checked]]:gap-3 [&_input]:accent-accent [&_pre]:my-3 [&_pre]:overflow-auto [&_pre]:rounded-lg [&_pre]:bg-zinc-900 [&_pre]:p-4 [&_code]:font-mono [&_code]:text-sm [&_table]:my-4 [&_table]:w-full [&_table]:table-fixed [&_th]:bg-zinc-900 [&_th]:border [&_td]:border [&_th]:border-zinc-700 [&_td]:border-zinc-700 [&_th]:p-2 [&_td]:p-2 [&_a]:text-accent [&_blockquote]:border-l-2 [&_blockquote]:pl-3"
      />
    </>
  );
}
