import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { navigationState } from "@/test/mocks/navigation";
import { getOrderedAdminModules } from "@/lib/admin-modules";
import AdminSidebar, { ADMIN_SIDEBAR_CACHE_KEY } from "../AdminSidebar";

function getModuleNames(modulesNav: HTMLElement) {
  return within(modulesNav)
    .getAllByRole("link")
    .map((link) => link.textContent?.trim())
    .filter((name): name is string => Boolean(name));
}

describe("AdminSidebar", () => {
  function createLocalStorageMock() {
    const store = new Map<string, string>();
    return {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;
  }

  beforeEach(() => {
    navigationState.pathname = "/admin/blog";
    global.fetch = vi
      .fn()
      .mockResolvedValue({ json: async () => ({ data: {} }) } as Response);
    document.head.innerHTML = "";
    Object.defineProperty(window, "localStorage", {
      value: createLocalStorageMock(),
      configurable: true,
    });
  });

  it("renders the default shell links and marks the active module", async () => {
    render(<AdminSidebar />);

    const mainNav = await screen.findByRole("navigation", {
      name: "Main navigation",
    });
    const modulesNav = await screen.findByRole("navigation", {
      name: "Modules",
    });
    const dashboardLinks = within(mainNav).getAllByRole("link", {
      name: "Dashboard",
    });
    const blogLinks = within(modulesNav).getAllByRole("link", { name: "Blog" });
    const systemSettingsLink = screen.getByRole("link", {
      name: "System Settings",
    });

    expect(dashboardLinks).toHaveLength(1);
    expect(dashboardLinks[0]).toHaveAttribute("href", "/admin");
    expect(blogLinks).toHaveLength(1);
    expect(blogLinks[0]).toHaveAttribute("aria-current", "page");
    expect(systemSettingsLink).toHaveAttribute("href", "/admin/settings");
    expect(
      screen.getByRole("heading", { level: 2, name: "Life OS" }),
    ).toBeInTheDocument();
  });

  it("keeps pinned modules first on this device after remount", async () => {
    const { unmount } = render(<AdminSidebar />);
    fireEvent.click(await screen.findByRole("button", { name: "Pin Blog" }));
    expect(
      getModuleNames(screen.getByRole("navigation", { name: "Modules" }))[0],
    ).toBe("Blog");
    unmount();
    render(<AdminSidebar />);
    fireEvent.click(await screen.findByRole("button", { name: "Unpin Blog" }));
    expect(
      getModuleNames(screen.getByRole("navigation", { name: "Modules" }))[0],
    ).toBe("Portfolio");
  });

  it("falls back to defaults when system config fetch fails", async () => {
    vi.mocked(global.fetch).mockRejectedValueOnce(new Error("system down"));
    render(<AdminSidebar />);

    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(
      await screen.findByRole("navigation", { name: "Main navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Life OS" }),
    ).toBeInTheDocument();
  });

  it("applies a custom title and excludes disabled modules", async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      json: async () =>
        ({
          data: {
            site_title: "Ops Console",
            moduleRegistry: {
              blog: { enabled: false, isPublic: false },
              expenses: { enabled: false, isPublic: false },
              portfolio: { enabled: true, isPublic: true },
            },
          },
        }) as const,
    } as Response);

    render(<AdminSidebar />);

    const modulesNav = await screen.findByRole("navigation", {
      name: "Modules",
    });

    expect(
      await screen.findByRole("heading", { level: 2, name: "Ops Console" }),
    ).toBeInTheDocument();
    expect(
      within(modulesNav).queryByRole("link", { name: "Blog" }),
    ).not.toBeInTheDocument();
    expect(
      within(modulesNav).queryByRole("link", { name: "Expenses" }),
    ).not.toBeInTheDocument();
    expect(
      within(modulesNav).getByRole("link", { name: "Portfolio" }),
    ).toBeInTheDocument();
  });

  it("uses cached order while loading then shows newly enabled modules immediately", async () => {
    window.localStorage.setItem(
      ADMIN_SIDEBAR_CACHE_KEY,
      JSON.stringify(["portfolio", "blog", "expenses"]),
    );

    let resolveConfig!: (value: Response | PromiseLike<Response>) => void;
    vi.mocked(global.fetch).mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveConfig = resolve as (
            value: Response | PromiseLike<Response>,
          ) => void;
        }) as Promise<Response>,
    );

    render(<AdminSidebar />);

    const modulesNav = await screen.findByRole("navigation", {
      name: "Modules",
    });
    expect(getModuleNames(modulesNav)).toEqual([
      "Portfolio",
      "Blog",
      "Expenses",
    ]);

    const nextConfig: {
      orderingStrategy: "name" | "custom" | "visits";
      moduleOrder: string[];
    } = {
      orderingStrategy: "name",
      moduleOrder: ["expenses", "blog", "portfolio", "recurring-expenses"],
    };
    resolveConfig({
      json: async () =>
        ({
          data: nextConfig,
        }) as const,
    } as Response);

    await waitFor(() => {
      expect(getModuleNames(modulesNav)).toEqual(
        getOrderedAdminModules(nextConfig).map((module) => module.name),
      );
      expect(
        within(modulesNav).getByRole("link", { name: "Notes" }),
      ).toHaveAttribute("href", "/admin/notes");
      expect(
        JSON.parse(
          window.localStorage.getItem(ADMIN_SIDEBAR_CACHE_KEY) || "[]",
        ),
      ).toEqual(
        getOrderedAdminModules({
          orderingStrategy: nextConfig.orderingStrategy,
          moduleOrder: nextConfig.moduleOrder,
        }).map((module) => module.key),
      );
    });
  });

  it.each(["tap", "Enter"])(
    "closes the mobile drawer after choosing Notes via search (%s)",
    async (method) => {
      render(<AdminSidebar />);
      fireEvent(window, new Event("open-mobile-sidebar"));
      const search = screen.getAllByRole("combobox", {
        name: "Search modules",
      })[0];
      fireEvent.change(search, { target: { value: "Notes" } });
      const option = screen.getByRole("option", { selected: true });
      expect(option).toHaveAttribute("href", "/admin/notes");
      if (method === "Enter") fireEvent.keyDown(search, { key: "Enter" });
      else {
        option.addEventListener("click", (event) => event.preventDefault());
        fireEvent.click(option);
      }
      await waitFor(() =>
        expect(
          screen.queryByLabelText("Close navigation menu"),
        ).not.toBeInTheDocument(),
      );
    },
  );

  it("updates favicon links when site_icon is configured", async () => {
    const iconLink = document.createElement("link");
    const appleLink = document.createElement("link");
    iconLink.rel = "icon";
    iconLink.href = "/old-icon.ico";
    appleLink.rel = "apple-touch-icon";
    appleLink.href = "/old-icon.png";
    document.head.append(iconLink, appleLink);

    vi.mocked(global.fetch).mockResolvedValue({
      json: async () =>
        ({
          data: {
            site_icon: "/assets/icons/site.ico",
          },
        }) as const,
    } as Response);

    render(<AdminSidebar />);

    await waitFor(() => {
      expect(iconLink.href).toContain("/assets/icons/site.ico");
      expect(appleLink.href).toContain("/assets/icons/site.ico");
    });
  });

  it("opens and closes the mobile sidebar on event and close button", async () => {
    render(<AdminSidebar />);

    expect(screen.getAllByRole("navigation", { name: "Modules" })).toHaveLength(
      1,
    );

    fireEvent(window, new Event("open-mobile-sidebar"));
    await waitFor(() => {
      expect(
        screen.getAllByRole("navigation", { name: "Modules" }),
      ).toHaveLength(2);
      expect(
        screen.getAllByRole("navigation", { name: "Main navigation" }),
      ).toHaveLength(2);
    });

    const closeButton = await screen.findByRole("button", {
      name: /close navigation menu/i,
    });
    fireEvent.click(closeButton);

    await waitFor(() => {
      expect(
        screen.getAllByRole("navigation", { name: "Modules" }),
      ).toHaveLength(1);
      expect(
        screen.getAllByRole("navigation", { name: "Main navigation" }),
      ).toHaveLength(1);
      expect(
        screen.queryByRole("button", { name: /close navigation menu/i }),
      ).not.toBeInTheDocument();
    });
  });

  it("uses modal dialog semantics, closes on Escape, and restores opener focus on mobile", async () => {
    const opener = document.createElement("button");
    opener.textContent = "Open navigation menu";
    document.body.appendChild(opener);
    opener.focus();

    try {
      render(<AdminSidebar />);
      // Wait for initial system config fetch so the framer-motion test proxy
      // doesn't remount the drawer after opening and drop focus to <body>.
      await waitFor(() => expect(global.fetch).toHaveBeenCalled());
      await screen.findByRole("navigation", { name: "Modules" });
      fireEvent(window, new Event("open-mobile-sidebar"));

      const drawer = await screen.findByRole("dialog", {
        name: "Navigation menu",
      });
      expect(drawer).toHaveAttribute("aria-modal", "true");
      expect(document.body.style.overflow).toBe("hidden");
      expect(
        within(drawer).getByRole("button", { name: "Close navigation menu" }),
      ).toHaveFocus();

      const search = within(drawer).getByRole("combobox", {
        name: "Search modules",
      });
      fireEvent.focus(search);
      fireEvent.change(search, { target: { value: "Notes" } });
      expect(search).toHaveAttribute("aria-expanded", "true");

      // First Escape dismisses search results without closing the drawer.
      fireEvent.keyDown(search, { key: "Escape" });
      expect(search).toHaveAttribute("aria-expanded", "false");
      expect(
        screen.getByRole("dialog", { name: "Navigation menu" }),
      ).toBeInTheDocument();

      // Next Escape closes the drawer, unlocks scroll, and restores opener focus.
      fireEvent.keyDown(window, { key: "Escape" });
      await waitFor(() =>
        expect(
          screen.queryByRole("dialog", { name: "Navigation menu" }),
        ).not.toBeInTheDocument(),
      );
      expect(document.body.style.overflow).toBe("");
      expect(opener).toHaveFocus();
    } finally {
      opener.remove();
    }
  });

  it("calls logout endpoint when the sidebar logout action is used", async () => {
    const fetchMock = vi.spyOn(global, "fetch");
    render(<AdminSidebar />);

    const logoutButton = await screen.findByRole("button", { name: /logout/i });
    fireEvent.click(logoutButton);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", {
        method: "POST",
      }),
    );
  });
});
