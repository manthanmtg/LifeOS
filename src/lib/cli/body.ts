import { CliErrors } from "./errors";

export const DEFAULT_BODY_LIMIT_BYTES = 256 * 1024;

interface CliBodyCap {
  limitBytes: number;
}

/** Read a bounded request body; oversized payloads never fully buffer. */
export async function readBoundedBody(
  request: Request,
  options: CliBodyCap = { limitBytes: DEFAULT_BODY_LIMIT_BYTES },
): Promise<string | null> {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > options.limitBytes) {
      try {
        await reader.cancel();
      } catch {
        // Reader already closed.
      }
      throw CliErrors.inputTooLarge(
        `Request body exceeds the ${Math.round(options.limitBytes / 1024)} KiB limit.`,
      );
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}
