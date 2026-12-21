import {
  render,
  screen,
  waitFor,
  fireEvent,
  act,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import BlogAdminView from "../AdminView";

// Mock the nested components if necessary, but testing them integratively is often better.
// We will test integratively since the child components render standard DOM elements.

describe("BlogAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });

    // Default fetch mock returning empty data
    global.fetch = vi
      .fn()
      .mockImplementation((input: RequestInfo | URL | string) => {
        const url = input.toString();
        if (url.includes("/api/content?module_type=blog_post")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          } as unknown as Response);
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({}),
        } as unknown as Response);
      });

    // Mock localStorage
    const localStorageMock = (() => {
      let store: Record<string, string> = {};
      return {
        getItem: vi.fn((key: string) => store[key] || null),
        setItem: vi.fn((key: string, value: string) => {
          store[key] = value.toString();
        }),
        removeItem: vi.fn((key: string) => {
          delete store[key];
        }),
        clear: vi.fn(() => {
          store = {};
        }),
      };
    })();
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
    });

    // Mock window.confirm
    vi.spyOn(window, "confirm").mockImplementation(() => true);
    // Mock window.alert
    vi.spyOn(window, "alert").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const mockPosts = [
    {
      _id: "post1",
      version: "v1-test-post1",
      payload: {
        title: "First Post",
        slug: "first-post",
        content: "Hello world",
        status: "published",
        tags: ["tech"],
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      _id: "post2",
      version: "v1-test-post2",
      payload: {
        title: "Draft Post",
        slug: "draft-post",
        content: "Still working on it",
        status: "draft",
        tags: ["life"],
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];

  it("renders loading state initially and then empty state", async () => {
    render(<BlogAdminView />);
    // The AdminModuleSkeleton isn't easily selected by text, but we can wait for fetch to complete
    await waitFor(() => {
      expect(
        screen.queryByText(
          /Start with a draft and build your first post here/i,
        ),
      ).toBeInTheDocument();
    });
  });

  it("fetches and displays blog posts", async () => {
    vi.mocked(global.fetch).mockImplementation(
      (input: RequestInfo | URL | string) => {
        const url = input.toString();
        if (url.includes("/api/content?module_type=blog_post")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: mockPosts }),
          } as unknown as Response);
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({}),
        } as unknown as Response);
      },
    );

    render(<BlogAdminView />);

    await waitFor(() => {
      expect(screen.getByText("First Post")).toBeInTheDocument();
      expect(screen.getByText("Draft Post")).toBeInTheDocument();
    });
  });

  it("shows a retryable error instead of an empty state when loading posts fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let postLoadAttempts = 0;

    vi.mocked(global.fetch).mockImplementation(
      (input: RequestInfo | URL | string) => {
        if (input.toString().includes("/api/content?module_type=blog_post")) {
          postLoadAttempts += 1;
          if (postLoadAttempts === 1) {
            return Promise.resolve({
              ok: false,
              json: () => Promise.resolve({ error: "Service unavailable" }),
            } as unknown as Response);
          }

          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          } as unknown as Response);
        }

        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({}),
        } as unknown as Response);
      },
    );

    render(<BlogAdminView />);

    expect(
      await screen.findByRole("alert", {
        name: /couldn't load your posts/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Start with a draft and build your first post here/i),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /retry loading posts/i }),
    );

    await waitFor(() => {
      expect(postLoadAttempts).toBe(2);
      expect(
        screen.queryByRole("alert", {
          name: /couldn't load your posts/i,
        }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(/Start with a draft and build your first post here/i),
      ).toBeInTheDocument();
    });
  });

  it("opens the editor when 'New Post' button is clicked", async () => {
    render(<BlogAdminView />);
    await waitFor(() => {
      expect(screen.queryByText(/Start with a draft/i)).toBeInTheDocument();
    });

    // Wait, BlogAdminToolbar has "New Post" button. We need to find the button.
    const newPostButton = screen.getByRole("button", { name: /new post/i });
    fireEvent.click(newPostButton);

    // Editor should be open
    expect(
      screen.getByPlaceholderText(/A clear, specific title/i),
    ).toBeInTheDocument();
  });

  it("filters posts by search text", async () => {
    vi.mocked(global.fetch).mockImplementation(
      (input: RequestInfo | URL | string) => {
        const url = input.toString();
        if (url.includes("/api/content?module_type=blog_post")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: mockPosts }),
          } as unknown as Response);
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({}),
        } as unknown as Response);
      },
    );

    render(<BlogAdminView />);
    await waitFor(() => {
      expect(screen.getByText("First Post")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Search posts/i);
    fireEvent.change(searchInput, { target: { value: "First" } });

    expect(screen.getByText("First Post")).toBeInTheDocument();
    expect(screen.queryByText("Draft Post")).not.toBeInTheDocument();
  });

  it("filters posts by status", async () => {
    vi.mocked(global.fetch).mockImplementation(
      (input: RequestInfo | URL | string) => {
        const url = input.toString();
        if (url.includes("/api/content?module_type=blog_post")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: mockPosts }),
          } as unknown as Response);
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({}),
        } as unknown as Response);
      },
    );

    render(<BlogAdminView />);
    await waitFor(() => {
      expect(screen.getByText("First Post")).toBeInTheDocument();
    });

    const draftFilter = screen.getByRole("button", { name: /^drafts/i });
    fireEvent.click(draftFilter);

    expect(screen.queryByText("First Post")).not.toBeInTheDocument();
    expect(screen.getByText("Draft Post")).toBeInTheDocument();
  });

  it("validates empty draft and prevents saving", async () => {
    render(<BlogAdminView />);
    await waitFor(() => {
      expect(screen.queryByText(/Start with a draft/i)).toBeInTheDocument();
    });

    const newPostButton = screen.getByRole("button", { name: /new post/i });
    fireEvent.click(newPostButton);

    const saveButton = screen.getByRole("button", {
      name: /Save draft/i,
    });
    fireEvent.click(saveButton);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByText(/Title is required/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "A title" },
    });
    expect(screen.queryByText(/Title is required/i)).not.toBeInTheDocument();
    expect(screen.getByText("Content is required.")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "New post body" },
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("saves a new draft successfully", async () => {
    render(<BlogAdminView />);
    await waitFor(() => {
      expect(screen.queryByText(/Start with a draft/i)).toBeInTheDocument();
    });

    const newPostButton = screen.getByRole("button", { name: /new post/i });
    fireEvent.click(newPostButton);

    const titleInput = screen.getByPlaceholderText(/A clear, specific title/i);
    fireEvent.change(titleInput, { target: { value: "My New Post" } });

    // Content is needed for strict validation
    const contentTextarea = screen.getByPlaceholderText(
      /Write your post in Markdown/i,
    );
    fireEvent.change(contentTextarea, { target: { value: "Some content" } });

    vi.mocked(global.fetch).mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: { _id: "new-id" } }),
      } as unknown as Response),
    );

    const saveButton = screen.getByRole("button", {
      name: /Save draft/i,
    });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/content",
        expect.objectContaining({
          method: "POST",
        }),
      );
    });
  });

  it("deletes a post successfully", async () => {
    vi.mocked(global.fetch).mockImplementation(
      (input: RequestInfo | URL | string) => {
        const url = input.toString();
        if (url.includes("/api/content?module_type=blog_post")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [mockPosts[0]] }),
          } as unknown as Response);
        }
        if (url.includes("/api/content/post1")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ success: true }),
          } as unknown as Response);
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({}),
        } as unknown as Response);
      },
    );

    render(<BlogAdminView />);

    await waitFor(() => {
      expect(screen.getByText("First Post")).toBeInTheDocument();
    });

    expect(screen.queryByRole("button", { name: /delete post/i })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: /more actions for first post/i }),
    );
    const deleteButton = screen.getByRole("button", { name: /delete post/i });
    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/content/post1",
        expect.objectContaining({
          method: "DELETE",
        }),
      );
    });
  });

  it("handles delete failure gracefully", async () => {
    vi.mocked(global.fetch).mockImplementation(
      (input: RequestInfo | URL | string) => {
        const url = input.toString();
        if (url.includes("/api/content?module_type=blog_post")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [mockPosts[0]] }),
          } as unknown as Response);
        }
        if (url.includes("/api/content/post1")) {
          return Promise.reject(new Error("Network failure"));
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({}),
        } as unknown as Response);
      },
    );

    render(<BlogAdminView />);

    await waitFor(() => {
      expect(screen.getByText("First Post")).toBeInTheDocument();
    });

    expect(screen.queryByRole("button", { name: /delete post/i })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: /more actions for first post/i }),
    );
    const deleteButton = screen.getByRole("button", { name: /delete post/i });
    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(window.alert).toHaveBeenCalledWith("Network failure");
    });
  });
  it("retains local text and suspends autosaves after a stale version", async () => {
    const post = { ...mockPosts[1], version: "v1-observed" };
    const request = vi.fn((input: RequestInfo | URL | string) => {
      if (input.toString().includes("?module_type="))
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: [post] }),
        } as Response);
      return Promise.resolve({
        ok: false,
        status: 409,
        json: async () => ({}),
      } as Response);
    });
    global.fetch = request;
    render(<BlogAdminView />);
    await screen.findByText("Draft Post");
    fireEvent.click(screen.getByRole("button", { name: "Edit post" }));
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "Local edit" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(
      request.mock.calls.filter(([url]) =>
        String(url).includes("/api/content/post2"),
      ),
    ).toHaveLength(1);
    expect(
      window.localStorage.getItem("lifeos-blog-editor-draft-v1:post2"),
    ).toContain("Local edit");
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "More local work" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(
      request.mock.calls.filter(([url]) =>
        String(url).includes("/api/content/post2"),
      ),
    ).toHaveLength(1);
    expect(
      window.localStorage.getItem("lifeos-blog-editor-draft-v1:post2"),
    ).toContain("More local work");
  });
  it("does not save an existing post without an observed version", async () => {
    const request = vi.fn(async (input: RequestInfo | URL | string) => {
      if (input.toString().includes("?module_type="))
        return {
          ok: true,
          json: async () => ({
            data: [{ ...mockPosts[0], version: undefined }],
          }),
        } as Response;
      throw new Error("Unexpected write");
    });
    global.fetch = request;
    render(<BlogAdminView />);
    await screen.findByText("First Post");
    fireEvent.click(screen.getByRole("button", { name: "Edit post" }));
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "Unsaved text" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await screen.findByText(/has no version/i);
    expect(request).toHaveBeenCalledTimes(1);
    expect(
      window.localStorage.getItem("lifeos-blog-editor-draft-v1:post1"),
    ).toContain("Unsaved text");
  });
  it("autosaves a new draft once and sends newer edits to the created record", async () => {
    let resolveCreate!: (value: Response) => void;
    const pendingCreate = new Promise<Response>((resolve) => {
      resolveCreate = resolve;
    });
    const request = vi.fn(
      (input: RequestInfo | URL | string, init?: RequestInit) => {
        if (input.toString().includes("?module_type="))
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: [] }),
          } as Response);
        if (init?.method === "POST") return pendingCreate;
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { version: "v1-second" } }),
        } as Response);
      },
    );
    global.fetch = request;
    render(<BlogAdminView />);
    await screen.findByText(/Start with a draft/i);
    fireEvent.click(screen.getByRole("button", { name: /new post/i }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "New note" },
    });
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "First text" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(
      request.mock.calls.filter(([, init]) => init?.method === "POST"),
    ).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "Newer text" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(
      request.mock.calls.filter(([, init]) => init?.method === "POST"),
    ).toHaveLength(1);
    await act(async () => {
      resolveCreate({
        ok: true,
        json: async () => ({
          data: { _id: "created-id", version: "v1-first" },
        }),
      } as Response);
      await Promise.resolve();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    const writes = request.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith("/created-id") && init?.method === "PUT",
    );
    expect(writes).toHaveLength(1);
    expect(writes[0][1]?.body).toContain("Newer text");
    expect(writes[0][1]?.headers).toMatchObject({ "If-Match": "v1-first" });
  });

  it("retains an ambiguous create and does not retry automatically", async () => {
    const request = vi.fn(
      (input: RequestInfo | URL | string, init?: RequestInit) => {
        if (input.toString().includes("?module_type="))
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: [] }),
          } as Response);
        if (init?.method === "POST")
          return Promise.reject(new Error("connection lost"));
        return Promise.reject(new Error("unexpected write"));
      },
    );
    global.fetch = request;
    render(<BlogAdminView />);
    await screen.findByText(/Start with a draft/i);
    fireEvent.click(screen.getByRole("button", { name: /new post/i }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "New note" },
    });
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "First text" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "Still writing" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(
      request.mock.calls.filter(([, init]) => init?.method === "POST"),
    ).toHaveLength(1);
    expect(
      window.localStorage.getItem("lifeos-blog-editor-draft-v1:new"),
    ).toContain("Still writing");
    expect(
      window.localStorage.getItem("lifeos-blog-editor-draft-v1:new"),
    ).toContain('"ambiguousCreate":true');
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(
        request.mock.calls.filter(([, init]) => init?.method === "POST"),
      ).toHaveLength(2),
    );
    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining("Retry creating"),
    );
  });
  it("marks the create outcome uncertain if the editor closes during insertion", async () => {
    let finish!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    global.fetch = vi.fn(
      (input: RequestInfo | URL | string, init?: RequestInit) => {
        if (input.toString().includes("?module_type="))
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: [] }),
          } as Response);
        if (init?.method === "POST") return pending;
        return Promise.reject(new Error("unexpected write"));
      },
    );
    render(<BlogAdminView />);
    await screen.findByText(/Start with a draft/i);
    fireEvent.click(screen.getByRole("button", { name: /new post/i }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Pending note" },
    });
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "Pending content" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
    expect(
      window.localStorage.getItem("lifeos-blog-editor-draft-v1:new"),
    ).toContain('"ambiguousCreate":true');
    await act(async () => {
      finish({
        ok: true,
        json: async () => ({
          data: { _id: "created-id", version: "v1-first" },
        }),
      } as Response);
      await Promise.resolve();
    });
    expect(
      screen.queryByRole("button", { name: "Save draft" }),
    ).not.toBeInTheDocument();
  });
  it("does not retry an uncertain create when the slug now exists on the server", async () => {
    let loads = 0;
    const request = vi.fn(
      (input: RequestInfo | URL | string, init?: RequestInit) => {
        if (input.toString().includes("?module_type=")) {
          loads += 1;
          return Promise.resolve({
            ok: true,
            json: async () => ({
              data:
                loads === 1
                  ? []
                  : [
                      {
                        ...mockPosts[1],
                        payload: { ...mockPosts[1].payload, slug: "new-note" },
                      },
                    ],
            }),
          } as Response);
        }
        if (init?.method === "POST")
          return Promise.reject(new Error("connection lost"));
        return Promise.reject(new Error("unexpected write"));
      },
    );
    global.fetch = request;
    render(<BlogAdminView />);
    await screen.findByText(/Start with a draft/i);
    fireEvent.click(screen.getByRole("button", { name: /new post/i }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "New note" },
    });
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "First text" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByText(/A post with this slug already exists/i);
    expect(
      request.mock.calls.filter(([, init]) => init?.method === "POST"),
    ).toHaveLength(1);
  });
  it("offers local copy and an acknowledged reload after a conflict", async () => {
    const post = { ...mockPosts[1], version: "v1-old" };
    const latest = {
      ...post,
      version: "v1-latest",
      payload: { ...post.payload, content: "Server revision" },
    };
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    global.fetch = vi.fn(
      (input: RequestInfo | URL | string, init?: RequestInit) => {
        if (input.toString().includes("?module_type="))
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: [post] }),
          } as Response);
        if (init?.method === "PUT")
          return Promise.resolve({ ok: false, status: 409 } as Response);
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: latest }),
        } as Response);
      },
    );
    render(<BlogAdminView />);
    await screen.findByText("Draft Post");
    fireEvent.click(screen.getByRole("button", { name: "Edit post" }));
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "Local revision" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Copy local Markdown" }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("Local revision"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Reload latest" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Post content")).toHaveValue(
        "Server revision",
      ),
    );
    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining("Copy any local edits"),
    );
    expect(
      window.localStorage.getItem("lifeos-blog-editor-draft-v1:post2"),
    ).toBeNull();
  });
  it("offers only the next publication transition", async () => {
    global.fetch = vi.fn(
      async () =>
        ({
          ok: true,
          json: async () => ({ data: [mockPosts[0]] }),
        }) as Response,
    );
    render(<BlogAdminView />);
    await screen.findByText("First Post");
    fireEvent.click(screen.getByRole("button", { name: "Edit post" }));
    const status = screen.getByRole("combobox", { name: "Status" });
    expect(status).toHaveValue("published");
    expect(
      screen.getByRole("option", { name: "Archived" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Draft" }),
    ).not.toBeInTheDocument();
  });
  it("preserves the original publication date when restoring an archived post", async () => {
    const publishedAt = "2026-01-03T00:00:00.000Z";
    const post = {
      ...mockPosts[0],
      payload: {
        ...mockPosts[0].payload,
        status: "archived",
        published_at: publishedAt,
      },
    };
    const request = vi.fn(
      (input: RequestInfo | URL | string, init?: RequestInit) => {
        if (input.toString().includes("?module_type="))
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: [post] }),
          } as Response);
        if (init?.method === "PUT")
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { version: "v1-next" } }),
          } as Response);
        return Promise.reject(new Error("unexpected write"));
      },
    );
    global.fetch = request;
    render(<BlogAdminView />);
    await screen.findByText("First Post");
    fireEvent.click(screen.getByRole("button", { name: "Edit post" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Status" }), {
      target: { value: "draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Restore draft" }));
    await waitFor(() =>
      expect(
        request.mock.calls.some(([, init]) => init?.method === "PUT"),
      ).toBe(true),
    );
    const write = request.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(write?.[1]?.body)).payload).toMatchObject({
      status: "draft",
      published_at: publishedAt,
    });
  });
  it("converts legacy recovery only after the new entry is stored", async () => {
    const legacy = JSON.stringify({
      draft: {
        title: "Recovered note",
        slug: "recovered-note",
        content: "Saved text",
        status: "draft",
        tagsInput: "",
        seoDesc: "",
        coverImageUrl: "",
      },
      slugManual: true,
    });
    window.localStorage.setItem("lifeos-blog-editor-draft-v1", legacy);
    render(<BlogAdminView />);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Restore previous local draft",
      }),
    );
    expect(screen.getByLabelText("Post content")).toHaveValue("Saved text");
    expect(window.localStorage.getItem("lifeos-blog-editor-draft-v1:new")).toBe(
      legacy,
    );
    expect(
      window.localStorage.getItem("lifeos-blog-editor-draft-v1"),
    ).toBeNull();
  });

  it("makes draft and publication actions distinct and offers no public link for private posts", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [{ ...mockPosts[0], is_public: false }, mockPosts[1]],
      }),
    } as Response);
    render(<BlogAdminView />);
    await screen.findByText("First Post");
    expect(screen.getByRole("button", { name: "Make public" })).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "View published post" }),
    ).toBeNull();
    fireEvent.change(screen.getByLabelText("Sort posts"), {
      target: { value: "title" },
    });
    expect(screen.getAllByRole("article")[0]).toHaveAccessibleName(
      "Draft Post",
    );
    fireEvent.click(screen.getByRole("button", { name: "Create new post" }));
    expect(screen.getByRole("button", { name: "Save draft" })).toBeVisible();
    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "published" },
    });
    expect(screen.getByRole("button", { name: "Publish" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
  });

  it("keeps recovery for an existing post out of new draft recovery", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [mockPosts[0]] }),
    } as Response);
    render(<BlogAdminView />);
    await screen.findByText("First Post");
    fireEvent.click(screen.getByRole("button", { name: "Edit post" }));
    fireEvent.change(screen.getByLabelText("Post content"), {
      target: { value: "Local revision" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
    expect(
      screen.queryByRole("button", { name: "Restore previous local draft" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit post" }));
    expect(screen.getByLabelText("Post content")).toHaveValue("Local revision");
  });
});
