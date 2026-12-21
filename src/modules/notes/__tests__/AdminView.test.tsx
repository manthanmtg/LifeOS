import {
  cleanup,
  act,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import NotesAdmin from "../AdminView";
import { NoteSchema } from "../model";

const note = (body: string) => ({
  id: "one",
  version: body,
  updated_at: "2026-05-01",
  payload: NoteSchema.parse({ name: "Plan", body }),
});
const response = (body: string) =>
  Response.json({ success: true, data: [note(body)] });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function openNote() {
  const fetch = vi.fn().mockResolvedValueOnce(response("First draft"));
  vi.stubGlobal("fetch", fetch);
  vi.useFakeTimers();
  await act(async () => {
    render(<NotesAdmin />);
  });
  fireEvent.click(screen.getByText("Plan"));
  return fetch;
}

it("opens read-only, gates mutations and leaves edit mode on Done", async () => {
  await openNote();
  expect(screen.queryByLabelText("Move to trash")).toBeNull();
  expect(screen.queryByLabelText("Tags")).toBeNull();
  expect(screen.getByText("First draft", { selector: "p" })).toBeVisible();
  fireEvent.click(screen.getByLabelText("Edit note"));
  expect(screen.getByLabelText("Move to trash")).toBeEnabled();
  fireEvent.click(screen.getByText("Markdown"));
  expect(screen.getByLabelText("Markdown source")).toHaveValue("First draft");
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Done editing"));
  });
  expect(screen.queryByLabelText("Markdown source")).toBeNull();
  expect(screen.queryByLabelText("Move to trash")).toBeNull();
});

it("refreshes the open note every five seconds and protects unsaved edits on manual refresh", async () => {
  const fetch = await openNote();
  fetch.mockResolvedValueOnce(response("Second draft"));
  await act(async () => vi.advanceTimersByTimeAsync(5000));
  expect(screen.getByText("Second draft", { selector: "p" })).toBeVisible();
  fireEvent.click(screen.getByLabelText("Edit note"));
  fireEvent.click(screen.getByText("Markdown"));
  const source = screen.getByLabelText("Markdown source");
  fireEvent.change(source, { target: { value: "My changes" } });
  fetch.mockResolvedValueOnce(response("Other changes"));
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Refresh notes"));
  });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(source).toHaveValue("My changes");
  fetch.mockResolvedValueOnce(
    Response.json({ success: true, data: note("My changes") }),
  );
  await act(async () => vi.advanceTimersByTimeAsync(600));
  expect(fetch.mock.calls[3][1].headers["If-Match"]).toBe("Second draft");
});

it("opens inline note links in read mode without changing code spans", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValueOnce(
      Response.json({
        success: true,
        data: [
          note("See [[Travel]] and `[[Travel]]`"),
          {
            ...note("Map"),
            id: "two",
            payload: NoteSchema.parse({ name: "Travel", body: "Map" }),
          },
        ],
      }),
    ),
  );
  render(<NotesAdmin />);
  fireEvent.click(await screen.findByText("Plan"));
  expect(
    screen.getByText("[[Travel]]", { selector: "code" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Open Travel" }));
  expect(await screen.findByRole("heading", { name: "Travel" })).toBeVisible();
  expect(screen.queryByLabelText("Move to trash")).toBeNull();
});

it("ignores a stale poll that completes after saving and stops polling on unmount", async () => {
  const fetch = await openNote();
  let finish!: (value: Response) => void;
  fetch.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      finish = resolve;
    }),
  );
  await act(async () => vi.advanceTimersByTimeAsync(5000));
  fireEvent.click(screen.getByLabelText("Edit note"));
  fireEvent.click(screen.getByText("Markdown"));
  fireEvent.change(screen.getByLabelText("Markdown source"), {
    target: { value: "New draft" },
  });
  fetch.mockResolvedValueOnce(
    Response.json({ success: true, data: note("New draft") }),
  );
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Done editing"));
  });
  await act(async () => {
    finish(response("First draft"));
  });
  expect(screen.getByText("New draft", { selector: "p" })).toBeVisible();
  cleanup();
  await act(async () => vi.advanceTimersByTimeAsync(10000));
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("offers undo only after a successful delete and restores using the trashed version", async () => {
  const fetch = await openNote();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const deleted = {
    ...note("deleted"),
    payload: { ...note("First draft").payload, trashed: true },
  };
  fetch.mockResolvedValueOnce(Response.json({ success: true, data: deleted }));
  fireEvent.click(screen.getByLabelText("Edit note"));
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Move to trash"));
  });
  fetch.mockResolvedValueOnce(
    Response.json({ success: true, data: note("First draft") }),
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  });
  expect(fetch.mock.calls[2][1].headers["If-Match"]).toBe("deleted");
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({
    action: "restore",
  });
  expect(screen.getByText("Plan")).toBeVisible();
  confirm.mockRestore();
});

it("creates a read-only link on demand and can revoke it", async () => {
  const fetch = await openNote();
  fetch.mockResolvedValueOnce(Response.json({ success: true, data: null }));
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Share note"));
  });
  expect(screen.getByLabelText("Expires on")).toBeRequired();
  const data = {
    path: "/shared/notes/example",
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    revision: "rev",
  };
  fetch.mockResolvedValueOnce(Response.json({ success: true, data }));
  await act(async () => {
    fireEvent.click(screen.getByText("Create link"));
  });
  expect(screen.getByLabelText("Read-only link")).toHaveValue(
    location.origin + data.path,
  );
  fetch.mockResolvedValueOnce(Response.json({ success: true, data: null }));
  await act(async () => {
    fireEvent.click(screen.getByText("Revoke link"));
  });
  expect(fetch.mock.calls[3][1].method).toBe("DELETE");
  expect(screen.queryByLabelText("Read-only link")).toBeNull();
});

it("removes Undo after eight seconds without deleting the note permanently", async () => {
  const fetch = await openNote();
  const deleted = {
    ...note("deleted"),
    payload: { ...note("First draft").payload, trashed: true },
  };
  vi.spyOn(window, "confirm").mockReturnValue(true);
  fetch
    .mockResolvedValueOnce(Response.json({ success: true, data: deleted }))
    .mockResolvedValueOnce(Response.json({ success: true, data: [deleted] }));
  fireEvent.click(screen.getByLabelText("Edit note"));
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Move to trash"));
  });
  await act(async () => vi.advanceTimersByTimeAsync(7999));
  expect(screen.getByText("Undo")).toBeInTheDocument();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(screen.queryByText("Undo")).toBeNull();
  fireEvent.click(screen.getByText("Trash", { selector: "aside button" }));
  fireEvent.click(screen.getByText("Plan"));
  expect(screen.getByText("Restore")).toBeEnabled();
});

it("stops offering an expired URL while sharing is open", async () => {
  const fetch = await openNote();
  fetch.mockResolvedValueOnce(
    Response.json({
      success: true,
      data: {
        path: "/shared/notes/example",
        expiresAt: new Date(Date.now() + 2000).toISOString(),
        revision: "abc",
      },
    }),
  );
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Share note"));
  });
  expect(screen.getByLabelText("Read-only link")).toBeInTheDocument();
  await act(async () => vi.advanceTimersByTimeAsync(2000));
  expect(screen.queryByLabelText("Read-only link")).toBeNull();
  expect(screen.getByText("Create link")).toBeEnabled();
});
