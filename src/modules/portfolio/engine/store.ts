import "server-only";
import { getDb } from "@/lib/mongodb";
import type { StudioState } from "./contract";
import { resolve } from "./state";
export const key = "portfolio-themes";
export async function collection() {
  return (await getDb()).collection<StudioState & { _id: string }>("system");
}
export async function published() {
  try {
    const record = await (
      await collection()
    ).findOne({ _id: key }, { projection: { published: 1 } });
    return resolve(record?.published);
  } catch {
    console.error("Portfolio appearance unavailable");
    return resolve(null);
  }
}
