// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import CliLinkLoading from "../loading";

describe("CliLinkLoading", () => {
  it("renders a skeleton status region instead of plain loading text", () => {
    const { container } = render(<CliLinkLoading />);

    const status = screen.getByRole("status", {
      name: /loading cli device approval/i,
    });

    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText(/loading\.\.\./i)).not.toBeInTheDocument();
  });
});
