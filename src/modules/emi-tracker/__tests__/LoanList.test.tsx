// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LoanList from "../components/LoanList";

afterEach(cleanup);

describe("LoanList loading skeleton", () => {
  it("announces loading status and mirrors the portfolio grid layout", () => {
    render(
      <LoanList
        loanCards={[]}
        selectedId={null}
        onSelect={vi.fn()}
        decimals={2}
        numberFormat="western"
        loading
      />,
    );

    const status = screen.getByRole("status", { name: "Loading loans" });
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.className).toContain("@min-[42rem]:grid-cols-2");
    expect(status.className).toContain("motion-safe:animate-pulse");
    expect(status.children).toHaveLength(4);
    for (const child of Array.from(status.children)) {
      expect(child.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("uses a single-column skeleton stack for the navigator variant", () => {
    render(
      <LoanList
        loanCards={[]}
        selectedId={null}
        onSelect={vi.fn()}
        decimals={2}
        numberFormat="western"
        loading
        variant="navigator"
      />,
    );

    const status = screen.getByRole("status", { name: "Loading loans" });
    expect(status.className).toContain("grid-cols-1");
    expect(status.children).toHaveLength(3);
  });
});
