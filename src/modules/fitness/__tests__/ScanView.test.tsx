import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { HealthTracker } from "../Tracker";

const save = vi.fn();
const create = vi.fn(() => ({ save }));
vi.mock("../scanPdf", () => ({ createScanPdf: create }));
vi.mock("../bodyModel", () => ({ drawBody: vi.fn() }));
vi.mock("../WeightTrend", () => ({ WeightTrend: () => null }));
vi.mock("../WeightHistory", () => ({ WeightHistory: () => null }));

afterEach(() => vi.clearAllMocks());
it("opens a chosen history scan, switches mass, rotates and downloads the generated report independently of the original file", async () => {
  const payload = {
    date: "2025-03-01",
    weight_kg: 76.2,
    segments: { left_arm: { lean_kg: 3.12, fat_kg: 0 } },
    attachment: {
      filename: "source.pdf",
      content_type: "application/pdf" as const,
    },
  };
  const download = vi.fn();
  render(
    <HealthTracker
      readings={[]}
      scans={[
        {
          _id: "latest",
          payload: { date: "2026-01-01", weight_kg: 80 },
          created_at: "",
        },
        { _id: "prior", payload, created_at: "" },
      ]}
      addWeight={vi.fn()}
      addBca={vi.fn()}
      editWeight={vi.fn()}
      editBca={vi.fn()}
      download={download}
      remove={vi.fn()}
    />,
  );
  const buttons = screen.getAllByRole("button", { name: "View" });
  fireEvent.click(buttons[1]);
  const report = within(
    screen.getByRole("dialog", { name: "Body composition report" }),
  );
  expect(report.getByText("3.12")).toBeInTheDocument();
  fireEvent.click(report.getByRole("button", { name: "Fat mass" }));
  expect(report.getByText("0")).toBeInTheDocument();
  const rotation = report.getByRole("slider");
  fireEvent.keyDown(rotation, { key: "ArrowLeft" });
  expect(rotation).toHaveAttribute("aria-valuenow", "345");
  fireEvent.click(report.getByRole("button", { name: "Download PDF" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith("BCA-2025-03-01.pdf"));
  expect(create).toHaveBeenCalledWith(payload);
  expect(download).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Original file" }));
  expect(download).toHaveBeenCalledWith("prior");
  fireEvent.click(buttons[0]);
  expect(screen.getByText(/No segmental readings/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith("BCA-2026-01-01.pdf"));
});
