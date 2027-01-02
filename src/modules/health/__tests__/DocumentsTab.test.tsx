import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import React from "react";

vi.mock("@/modules/bills/components/PdfThumbnail", () => ({
  default: () => React.createElement("div", { "data-testid": "pdf-thumbnail" }),
}));

import DocumentsTab from "../components/DocumentsTab";
import { emptyPayload } from "../components/helpers";
import type { HealthDocument } from "../components/types";

const sampleDoc: HealthDocument = {
  id: "doc-1",
  type: "lab_report",
  title: "Annual Blood Panel",
  date: "2026-12-01",
  attachments: [
    {
      id: "att-img",
      filename: "panel-page-1.png",
      content_type: "image/png",
      data: "aGVsbG8=",
      size: 1234,
      uploaded_at: "2026-12-01T10:00:00.000Z",
    },
    {
      id: "att-pdf",
      filename: "panel-full.pdf",
      content_type: "application/pdf",
      data: "JVBERi0=",
      size: 5678,
      uploaded_at: "2026-12-01T10:05:00.000Z",
    },
  ],
};

describe("DocumentsTab accessibility", () => {
  it("exposes accessible labels on edit, delete, and attachment preview buttons", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onPreviewDoc = vi.fn();

    render(
      <DocumentsTab
        payload={{ ...emptyPayload(), documents: [sampleDoc] }}
        onAdd={vi.fn()}
        onEdit={onEdit}
        onDelete={onDelete}
        onPreviewDoc={onPreviewDoc}
        renderModal={null}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Edit Annual Blood Panel" }),
    );
    expect(onEdit).toHaveBeenCalledWith(sampleDoc);

    fireEvent.click(
      screen.getByRole("button", { name: "Delete Annual Blood Panel" }),
    );
    expect(onDelete).toHaveBeenCalledWith("doc-1");

    fireEvent.click(
      screen.getByRole("button", { name: "Preview panel-page-1.png" }),
    );
    expect(onPreviewDoc).toHaveBeenCalledWith(
      "aGVsbG8=",
      "image/png",
      "panel-page-1.png",
      1234,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Preview panel-full.pdf" }),
    );
    expect(onPreviewDoc).toHaveBeenCalledWith(
      "JVBERi0=",
      "application/pdf",
      "panel-full.pdf",
      5678,
    );
  });
});
