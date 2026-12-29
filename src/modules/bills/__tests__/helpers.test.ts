import { describe, expect, it, vi } from "vitest";
import {
  formatAmount,
  formatBytes,
  formatDate,
  getAllDescendantFolderIds,
  getArchive,
  summarizeBills,
  filterBills,
  getBreadcrumbPath,
} from "../helpers";
import type { Bill, BillFolder } from "../types";

const bill = (id: string, folderId?: string): Bill => ({
  _id: id,
  module_type: "bill",
  is_public: false,
  payload: {
    name: `Bill ${id}`,
    bill_date: "2026-05-01T00:00:00.000Z",
    currency: "USD",
    folder_id: folderId,
    attachments: [],
  },
  created_at: "2026-05-01T00:00:00.000Z",
  updated_at: "2026-05-01T00:00:00.000Z",
});

const folder = (id: string, name: string, parentId?: string): BillFolder => ({
  _id: id,
  module_type: "bill_folder",
  is_public: false,
  payload: {
    name,
    parent_id: parentId,
  },
  created_at: "2026-05-01T00:00:00.000Z",
  updated_at: "2026-05-01T00:00:00.000Z",
});

describe("bill helpers", () => {
  it("formats ISO dates with a readable year", () => {
    expect(formatDate("2026-05-20T12:00:00.000Z")).toContain("2026");
  });

  it("formats bytes below one kilobyte", () => {
    expect(formatBytes(512)).toBe("512 B");
  });

  it("formats bytes as kilobytes and megabytes", () => {
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.5 MB");
  });

  it("counts descendants once and keeps unfiled records accessible", () => {
    const folders = [
      folder("root", "Root"),
      folder("child", "Child", "root"),
      folder("deep", "Deep", "child"),
    ];
    const bills = [
      bill("one"),
      bill("two", "deep"),
      bill("three", "root"),
      bill("four", "missing"),
    ];
    const archive = getArchive(bills, folders, null);
    expect(archive.scoped).toEqual(bills);
    expect(archive.counts.get("root")).toBe(2);
    expect(archive.counts.get("child")).toBe(1);
    expect(getArchive(bills, folders, "child").scoped).toEqual([bills[1]]);
    expect(getArchive(bills, folders, "root").scoped).toEqual([
      bills[1],
      bills[2],
    ]);
    expect(getArchive(bills, folders, "unfiled").scoped).toEqual([
      bills[0],
      bills[3],
    ]);
  });

  it("keeps zero amounts and groups totals by currency without counting missing amounts", () => {
    const usd = bill("usd"),
      inr = bill("inr"),
      free = bill("zero");
    usd.payload.amount = 12.25;
    inr.payload.amount = 76935;
    inr.payload.currency = "INR";
    free.payload.amount = 0;
    const records = [bill("none"), usd, inr, free];
    expect(summarizeBills(records)).toEqual({
      priced: 3,
      totals: ["$12.25", "₹76,935"],
    });
    expect(filterBills(records, "", "", "amount")).toEqual([
      inr,
      usd,
      free,
      records[0],
    ]);
    expect(records[0]._id).toBe("none");
  });

  it("reuses cached Intl.NumberFormat instances per currency", () => {
    const OriginalNumberFormat = Intl.NumberFormat;
    const spy = vi.spyOn(Intl, "NumberFormat").mockImplementation(function (
      ...args: ConstructorParameters<typeof Intl.NumberFormat>
    ) {
      return new OriginalNumberFormat(...args);
    } as typeof Intl.NumberFormat);
    try {
      expect(formatAmount(10, "EUR")).toBe("€10");
      expect(formatAmount(25.5, "EUR")).toBe("€25.5");
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("builds breadcrumb paths from root to the current folder", () => {
    const folders = [
      folder("root", "Root"),
      folder("child", "Child", "root"),
      folder("grandchild", "Grandchild", "child"),
    ];

    expect(getBreadcrumbPath(folders, "grandchild")).toEqual([
      { id: null, name: "All Bills" },
      { id: "root", name: "Root" },
      { id: "child", name: "Child" },
      { id: "grandchild", name: "Grandchild" },
    ]);
  });

  it("returns all descendant folder ids recursively", () => {
    const folders = [
      folder("root", "Root"),
      folder("child-a", "Child A", "root"),
      folder("child-b", "Child B", "root"),
      folder("grandchild", "Grandchild", "child-a"),
    ];

    expect(getAllDescendantFolderIds(folders, "root")).toEqual([
      "child-a",
      "grandchild",
      "child-b",
    ]);
  });

  it("stops at folder cycles without including the starting folder", () => {
    const folders = [
      folder("root", "Root", "child"),
      folder("child", "Child", "root"),
      folder("other", "Other", "child"),
    ];
    expect(getAllDescendantFolderIds(folders, "root")).toEqual([
      "child",
      "other",
    ]);
  });
});
