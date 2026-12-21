import { invalidateSystem } from "@/lib/fetch-system";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminDashboard from "../page";

vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<unknown>) => {
    const modulePath = loader.toString().match(/modules\/([^/]+)\/Widget/)?.[1];
    const MockWidget = () =>
      modulePath ? <div data-testid={`widget-${modulePath}`} /> : null;
    return MockWidget;
  },
}));

vi.mock("@/registry", () => ({
  moduleRegistry: {
    expenses: {
      name: "Expenses",
      icon: "DollarSign",
      defaultPublic: false,
      contentType: "expense",
      description: "Track spending.",
      tags: ["finance"],
    },
    blog: {
      name: "Blog",
      icon: "FileText",
      defaultPublic: true,
      contentType: "blog_post",
      description: "Write posts.",
      tags: ["writing"],
    },
    "shopping-list": {
      name: "Shopping List",
      icon: "ShoppingBag",
      defaultPublic: false,
      contentType: "shopping_list",
      description: "Shared purchase lists.",
      tags: ["groceries"],
    },
  },
}));

describe("AdminDashboard", () => {
  beforeEach(() => {
    invalidateSystem();
    global.fetch = vi.fn().mockResolvedValue({
      json: async () => ({
        data: {
          moduleRegistry: {
            expenses: { enabled: true, isPublic: false },
            blog: { enabled: true, isPublic: true },
            "shopping-list": { enabled: true, isPublic: false },
          },
          widgetRegistry: {
            expenses: true,
            blog: false,
            "shopping-list": true,
          },
          moduleOrder: ["expenses", "blog", "shopping-list"],
        },
      }),
    } as Response);
  });

  it("shares settings with search and exposes all dashboard views on mobile", async () => {
    render(<AdminDashboard />);
    const picker = await screen.findByRole("combobox", {
      name: "Dashboard view",
    });
    expect(picker.querySelectorAll("option")).toHaveLength(6);
    fireEvent.change(picker, { target: { value: "4" } });
    expect(
      screen.getByRole("button", { name: "Productivity" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      vi
        .mocked(global.fetch)
        .mock.calls.filter(([url]) => url === "/api/system"),
    ).toHaveLength(1);
  });

  it("gives dashboard customization switches accessible names", async () => {
    render(<AdminDashboard />);

    fireEvent.click(
      screen.getByRole("button", { name: /customize dashboard/i }),
    );

    await waitFor(() =>
      expect(screen.getByText("Layout Configuration")).toBeInTheDocument(),
    );

    expect(
      screen.getByRole("switch", { name: "Show Expenses widget" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("switch", { name: "Show Blog widget" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("groups dashboard customization controls in a labelled list", async () => {
    render(<AdminDashboard />);

    fireEvent.click(
      screen.getByRole("button", { name: /customize dashboard/i }),
    );

    const widgetList = await screen.findByRole("list", {
      name: /dashboard widgets/i,
    });

    expect(widgetList).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("renders the shopping list widget when enabled", async () => {
    render(<AdminDashboard />);

    await waitFor(() =>
      expect(screen.getByTestId("widget-shopping-list")).toBeInTheDocument(),
    );
  });

  it("discards canceled visibility changes and preserves the draft on a failed save", async () => {
    render(<AdminDashboard />);
    const customize = () =>
      fireEvent.click(
        screen.getByRole("button", { name: /customize dashboard/i }),
      );
    const toggle = () =>
      screen.findByRole("switch", { name: "Show Expenses widget" });
    customize();
    fireEvent.click(await toggle());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    customize();
    expect(await toggle()).toHaveAttribute("aria-checked", "true");
    fireEvent.click(await toggle());
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response("failed", { status: 500 }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save layout" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "could not be saved",
    );
    expect(await toggle()).toHaveAttribute("aria-checked", "false");
  });
  it("hides loaded tiles and quick capture during screen sharing", async () => {
    render(<AdminDashboard />);
    await screen.findByTestId("widget-shopping-list");
    fireEvent.click(screen.getByRole("button", { name: "Privacy mode" }));
    expect(
      screen.queryByTestId("widget-shopping-list"),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quick add" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Privacy mode" }));
    expect(
      await screen.findByTestId("widget-shopping-list"),
    ).toBeInTheDocument();
  });
});
