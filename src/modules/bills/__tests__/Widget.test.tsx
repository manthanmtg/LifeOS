import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import BillsWidget from "../Widget";

afterEach(() => vi.unstubAllGlobals());

describe("BillsWidget", () => {
  it("shows archived bills and the latest bill from the summary", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            total: 14,
            folderCount: 3,
            totalAttachments: 21,
            recentBill: {
              _id: "bill-1",
              created_at: "2026-12-01T00:00:00.000Z",
              payload: {
                name: "Electricity Dec",
                bill_date: "2026-12-01",
              },
            },
          },
        }),
      }),
    );

    render(<BillsWidget />);

    expect(await screen.findByText("14")).toBeInTheDocument();
    expect(screen.getByText("bills archived")).toBeInTheDocument();
    expect(screen.getByText("Electricity Dec")).toBeInTheDocument();
    expect(screen.getByText("Folders: 3 · Files: 21")).toBeInTheDocument();
  });

  it("shows a dash instead of zero when the summary request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500 }),
    );

    render(<BillsWidget />);

    expect(
      await screen.findByText("Couldn’t refresh bills summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("bills summary unavailable")).toBeInTheDocument();
    expect(screen.queryByText("bills archived")).not.toBeInTheDocument();
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("shows a dash instead of zero when the summary payload is missing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      }),
    );

    render(<BillsWidget />);

    expect(
      await screen.findByText("Couldn’t refresh bills summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("bills summary unavailable")).toBeInTheDocument();
    expect(screen.queryByText("bills archived")).not.toBeInTheDocument();
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("uses singular label when exactly one bill is archived", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            total: 1,
            folderCount: 1,
            totalAttachments: 0,
          },
        }),
      }),
    );

    render(<BillsWidget />);

    expect(await screen.findByText("1")).toBeInTheDocument();
    expect(screen.getByText("bill archived")).toBeInTheDocument();
  });

  it("aborts the summary request when unmounted before completion", async () => {
    let receivedSignal: AbortSignal | undefined;
    const json = vi.fn().mockResolvedValue({
      data: { total: 5, folderCount: 1, totalAttachments: 2 },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
        receivedSignal = init?.signal ?? undefined;
        return new Promise(() => {});
      }),
    );

    const { unmount } = render(<BillsWidget />);

    await waitFor(() => expect(receivedSignal).toBeDefined());
    expect(receivedSignal?.aborted).toBe(false);

    unmount();

    expect(receivedSignal?.aborted).toBe(true);
    expect(json).not.toHaveBeenCalled();
  });
});
