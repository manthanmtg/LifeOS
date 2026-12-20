// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import CliDeviceLoading from "../loading";

describe("CliDeviceLoading", () => {
  it("renders a skeleton status region instead of plain loading text", () => {
    const { container } = render(<CliDeviceLoading />);

    const status = screen.getByRole("status", {
      name: /loading cli device login/i,
    });

    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText(/loading\.\.\./i)).not.toBeInTheDocument();
  });
});
