import type { ContentDoc } from "./utils";
import type { Changes, Scene } from "./library";

export async function fetchBoard(
  id: string,
  signal?: AbortSignal,
): Promise<ContentDoc> {
  const response = await fetch("/api/content/" + encodeURIComponent(id), {
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Board unavailable");
  const { data } = await response.json();
  if (
    data?._id !== id ||
    data.module_type !== "whiteboard_note" ||
    !Array.isArray(data.payload?.elements)
  )
    throw new Error("Invalid board");
  return data;
}
export async function createBoard(
  payload: ContentDoc["payload"],
): Promise<ContentDoc> {
  const response = await fetch("/api/content", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      module_type: "whiteboard_note",
      is_public: false,
      payload,
    }),
  });
  if (!response.ok) throw new Error("Creation failed");
  const { data } = await response.json();
  if (!data?._id) throw new Error("Missing board");
  return data;
}
export async function patchBoard(
  id: string,
  changes: Changes | { payload: Scene },
) {
  const response = await fetch("/api/content/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  if (!response.ok) throw new Error("Update failed");
}
