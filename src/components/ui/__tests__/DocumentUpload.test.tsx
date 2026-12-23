import { fireEvent, render, screen } from "@testing-library/react";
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

it("preserves the 5 MiB default for other modules", () => {
  const onUpload = vi.fn();
  render(<DocumentUpload onUpload={onUpload} />);
  const input = screen.getByLabelText("Upload document", { selector: "input" });
  fireEvent.change(input, {
    target: {
      files: [new File([new Uint8Array(5 * 1024 * 1024 + 1)], "scan.pdf")],
    },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("5 MiB");
  expect(onUpload).not.toHaveBeenCalled();
});
