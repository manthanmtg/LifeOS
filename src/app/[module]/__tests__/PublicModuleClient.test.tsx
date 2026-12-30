import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("next/dynamic", () => ({
  default: (
    _loader: () => Promise<unknown>,
    options?: { loading?: () => ReactNode },
  ) => {
    const LoadingFallback = options?.loading;
    return function MockDynamicComponent() {
      return LoadingFallback ? LoadingFallback() : null;
    };
  },
}));

vi.mock("@/components/shell/PublicHeader", () => ({
  default: () => <header />,
}));

vi.mock("@/components/shell/PublicFooter", () => ({
  default: () => <footer />,
}));

import PublicModuleClient from "../PublicModuleClient";

describe("PublicModuleClient loading fallback", () => {
  it("renders an accessible reduced-motion-safe skeleton while a dynamic module loads", () => {
    render(
      <PublicModuleClient
        slug="bookshelf"
        userName="Life OS"
        publicModules={[]}
        socialLinks={[]}
        items={[]}
      />,
    );

    const status = screen.getByRole("status", { name: "Loading module" });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveClass("motion-safe:animate-pulse");
    expect(status).not.toHaveClass("animate-pulse");
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
  });
});
