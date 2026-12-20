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
