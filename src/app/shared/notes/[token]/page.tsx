import { NotebookPen, LockKeyhole } from "lucide-react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getDb } from "@/lib/mongodb";
import { noteBody } from "@/modules/notes/client";
import { readSharedNote } from "@/modules/notes/sharing";

export const dynamic = "force-dynamic";

export default async function SharedNote({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const note = await readSharedNote(await getDb(), token);
  if (!note)
    return (
      <main className="mx-auto max-w-lg space-y-3 px-6 py-24 text-center text-zinc-200">
        <LockKeyhole className="mx-auto text-zinc-400" size={28} />
        <h1 className="text-2xl font-semibold">This link is unavailable</h1>
        <p className="text-zinc-400">
          It may have expired or been revoked. Ask the owner for a new link.
        </p>
      </main>
    );
  return (
    <main className="mx-auto max-w-3xl px-6 py-10 sm:py-16">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-5 text-sm text-zinc-400">
        <span className="flex items-center gap-2 font-medium text-zinc-200">
          <NotebookPen size={18} className="text-accent" />
          Shared note
        </span>
        <span>
          Read only · Expires{" "}
          <time dateTime={note.expiresAt}>
            {new Date(note.expiresAt).toLocaleString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "UTC",
            })}{" "}
            UTC
          </time>
        </span>
      </header>
      <article className="py-8">
        <h1 className="mb-6 text-3xl font-semibold tracking-tight text-zinc-50 [overflow-wrap:anywhere] sm:text-4xl">
          {note.name}
        </h1>
        <div className={noteBody}>
          {note.body.trim() ? (
            <Markdown
              skipHtml
              remarkPlugins={[remarkGfm]}
              components={{
                img: ({ alt }) => <span>{alt}</span>,
                a: ({ href, children }) =>
                  href && /^https?:\/\//i.test(href) ? (
                    <a
                      href={href}
                      rel="noreferrer nofollow"
                      className="underline underline-offset-4"
                    >
                      {children}
                    </a>
                  ) : (
                    <>{children}</>
                  ),
              }}
            >
              {note.body}
            </Markdown>
          ) : (
            <p className="text-zinc-400">Empty note</p>
          )}
        </div>
      </article>
    </main>
  );
}
