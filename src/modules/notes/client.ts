import type { NoteRecord } from "./model";

export async function request<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok || !result.success)
    throw new Error(result.error || "Request failed");
  return result.data;
}

export function sendNote(
  body: unknown,
  record?: Pick<NoteRecord, "id" | "version">,
) {
  const multipart = body instanceof FormData;
  return request<NoteRecord>(
    "/api/notes" + (record ? "?id=" + record.id : ""),
    {
      method: "POST",
      headers: {
        ...(!multipart ? { "Content-Type": "application/json" } : {}),
        ...(record ? { "If-Match": record.version } : {}),
      },
      body: multipart ? body : JSON.stringify(body),
    },
  );
}

export const button =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50 disabled:opacity-50";
export const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-accent-hover disabled:opacity-50";
export const field =
  "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-accent";

export const noteBody =
  "min-w-0 overflow-x-auto text-base leading-7 text-zinc-200 [overflow-wrap:anywhere] [&_h1]:my-4 [&_h1]:text-3xl [&_h2]:my-3 [&_h2]:text-2xl [&_h3]:text-xl [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_p]:my-1 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-6 [&_ol]:pl-6 [&_li.task-list-item]:list-none [&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-0 [&_li[data-checked]]:flex [&_li[data-checked]]:items-baseline [&_li[data-checked]]:gap-3 [&_input]:accent-accent [&_pre]:my-3 [&_pre]:overflow-auto [&_pre]:rounded-lg [&_pre]:bg-zinc-900 [&_pre]:p-4 [&_code]:font-mono [&_code]:text-sm [&_table]:my-4 [&_table]:w-full [&_table]:table-fixed [&_th]:bg-zinc-900 [&_th]:border [&_td]:border [&_th]:border-zinc-700 [&_td]:border-zinc-700 [&_th]:p-2 [&_td]:p-2 [&_a]:text-accent [&_blockquote]:border-l-2 [&_blockquote]:pl-3";
