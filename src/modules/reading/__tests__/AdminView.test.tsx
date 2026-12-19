import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import ReadingListAdminView from "../AdminView";

const readingItem = {
  _id: "reading-1",
  module_type: "reading_item",
  is_public: false,
  created_at: "2026-08-28T00:00:00.000Z",
  updated_at: "2026-08-28T00:00:00.000Z",
  payload: {
    url: "https://example.com/retryable-reading-item",
    title: "Retryable reading item",
    source_domain: "example.com",
    priority: "high",
    type: "article",
    is_read: false,
    tags: [],
  },
};

describe("ReadingListAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url.includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
  });

  it("renders the Reading List view", async () => {
    render(<ReadingListAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(screen.getByText(/Reading Queue/i)).toBeDefined();
  });

  it("keeps a failed queue load distinct from an empty queue and retries it", async () => {
    let readingLoadAttempts = 0;
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url === "/api/content?module_type=reading_item") {
        readingLoadAttempts += 1;
        if (readingLoadAttempts === 1) {
          return Promise.resolve({
            ok: false,
            json: () => Promise.resolve({ error: "Service unavailable" }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [readingItem] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(<ReadingListAdminView />);

    expect(
      await screen.findByRole("alert", {
        name: /couldn't load your reading queue/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Queue is empty for current filters."),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /retry loading reading queue/i }),
    );

    expect(
      await screen.findByText(readingItem.payload.title),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(readingLoadAttempts).toBe(2);
      expect(
        screen.queryByRole("alert", {
          name: /couldn't load your reading queue/i,
        }),
      ).not.toBeInTheDocument();
    });
  });

  it("keeps loaded items visible when a refresh after marking one as read fails", async () => {
    let readingLoadAttempts = 0;
    global.fetch = vi.fn().mockImplementation((url, init) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url === `/api/content/${readingItem._id}` && init?.method === "PUT") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: readingItem }),
        });
      }
      if (url === "/api/content?module_type=reading_item") {
        readingLoadAttempts += 1;
        return Promise.resolve(
          readingLoadAttempts === 1
            ? {
                ok: true,
                json: () => Promise.resolve({ data: [readingItem] }),
              }
            : {
                ok: false,
                json: () => Promise.resolve({ error: "Service unavailable" }),
              },
        );
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(<ReadingListAdminView />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Mark as read" }),
    );

    expect(
      await screen.findByRole("alert", {
        name: /couldn't load your reading queue/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(readingItem.payload.title)).toBeInTheDocument();
  });

  it("leads with search, unread status, Read Next, and saved links while moving metrics into Insights", async () => {
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url === "/api/content?module_type=reading_item") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [readingItem] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(<ReadingListAdminView />);

    const titleEl = await screen.findByText(readingItem.payload.title);
    const searchInput = screen.getByRole("textbox", {
      name: /search reading queue/i,
    });
    const unreadBtn = screen.getByRole("button", { name: "Unread 1" });
    const readNextBtn = screen.getByRole("link", { name: /read next/i });

    expect(readNextBtn).toBeInTheDocument();
    expect(unreadBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Read Rate")).not.toBeInTheDocument();
    expect(
      searchInput.compareDocumentPosition(titleEl) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText(/Up next.*high priority/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Queue options" }));
    fireEvent.click(screen.getByRole("button", { name: "Insights" }));

    expect(
      await screen.findByRole("dialog", { name: /reading insights/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Read Rate")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close insights" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("keeps 30 tags inside the filter picker so saved links stay visible and filterable", async () => {
    const manyTags = Array.from({ length: 30 }, (_, i) => `tag-${i + 1}`);
    const taggedItem = {
      ...readingItem,
      _id: "reading-tagged",
      payload: {
        ...readingItem.payload,
        title: "Deep Systems Paper",
        tags: manyTags,
      },
    };
    const otherItem = {
      ...readingItem,
      _id: "reading-other",
      payload: {
        ...readingItem.payload,
        title: "Unrelated Note",
        tags: ["misc"],
      },
    };

    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url === "/api/content?module_type=reading_item") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [taggedItem, otherItem] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(<ReadingListAdminView />);

    expect(await screen.findByText("Deep Systems Paper")).toBeInTheDocument();
    expect(screen.getByText("Unrelated Note")).toBeInTheDocument();
    expect(screen.queryByLabelText(/tag/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /filters/i }));

    const tagSelect = screen.getByLabelText(/tag \(31\)/i);
    fireEvent.change(tagSelect, { target: { value: "tag-12" } });

    expect(screen.getByText("Deep Systems Paper")).toBeInTheDocument();
    expect(screen.queryByText("Unrelated Note")).not.toBeInTheDocument();
  });
  it("saves a copied link with its text and inferred type without overwriting custom titles", async () => {
    render(<ReadingListAdminView />);
    fireEvent.click(await screen.findByRole("button", { name: "Add link" }));
    const input = screen.getByLabelText("URL");
    fireEvent.paste(input, {
      clipboardData: {
        getData: (type: string) =>
          type === "text/html"
            ? '<a href="https://example.org/book.pdf">Original title</a>'
            : "Original title",
      },
    });
    const title = screen.getByLabelText("Title");
    expect(title).toHaveValue("Original title");
    fireEvent.change(title, { target: { value: "My title" } });
    fireEvent.change(input, {
      target: { value: "https://example.org/new.pdf" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/content",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"title":"My title"'),
        }),
      ),
    );
    const post = vi
      .mocked(fetch)
      .mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      is_public: false,
      payload: {
        type: "paper",
        url: "https://example.org/new.pdf",
        is_read: false,
      },
    });
  });

  it("supports keyboard navigation, marking read and undo without opening the link", async () => {
    let item = readingItem;
    const writes: boolean[] = [];
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (init?.method === "PUT") {
        item = { ...item, payload: JSON.parse(String(init.body)).payload };
        writes.push(item.payload.is_read);
      }
      return new Response(
        JSON.stringify({ data: url === "/api/system" ? {} : [item] }),
      );
    });
    render(<ReadingListAdminView />);
    const link = await screen.findByRole("link", {
      name: "Open Retryable reading item",
    });
    fireEvent.keyDown(document.body, { key: "j" });
    expect(link).toHaveFocus();
    fireEvent.keyDown(link, { key: "m" });
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    expect(
      await screen.findByRole("link", { name: "Read next" }),
    ).toHaveAttribute("href", readingItem.payload.url);
    expect(writes).toEqual([true, false]);
  });
});
