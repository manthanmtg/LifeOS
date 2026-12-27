import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PersonLoans from "../PersonLoans";
import LendingAdminView from "../AdminView";
import { getLending, saveLending } from "../client";
import type { LendingRecord } from "../model";

// The global motion stub remounts dialog inputs on every keystroke.
vi.unmock("framer-motion");
vi.mock("../client", () => ({ getLending: vi.fn(), saveLending: vi.fn() }));

const borrower = { _id: "person", name: "Asha", label: "Asha" };
const open: LendingRecord = {
  _id: "loan",
  payload: {
    borrower_id: borrower._id,
    borrower_name: "Former name",
    principal: 100000,
    lent_on: "2025-01-01",
    due_on: "2025-02-01",
    note: "Train tickets",
    repayments: [
      { id: "first", paid_on: "2025-01-02", amount: 38275, note: "UPI" },
    ],
  },
};
const settled: LendingRecord = {
  _id: "other",
  payload: {
    ...open.payload,
    note: "Books",
    repayments: [{ id: "other", paid_on: "2025-01-05", amount: 100000 }],
  },
};

describe("Lending portfolio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLending).mockResolvedValue({
      borrowers: [borrower],
      loans: [open, settled],
    });
  });

  it("keeps portfolio totals independent of search and status and counts each person once", async () => {
    render(<LendingAdminView />);
    const summary = within(
      await screen.findByRole("region", { name: "Lending summary" }),
    );
    expect(summary.getByText(/1 borrower/)).toBeVisible();
    expect(summary.getByText("₹2,000.00")).toBeVisible();
    expect(summary.getByText("₹1,382.75")).toBeVisible();
    const summaryBar = summary.getByRole("progressbar", {
      name: "Total repaid",
    });
    expect(summaryBar).toHaveAttribute("aria-valuemin", "0");
    expect(summaryBar).toHaveAttribute("aria-valuemax", "100");
    expect(screen.getByText("Overdue")).toBeVisible();
    expect(screen.getByText("Repaid in full")).toBeVisible();
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "BOOKS" } });
    expect(screen.getByRole("status")).toHaveTextContent("1 loan found");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Asha" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Asha" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Open 1" }));
    expect(screen.getByRole("status")).toHaveTextContent("0 loans found");
    expect(screen.getByText("No matching loans")).toBeVisible();
    expect(summary.getByText("₹617.25")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(search).toHaveValue("");
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("previews the balance, blocks overpayment, and updates the loan after settlement", async () => {
    const payment = { id: "second", amount: 61725, paid_on: "2025-01-10" };
    vi.mocked(saveLending).mockResolvedValue({
      ...open,
      payload: {
        ...open.payload,
        repayments: [...open.payload.repayments, payment],
      },
    });
    render(<LendingAdminView />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Record repayment" }),
    );
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Asha")).toBeInTheDocument();
    const input = dialog.getByLabelText("Amount (₹)");
    fireEvent.change(input, { target: { value: "17.24" } });
    expect(dialog.getByText("₹600.01")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "617.26" } });
    const submit = dialog.getByRole("button", { name: "Record repayment" });
    fireEvent.click(submit);
    expect(dialog.getByRole("alert")).toHaveTextContent("exceeds");
    expect(saveLending).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Use full balance" }));
    expect(input).toHaveValue("617.25");
    fireEvent.change(dialog.getByLabelText("Repayment date"), {
      target: { value: payment.paid_on },
    });
    fireEvent.click(submit);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "repaid in full",
    );
    expect(saveLending).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 61725, paid_on: payment.paid_on }),
      open._id,
    );
    expect(screen.getByRole("button", { name: "Repaid 2" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Record repayment" }),
    ).toBeNull();
    expect(screen.getByText("100% repaid")).toBeVisible();
  });

  it("uses saved names for missing contacts and keeps repayments available", async () => {
    vi.mocked(getLending).mockResolvedValue({ borrowers: [], loans: [open] });
    render(<LendingAdminView />);
    expect(
      await screen.findByRole("heading", { name: "Former name" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "People" })).toHaveAttribute(
      "href",
      "/admin/people",
    );
    expect(screen.queryByRole("button", { name: "Record loan" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Record repayment" }),
    ).toBeVisible();
  });

  it("does not round a one-paise balance into full settlement", async () => {
    vi.mocked(getLending).mockResolvedValue({
      borrowers: [borrower],
      loans: [
        {
          ...open,
          payload: {
            ...open.payload,
            repayments: [
              {
                ...open.payload.repayments[0],
                amount: open.payload.principal - 1,
              },
            ],
          },
        },
      ],
    });
    render(<LendingAdminView />);
    expect(await screen.findByText(">99% repaid")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Record repayment" }),
    ).toBeVisible();
  });

  it("keeps People profiles read-only and shows payment notes in history", async () => {
    vi.mocked(getLending).mockResolvedValue({ borrowers: [], loans: [open] });
    render(<PersonLoans personId={borrower._id} />);
    expect(screen.getByRole("region", { name: "Lending" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading loans" })).toBeVisible();
    fireEvent.click(await screen.findByText(/Repayment history/));
    expect(screen.getByText("UPI")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Record repayment" }),
    ).toBeNull();
  });
});
