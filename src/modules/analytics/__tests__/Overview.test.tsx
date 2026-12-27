import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

let capturedLoading: (() => ReactNode) | undefined;

vi.mock("next/dynamic", () => ({
  default: (_loader: unknown, options?: { loading?: () => ReactNode }) => {
    capturedLoading = options?.loading;
    return () => null;
  },
}));

await import("../Overview");

describe("Overview TrendChart dynamic loading state", () => {
  it("renders an accessible shimmer skeleton while TrendChart chunk loads", () => {
    expect(capturedLoading).toBeTypeOf("function");

    render(<>{capturedLoading?.()}</>);

    const status = screen.getByRole("status", {
      name: "Loading activity chart",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(
      status.querySelector(
        ".motion-safe\\:animate-\\[shimmer_1\\.5s_infinite\\]",
      ),
    ).not.toBeNull();
  });
});
