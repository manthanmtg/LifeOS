import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ExpenseSpaceDocuments from "../ExpenseSpaceDocuments";
import type { ExpenseSpaceDetail } from "../../types";

const space = {
  _id: "507f1f77bcf86cd799439011",
  payload: { name: "Holiday", status: "active" },
} as ExpenseSpaceDetail;

afterEach(() => vi.unstubAllGlobals());

describe("ExpenseSpaceDocuments", () => {
  it("shows a busy loading skeleton while fetching documents", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    render(<ExpenseSpaceDocuments space={space} />);
    const status = screen.getByRole("status", {
      name: "Loading documents",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveClass("motion-safe:animate-pulse");
    expect(status.children).toHaveLength(2);
  });
});
