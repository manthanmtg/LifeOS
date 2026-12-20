import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Loading from "../loading";

describe("shared expense space loading state", () => {
  it("renders an accessible reduced-motion-safe skeleton", () => {
    render(<Loading />);
    const status = screen.getByRole("status", {
      name: "Loading shared expense space",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveClass("motion-safe:animate-pulse");
    expect(status).not.toHaveClass("animate-pulse");
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
  });
});
