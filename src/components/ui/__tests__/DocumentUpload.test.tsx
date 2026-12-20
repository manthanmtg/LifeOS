import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DocumentUpload from "../DocumentUpload";

describe("DocumentUpload", () => {
  it("announces the supplied upload label and file requirements", () => {
    render(
      <DocumentUpload
        onUpload={vi.fn()}
        inputLabel="Upload receipt"
        helpText="PDF files up to 5 MB"
      />,
    );

    expect(
      screen.getByRole("button", { name: "Upload receipt" }),
    ).toHaveAccessibleDescription("PDF files up to 5 MB");
  });
});
