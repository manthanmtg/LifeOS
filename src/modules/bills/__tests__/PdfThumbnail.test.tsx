import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import React from "react";

let capturedDocumentLoading: React.ReactNode;
let capturedPageLoading: React.ReactNode;

vi.mock("react-pdf", () => ({
  Document: ({
    children,
    loading,
  }: {
    children?: React.ReactNode;
    loading?: React.ReactNode;
  }) => {
    capturedDocumentLoading = loading;
    return React.createElement(
      "div",
      { "data-testid": "pdf-doc" },
      loading,
      children,
    );
  },
  Page: ({ loading }: { loading?: React.ReactNode }) => {
    capturedPageLoading = loading;
    return React.createElement("div", { "data-testid": "pdf-page" }, loading);
  },
  pdfjs: { GlobalWorkerOptions: {} },
}));

import PdfThumbnail from "../components/PdfThumbnail";

const VALID_BASE64 = btoa("%PDF-1.4");

describe("PdfThumbnail", () => {
  it("passes an accessible shimmer skeleton to Document and Page loading states", () => {
    render(<PdfThumbnail base64Data={VALID_BASE64} />);

    expect(capturedDocumentLoading).toBeTruthy();
    expect(capturedPageLoading).toBeTruthy();

    const statuses = screen.getAllByRole("status", {
      name: "Loading PDF preview",
    });
    expect(statuses).toHaveLength(2);
    for (const status of statuses) {
      expect(status).toHaveAttribute("aria-busy", "true");
    }
    expect(screen.queryByText(/loading page/i)).not.toBeInTheDocument();
  });

  it("uses the compact skeleton variant when isListRow is true", () => {
    render(<PdfThumbnail base64Data={VALID_BASE64} isListRow />);

    const statuses = screen.getAllByRole("status", {
      name: "Loading PDF preview",
    });
    expect(statuses).toHaveLength(2);
    expect(statuses[0]).toHaveClass("p-1");
  });
});
