import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import WarrantyAdminView from "../AdminView";

// The global motion mock remounts dialog children on every render, losing form drafts.
vi.unmock("framer-motion");

describe("WarrantyAdminView", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: { items: [], total: 0 } }),
      }),
    );
  });

  it("shows an empty private warranty workspace with a clear add action", async () => {
    render(<WarrantyAdminView />);

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Warranty" }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Add warranty item" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText("No warranty items yet")).toBeInTheDocument(),
    );
  });

  it("edits an existing item's details and coverage", async () => {
    const item = {
      _id: "warranty-1",
      payload: {
        name: "Laptop",
        category: "electronics",
        brand: "Acme",
        model: "Pro 13",
        location: "Study",
        purchase_date: "2026-01-10",
        currency: "INR",
        ownership_status: "owned",
        archived: false,
        revision: 1,
        coverages: [
          {
            id: "coverage-1",
            label: "Manufacturer warranty",
            start_date: "2026-01-10",
            end_date: "2027-01-10",
          },
        ],
        service_history: [],
      },
    };
    const updated = {
      ...item,
      payload: {
        ...item.payload,
        name: "Work laptop",
        revision: 2,
        coverages: [
          {
            ...item.payload.coverages[0],
            end_date: "2028-01-10",
          },
        ],
      },
    };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/documents")) {
        return { ok: true, json: async () => ({ data: { documents: [] } }) };
      }
      if (init?.method === "PUT") {
        return { ok: true, json: async () => ({ data: updated }) };
      }
      return { ok: true, json: async () => ({ data: { items: [item] } }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<WarrantyAdminView />);

    fireEvent.click(
      (await screen.findByText("Laptop")).closest(
        "button",
      ) as HTMLButtonElement,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit details" }),
    );
    fireEvent.change(screen.getByLabelText("Item name"), {
      target: { value: "Work laptop" },
    });
    fireEvent.change(screen.getByLabelText("Coverage 1 end"), {
      target: { value: "2028-01-10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Work laptop" }),
      ).toBeInTheDocument(),
    );
    const updateCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === "/api/warranty/warranty-1" &&
        (init as RequestInit | undefined)?.method === "PUT",
    );
    expect(
      JSON.parse((updateCall?.[1] as RequestInit).body as string),
    ).toMatchObject({
      revision: 1,
      payload: {
        name: "Work laptop",
        coverages: [{ end_date: "2028-01-10" }],
      },
    });
  });

  it("shows a readable status for active, expiring, and expired coverage", async () => {
    const dateFromToday = (days: number) => {
      const date = new Date();
      date.setDate(date.getDate() + days);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/documents")) {
        return { ok: true, json: async () => ({ data: { documents: [] } }) };
      }

      return {
        ok: true,
        json: async () => ({
          data: {
            items: [
              {
                _id: "warranty-coverage-status",
                payload: {
                  name: "Dishwasher",
                  category: "appliance",
                  currency: "INR",
                  ownership_status: "owned",
                  archived: false,
                  revision: 1,
                  warranty_key: "dishwasher",
                  coverages: [
                    {
                      id: "active",
                      label: "Extended cover",
                      end_date: dateFromToday(15),
                    },
                    {
                      id: "expired",
                      label: "Brand warranty",
                      end_date: dateFromToday(-10),
                    },
                    {
                      id: "unknown",
                      label: "Parts cover",
                    },
                  ],
                  service_history: [],
                },
              },
            ],
          },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<WarrantyAdminView />);
    await screen.findByText("Dishwasher");
    expect(
      screen.getByRole("region", { name: "Items covered" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Upcoming expiries" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Inventory" }),
    ).toBeInTheDocument();
    const filtersToggle = screen.getByRole("button", { name: "Filters" });
    expect(filtersToggle).toHaveAttribute(
      "aria-controls",
      "warranty-inventory-filters",
    );
    expect(
      document.getElementById("warranty-inventory-filters"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText("Dishwasher").closest("button")!);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    expect(screen.getByText("Expires in 15 days")).toBeInTheDocument();
    expect(screen.getByText("Expired 10 days ago")).toBeInTheDocument();
    expect(screen.getByText("No expiry date")).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Coverage" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Documents" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Service history" }),
    ).toBeInTheDocument();
    // Coverage without a start date should not expose a misleading progressbar.
    expect(
      screen.queryByRole("progressbar", { name: "Extended cover remaining" }),
    ).not.toBeInTheDocument();
  });

  it("exposes accessible progressbar attributes for coverage with start and end dates", async () => {
    const dateFromToday = (days: number) => {
      const date = new Date();
      date.setDate(date.getDate() + days);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/documents")) {
        return { ok: true, json: async () => ({ data: { documents: [] } }) };
      }

      return {
        ok: true,
        json: async () => ({
          data: {
            items: [
              {
                _id: "warranty-progress",
                payload: {
                  name: "Fridge",
                  category: "appliance",
                  currency: "INR",
                  ownership_status: "owned",
                  archived: false,
                  revision: 1,
                  coverages: [
                    {
                      id: "c1",
                      label: "Manufacturer warranty",
                      start_date: dateFromToday(-50),
                      end_date: dateFromToday(50),
                    },
                  ],
                  service_history: [],
                },
              },
            ],
          },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<WarrantyAdminView />);
    fireEvent.click((await screen.findByText("Fridge")).closest("button")!);

    const bar = await screen.findByRole("progressbar", {
      name: "Manufacturer warranty remaining",
    });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuenow", "50");
  });

  it("opens a loading preview immediately while the document is downloading", async () => {
    const item = {
      _id: "warranty-preview",
      payload: {
        name: "Dishwasher",
        category: "appliance",
        currency: "INR",
        ownership_status: "owned",
        archived: false,
        revision: 1,
        warranty_key: "dishwasher",
        coverages: [],
        service_history: [],
      },
    };
    const document = {
      _id: "document-preview",
      payload: {
        filename: "receipt.pdf",
        content_type: "application/pdf",
        size: 2048,
        kind: "receipt",
      },
    };
    const fetchMock = vi.fn((url: string) => {
      if (url.endsWith("/documents")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { documents: [document] } }),
        });
      }
      if (url.endsWith(`/documents/${document._id}`)) {
        return new Promise(() => undefined);
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ data: { items: [item] } }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<WarrantyAdminView />);
    fireEvent.click((await screen.findByText("Dishwasher")).closest("button")!);
    await screen.findByRole("button", { name: "View receipt.pdf" });

    fireEvent.click(screen.getByRole("button", { name: "View receipt.pdf" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading receipt.pdf" }),
    ).toBeInTheDocument();
  });

  it("highlights the selected item, displays item metadata, and resets documents when switching items", async () => {
    const firstItem = {
      _id: "warranty-1",
      payload: {
        name: "Laptop",
        category: "computer",
        brand: "Acme",
        model: "Pro 13",
        location: "Study",
        purchase_date: "2026-01-10",
        currency: "INR",
        ownership_status: "owned",
        archived: false,
        revision: 1,
        warranty_key: "laptop",
        coverages: [],
        service_history: [],
      },
    };
    const secondItem = {
      _id: "warranty-2",
      payload: {
        name: "Kettle",
        category: "appliance",
        currency: "INR",
        ownership_status: "sold",
        archived: false,
        revision: 1,
        warranty_key: "kettle",
        coverages: [],
        service_history: [],
      },
    };
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/warranty/warranty-1/documents") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: {
              documents: [
                {
                  _id: "doc-1",
                  payload: {
                    filename: "laptop-invoice.pdf",
                    content_type: "application/pdf",
                    size: 1024,
                    kind: "receipt",
                  },
                },
              ],
            },
          }),
        });
      }
      if (url === "/api/warranty/warranty-2/documents") {
        return new Promise(() => undefined);
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ data: { items: [firstItem, secondItem] } }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<WarrantyAdminView />);

    const firstButton = (await screen.findByText("Laptop")).closest(
      "button",
    ) as HTMLButtonElement;
    const secondButton = screen
      .getByText("Kettle")
      .closest("button") as HTMLButtonElement;

    fireEvent.click(firstButton);
    expect(firstButton).toHaveAttribute("aria-pressed", "true");
    expect(secondButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Study")).toBeInTheDocument();
    expect(screen.getByText("Purchased 2026-01-10")).toBeInTheDocument();
    await screen.findByText("laptop-invoice.pdf");

    fireEvent.click(secondButton);
    expect(secondButton).toHaveAttribute("aria-pressed", "true");
    expect(firstButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("sold")).toBeInTheDocument();
    expect(screen.queryByText("laptop-invoice.pdf")).not.toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading documents" }),
    ).toBeInTheDocument();
  });
  it("searches across pages, retries document failures and retains edits on conflict", async () => {
    const row = (name: string, serial_number: string) => ({
      _id: name,
      payload: {
        name,
        serial_number,
        category: "other",
        ownership_status: "owned",
        currency: "INR",
        revision: 1,
        coverages: [],
        service_history: [],
      },
    });
    let docs = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "PUT")
          return {
            ok: false,
            status: 409,
            json: async () => ({ error: "Revision conflict" }),
          };
        if (url.endsWith("/documents"))
          return {
            ok: ++docs > 1,
            json: async () => ({ data: { documents: [] } }),
          };
        const second = url.endsWith("page=2");
        return {
          ok: true,
          json: async () => ({
            data: {
              totalPages: 2,
              items: second ? [row("Oven", "OT-45")] : [row("Phone", "P-1")],
            },
          }),
        };
      }),
    );
    render(<WarrantyAdminView />);
    const search = await screen.findByLabelText("Search warranty items");
    expect(screen.getByText("Phone")).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "ot-45" } });
    expect(screen.queryByText("Phone")).not.toBeInTheDocument();
    expect(docs).toBe(0);
    fireEvent.click(screen.getByText("Oven").closest("button")!);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Retry" }),
      ).not.toBeInTheDocument(),
    );
    expect(docs).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "Edit details" }));
    fireEvent.change(screen.getByLabelText("Item name"), {
      target: { value: "Kitchen oven" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Revision conflict")).toBeInTheDocument();
    expect(screen.getByLabelText("Item name")).toHaveValue("Kitchen oven");
  });
});
