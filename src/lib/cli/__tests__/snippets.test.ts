/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSnippetsAdapter } from "../adapters/snippets";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("snippets adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createSnippetsAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createSnippetsAdapter();
  });

  it("filters snippets by language, favorite, tag, and search", async () => {
    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Find large files",
          language: "Bash",
          code: "du -sh * | sort -h",
          description: "Disk usage sorted",
          is_favorite: true,
          tags: ["Disk", "Shell"],
        },
      },
    });
    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Retry helper",
          language: "typescript",
          code: "export async function retry() {}",
          is_favorite: false,
          tags: ["async"],
        },
      },
    });

    const bashSnippets = await adapter.list({
      db,
      query: new URLSearchParams({ language: "bash", favorite: "true" }),
      body: null,
    });
    expect(bashSnippets.data).toHaveLength(1);
    expect((bashSnippets.data[0].payload as any).title).toBe(
      "Find large files",
    );

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams({ tag: "shell" }),
      body: null,
    });
    expect(byTag.data).toHaveLength(1);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "async function" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ favorite: "yes" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
});
