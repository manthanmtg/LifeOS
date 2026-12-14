import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, afterEach } from "vitest";
import BingeForm from "../components/BingeForm";

function renderForm(props: Parameters<typeof BingeForm>[0]) {
  return render(<BingeForm {...props} />);
}

describe("BingeForm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("only offers TMDB lookup when it is enabled", () => {
    renderForm({
      editingItem: null,
      onSave: vi.fn(),
      onClose: vi.fn(),
      tmdbEnabled: false,
    });
    expect(screen.queryByText(/find on tmdb/i)).not.toBeInTheDocument();
  });

  it("fills title, type, year, and poster from a TMDB match", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              matches: [
                {
                  tmdb_id: 1,
                  type: "series",
                  title: "Severance",
                  year: 2022,
                  poster_url: "https://image.tmdb.org/t/p/w500/x.jpg",
                  overview: "Work is life.",
                },
              ],
            },
          }),
          { status: 200 },
        ),
      ),
    );
    renderForm({
      editingItem: null,
      onSave: vi.fn(),
      onClose: vi.fn(),
      tmdbEnabled: true,
    });

    fireEvent.change(screen.getByRole("textbox", { name: /^title/i }), {
      target: { value: "severance" },
    });
    fireEvent.click(screen.getByText(/find on tmdb/i));

    await waitFor(() =>
      expect(screen.getByText("Severance")).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByText("Severance"));

    expect(
      (screen.getByRole("textbox", { name: /^title/i }) as HTMLInputElement)
        .value,
    ).toBe("Severance");
    expect((screen.getByLabelText(/type/i) as HTMLSelectElement).value).toBe(
      "series",
    );
    expect((screen.getByLabelText(/year/i) as HTMLInputElement).value).toBe(
      "2022",
    );
    expect(
      (screen.getByLabelText(/poster url/i) as HTMLInputElement).value,
    ).toBe("https://image.tmdb.org/t/p/w500/x.jpg");
  });

  it("surfaces a readable error when TMDB is not configured", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            error: "TMDB API key is not configured.",
          }),
          { status: 400 },
        ),
      ),
    );
    renderForm({
      editingItem: null,
      onSave: vi.fn(),
      onClose: vi.fn(),
      tmdbEnabled: true,
    });

    fireEvent.change(screen.getByRole("textbox", { name: /^title/i }), {
      target: { value: "severance" },
    });
    fireEvent.click(screen.getByText(/find on tmdb/i));

    await waitFor(() =>
      expect(
        screen.getByText(/tmdb api key is not configured/i),
      ).toBeInTheDocument(),
    );
  });

  it("rejects an out-of-range year with a friendly message", () => {
    renderForm({
      editingItem: null,
      onSave: vi.fn(),
      onClose: vi.fn(),
    });

    fireEvent.change(screen.getByRole("textbox", { name: /^title/i }), {
      target: { value: "Dune" },
    });
    fireEvent.click(screen.getByRole("button", { name: /title details/i }));
    fireEvent.change(screen.getByLabelText(/year/i), {
      target: { value: "20" },
    });
    const submitButton = screen.getByRole("button", { name: /^add$/i });
    fireEvent.submit(submitButton.closest("form")!);

    expect(
      screen.getByText(/year must be a whole number between 1900 and 2100/i),
    ).toBeInTheDocument();
  });
});
