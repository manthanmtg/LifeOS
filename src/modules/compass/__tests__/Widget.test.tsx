// @vitest-environment jsdom
import { StrictMode } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CompassWidget from "../Widget";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

vi.mock("@/lib/fetch-widget-summary", () => ({
  fetchWidgetSummary: vi.fn(),
}));

describe("CompassWidget", () => {
  beforeEach(() => vi.resetAllMocks());

  it("ignores an aborted request when a replacement request succeeds", async () => {
    vi.mocked(fetchWidgetSummary).mockImplementation((_url, init) => {
      if (vi.mocked(fetchWidgetSummary).mock.calls.length === 1) {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        });
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              total: 4,
              inProgressCount: 2,
              criticalCount: 0,
              reviewCount: 1,
            },
          }),
        ),
      );
    });

    render(
      <StrictMode>
        <CompassWidget />
      </StrictMode>,
    );

    expect(await screen.findByText("in progress")).toBeTruthy();
    expect(screen.queryByText("Unable to load compass summary")).toBeNull();
  });

  it("shows a fallback stat when summary fails to load", async () => {
    vi.mocked(fetchWidgetSummary).mockResolvedValue(
      new Response(JSON.stringify({}), { status: 500 }),
    );

    render(<CompassWidget />);

    expect(await screen.findByText("compass summary unavailable")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.getByText("Unable to load compass summary")).toBeTruthy();
  });
});
