import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResumeManager } from "../ResumeManager";

const sampleResumes = [
  {
    _id: "r1",
    payload: {
      filename: "resume-2025.pdf",
      content: "data:application/pdf;base64,AAA",
      is_active: true,
      uploaded_at: "2026-01-10T10:00:00.000Z",
    },
  },
  {
    _id: "r2",
    payload: {
      filename: "resume-2026.pdf",
      content: "data:application/pdf;base64,BBB",
      is_active: false,
      uploaded_at: "2026-06-12T10:00:00.000Z",
    },
  },
];

describe("ResumeManager", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows a loading skeleton while fetching and then renders the empty state", async () => {
    let resolveFetch!: (value: Response) => void;
    global.fetch = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    render(<ResumeManager setStatus={vi.fn()} />);
    const status = screen.getByRole("status", { name: "Loading resumes" });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).not.toHaveClass("animate-pulse");
    expect(
      status.querySelector(
        ".motion-safe\\:animate-\\[shimmer_1\\.5s_infinite\\]",
      ),
    ).not.toBeNull();
    expect(
      screen.queryByText("No resumes uploaded yet. (PDF only)"),
    ).not.toBeInTheDocument();

    resolveFetch(new Response(JSON.stringify({ data: [] })));

    expect(
      await screen.findByText("No resumes uploaded yet. (PDF only)"),
    ).toBeInTheDocument();
  });

  it("switches the active resume", async () => {
    const setStatus = vi.fn();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: sampleResumes })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true })))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: sampleResumes.map((r) => ({
              ...r,
              payload: { ...r.payload, is_active: r._id === "r2" },
            })),
          }),
        ),
      );
    global.fetch = fetchMock;

    render(<ResumeManager setStatus={setStatus} />);

    const setActiveBtn = await screen.findByRole("button", {
      name: "Set resume-2026.pdf as the active resume",
    });
    fireEvent.click(setActiveBtn);

    await waitFor(() => {
      expect(setStatus).toHaveBeenCalledWith({
        kind: "success",
        text: "Active resume updated.",
      });
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/content/r1", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payload: { ...sampleResumes[0].payload, is_active: false },
      }),
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/content/r2", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payload: { ...sampleResumes[1].payload, is_active: true },
      }),
    });
  });

  it("requires confirmation before deleting a resume", async () => {
    const setStatus = vi.fn();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [sampleResumes[0]] })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] })));
    global.fetch = fetchMock;

    render(<ResumeManager setStatus={setStatus} />);

    const deleteBtn = await screen.findByRole("button", {
      name: "Delete resume-2025.pdf",
    });
    fireEvent.click(deleteBtn);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Cancel deletion of resume-2025.pdf",
      }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: "Delete resume-2025.pdf" }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Confirm deletion of resume-2025.pdf",
      }),
    );

    await waitFor(() => {
      expect(setStatus).toHaveBeenCalledWith({
        kind: "success",
        text: "Resume deleted.",
      });
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/content/r1", {
      method: "DELETE",
    });
  });

  it("rejects non-PDF files before reading", async () => {
    const setStatus = vi.fn();
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] })));

    const { container } = render(<ResumeManager setStatus={setStatus} />);
    await screen.findByText("No resumes uploaded yet. (PDF only)");

    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [file] } });

    expect(setStatus).toHaveBeenCalledWith({
      kind: "error",
      text: "Please upload a PDF file.",
    });
  });
});
