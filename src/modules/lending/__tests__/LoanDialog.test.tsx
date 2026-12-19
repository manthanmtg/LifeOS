import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoanDialog from "../LoanDialog";
import { saveLending } from "../client";

vi.mock("../client", () => ({ saveLending: vi.fn() }));

describe("loan due date", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects a due date before the loan date", () => {
    const onSave = vi.fn();
    render(
      <LoanDialog
        borrowers={[{ _id: "person", name: "Asha", label: "Asha" }]}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );
    fireEvent.change(screen.getByLabelText("Borrower"), {
      target: { value: "person" },
    });
    fireEvent.change(screen.getByLabelText("Amount (₹)"), {
      target: { value: "100" },
    });
    fireEvent.change(screen.getByLabelText("Loan date"), {
      target: { value: "2026-01-05" },
    });
    fireEvent.change(screen.getByLabelText(/Due date/), {
      target: { value: "2026-01-04" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Record loan" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Due date must be on or after the loan date.",
    );
    expect(saveLending).not.toHaveBeenCalled();
  });
});
