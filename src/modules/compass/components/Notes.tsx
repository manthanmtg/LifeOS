"use client";
import { useState } from "react";
import { FileText, MessageSquare, Pencil, Plus, Trash2 } from "lucide-react";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import { cn } from "@/lib/utils";
import { button, field, primary, type Payload } from "../board";

type Notes = Pick<Payload, "description" | "comments">;
type Props = {
  item: Notes;
  update: (patch: Partial<Notes>) => void;
  subtask?: boolean;
};
export function Description({ item, update, subtask }: Props) {
  const [editing, edit] = useState(false);
  const name = subtask ? "subtask" : "task";
  return (
    <section className="min-w-0 space-y-2">
      <h3 className="flex items-center gap-2 font-semibold">
        <FileText className="size-4 text-zinc-400" />
        Description
        {editing && (
          <button
            type="button"
            className={cn(button, "ml-auto")}
            onClick={() => edit(false)}
          >
            Preview
          </button>
        )}
      </h3>
      {editing ? (
        <textarea
          autoFocus
          aria-label={name + " description"}
          maxLength={2000}
          value={item.description ?? ""}
          onChange={(e) => update({ description: e.target.value })}
          placeholder={
            subtask
              ? "Add more details about this subtask..."
              : "Write markdown here..."
          }
          className={cn(field, "min-h-28 py-3")}
        />
      ) : (
        <div className="relative min-h-12 rounded-xl border border-zinc-800 bg-zinc-900/30 [overflow-wrap:anywhere]">
          {item.description?.trim() && (
            <MarkdownRenderer
              content={item.description}
              className="p-3 pr-12"
            />
          )}
          <button
            aria-label={"Edit " + name + " description"}
            className={cn(
              button,
              item.description?.trim()
                ? "absolute right-0 top-0"
                : "w-full justify-start text-zinc-400",
            )}
            onClick={() => edit(true)}
          >
            <Pencil className="size-4" />
            {!item.description?.trim() && "Add a description"}
          </button>
        </div>
      )}
    </section>
  );
}
export function Activity({ item, update, subtask }: Props) {
  const [editing, edit] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const comments = item.comments || [];
  function submit() {
    if (!draft.trim() || editing === null) return;
    const text = draft.trim();
    update({
      comments:
        editing === -1
          ? [{ text, created_at: new Date().toISOString() }, ...comments]
          : comments.map((c, i) => (i === editing ? { ...c, text } : c)),
    });
    setDraft("");
    edit(null);
  }
  return (
    <section className="min-w-0 space-y-3">
      <h3 className="flex items-center gap-2 font-semibold">
        <MessageSquare className="size-4 text-zinc-400" />
        Activity{" "}
        <span className="text-sm font-normal text-zinc-400">
          {comments.length}
        </span>
      </h3>
      {editing === null ? (
        <button
          className={cn(
            button,
            "w-full justify-start border border-zinc-800 text-zinc-400",
          )}
          onClick={() => edit(-1)}
        >
          <Plus className="size-4" />
          {subtask ? "Add a comment" : "Add a note or comment"}
        </button>
      ) : (
        <div className="space-y-2">
          <textarea
            autoFocus
            aria-label="Comment"
            value={draft}
            maxLength={2000}
            className={cn(field, "min-h-24 py-3")}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              subtask ? "Add a comment..." : "Add a comment or update note..."
            }
          />
          <div className="flex justify-end gap-2">
            <button
              className={button}
              onClick={() => {
                setDraft("");
                edit(null);
              }}
            >
              Cancel
            </button>
            <button
              disabled={!draft.trim()}
              className={primary}
              onClick={submit}
            >
              {editing === -1 ? "Post comment" : "Save comment"}
            </button>
          </div>
        </div>
      )}
      {comments.map((note, i) => (
        <div
          key={note.created_at + i}
          className="border-t border-zinc-800 pb-2 [overflow-wrap:anywhere]"
        >
          <div className="flex items-center">
            <time className="mr-auto text-xs text-zinc-400">
              {new Date(note.created_at).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
            <button
              aria-label="Edit comment"
              className={button}
              disabled={editing !== null}
              onClick={() => {
                edit(i);
                setDraft(note.text);
              }}
            >
              <Pencil className="size-4" />
            </button>
            <button
              aria-label="Delete comment"
              className={cn(button, "hover:text-danger")}
              disabled={editing !== null}
              onClick={() =>
                update({ comments: comments.filter((_, index) => i !== index) })
              }
            >
              <Trash2 className="size-4" />
            </button>
          </div>
          <MarkdownRenderer content={note.text} />
        </div>
      ))}
    </section>
  );
}
