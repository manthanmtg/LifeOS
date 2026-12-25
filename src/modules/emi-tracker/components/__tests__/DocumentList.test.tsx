import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import DocumentList from "../DocumentList";

describe("DocumentList", () => {
  it("exposes accessible filter group semantics and pressed state", () => {
    render(
      <DocumentList
        documents={[]}
        onAdd={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn().mockResolvedValue(undefined)}
        isSubmitting={false}
      />,
    );

    const group = screen.getByRole("group", { name: /document type filter/i });
    expect(group).toBeInTheDocument();

    const allButton = screen.getByRole("button", { name: /^all$/i });
    const nocButton = screen.getByRole("button", { name: /^nocs$/i });
    expect(allButton).toHaveAttribute("aria-pressed", "true");
    expect(nocButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(nocButton);

    expect(allButton).toHaveAttribute("aria-pressed", "false");
    expect(nocButton).toHaveAttribute("aria-pressed", "true");
  });

  it("associates form labels and keeps the file input keyboard-reachable", () => {
    render(
      <DocumentList
        documents={[]}
        onAdd={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn().mockResolvedValue(undefined)}
        isSubmitting={false}
      />,
    );

    const titleInput = screen.getByLabelText(/document title/i);
    const typeSelect = screen.getByLabelText(/^type$/i);
    const fileInput = screen.getByLabelText(/upload file/i);

    expect(titleInput).toHaveAttribute("id");
    expect(typeSelect).toHaveAttribute("id");
    expect(fileInput).toHaveAttribute("type", "file");
    expect(fileInput).toHaveClass("sr-only");
    expect(fileInput).not.toHaveClass("hidden");
  });
});
