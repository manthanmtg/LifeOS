import { describe, expect, it, vi } from "vitest";
import { DEFAULT_BODY_LIMIT_BYTES, readBoundedBody } from "../body";

function streamedRequest(
  chunks: Uint8Array[],
  cancel = vi.fn(),
  close = false,
) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      if (close) controller.close();
    },
    cancel,
  });
  return { method: "POST", body: stream } as Request;
}

describe("readBoundedBody", () => {
  it.each(["GET", "HEAD"])("ignores %s requests", async (method) => {
    expect(
      await readBoundedBody(new Request("http://localhost", { method })),
    ).toBeNull();
  });

  it("returns null for a request without a body", async () => {
    expect(
      await readBoundedBody(
        new Request("http://localhost", { method: "POST" }),
      ),
    ).toBeNull();
  });

  it("decodes multibyte characters split across chunks at the byte limit", async () => {
    const bytes = new TextEncoder().encode("a€");
    const request = streamedRequest(
      [bytes.slice(0, 2), bytes.slice(2)],
      vi.fn(),
      true,
    );
    await expect(readBoundedBody(request, { limitBytes: 4 })).resolves.toBe(
      "a€",
    );
  });

  it("rejects and cancels a stream that exceeds the byte limit", async () => {
    const cancel = vi.fn();
    const request = streamedRequest([new TextEncoder().encode("éé")], cancel);
    await expect(
      readBoundedBody(request, { limitBytes: 3 }),
    ).rejects.toMatchObject({
      failure: { code: "INPUT_TOO_LARGE", status: 413 },
    });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("preserves the size error if cancelling the stream fails", async () => {
    const request = streamedRequest([new Uint8Array(2)], () => {
      throw new Error("cancel failed");
    });
    await expect(
      readBoundedBody(request, { limitBytes: 1 }),
    ).rejects.toMatchObject({
      failure: { code: "INPUT_TOO_LARGE" },
    });
  });

  it("enforces the default limit", async () => {
    const request = streamedRequest([
      new Uint8Array(DEFAULT_BODY_LIMIT_BYTES + 1),
    ]);
    await expect(readBoundedBody(request)).rejects.toMatchObject({
      failure: {
        code: "INPUT_TOO_LARGE",
        message: "Request body exceeds the 256 KiB limit.",
      },
    });
  });
});
