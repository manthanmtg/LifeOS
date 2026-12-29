import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { invalidateSystem } from "@/lib/fetch-system";
import { navigationState } from "@/test/mocks/navigation";
import SettingsPage from "../page";

const setTheme = vi.fn();

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "one-dark", setTheme }),
}));

vi.mock("@/components/settings/AboutSettingsTab", () => ({
  AboutSettingsTab: () => <section>About Life OS</section>,
}));

vi.mock("@/components/settings/NotificationSettingsTab", () => ({
  NotificationSettingsTab: () => <section>Notifications settings</section>,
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
  },
}));

const response = (data: unknown) =>
  ({
    json: async () => data,
  }) as Response;

const systemConfig = {
  active_theme: "one-dark",
  color_mode: "dark",
  site_title: "Life OS",
  moduleRegistry: {
    expenses: { enabled: true, isPublic: false },
  },
  moduleOrder: ["expenses"],
};

describe("SettingsPage", () => {
  beforeEach(() => {
    invalidateSystem();
    setTheme.mockClear();
    global.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url === "/api/system") {
        return Promise.resolve(response({ data: systemConfig }));
      }

      if (url === "/api/db-stats") {
        return Promise.resolve(response({ success: true, data: null }));
      }

      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
  });

  it("registers About as the last settings tab with ARIA tab semantics", async () => {
    render(<SettingsPage />);

    const tabList = await screen.findByRole("tablist", {
      name: /settings sections/i,
    });
    const tabs = within(tabList).getAllByRole("tab");

    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Themes",
      "Modules",
      "Branding",
      "Notifications",
      "CLI",
      "Data",
      "About",
    ]);

    const themesTab = within(tabList).getByRole("tab", { name: "Themes" });
    const themesPanel = screen.getByRole("tabpanel", { name: "Themes" });

    expect(themesTab).toHaveAttribute("aria-selected", "true");
    expect(themesTab).toHaveAttribute("aria-controls", themesPanel.id);
    expect(themesPanel).toHaveAttribute("aria-labelledby", themesTab.id);
  });

  it("selects About from the query string without fetching database stats", async () => {
    navigationState.searchParams = new URLSearchParams("tab=about");

    render(<SettingsPage />);

    const aboutTab = screen.getByRole("tab", { name: "About" });

    await waitFor(() =>
      expect(aboutTab).toHaveAttribute("aria-selected", "true"),
    );
    expect(screen.getByRole("tabpanel", { name: "About" })).toHaveTextContent(
      "About Life OS",
    );
    expect(global.fetch).not.toHaveBeenCalledWith("/api/db-stats");
  });

  it("syncs section selections with the URL and responds to history navigation", async () => {
    navigationState.searchParams = new URLSearchParams("tab=modules&keep=1");
    const { rerender } = render(<SettingsPage />);
    const picker = screen.getByRole("combobox", { name: "Settings section" });
    expect(picker).toHaveValue("modules");
    const search = screen.getByRole("searchbox", { name: "Search modules" });
    fireEvent.change(search, { target: { value: "unmatched" } });
    expect(await screen.findByText(/No modules match/)).toBeVisible();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "finance" },
    });
    expect(
      screen.getByRole("button", { name: "Disable Expenses module" }),
    ).toBeVisible();
    fireEvent.change(picker, { target: { value: "about" } });
    expect(window.location.search).toBe("?tab=about&keep=1");
    navigationState.searchParams = new URLSearchParams(window.location.search);
    rerender(<SettingsPage />);
    expect(picker).toHaveValue("about");
    navigationState.searchParams = new URLSearchParams();
    rerender(<SettingsPage />);
    expect(picker).toHaveValue("themes");
  });

  it("resizes icon uploads and previews the server URL without treating it as custom input", async () => {
    navigationState.searchParams = new URLSearchParams("tab=branding");
    const storedIcon = "/api/site-icon?v=123456";
    const png = "data:image/png;base64,AQID";
    const drawImage = vi.fn();
    const revoke = vi.fn();
    vi.stubGlobal(
      "URL",
      class extends URL {
        static createObjectURL = () => "blob:test";
        static revokeObjectURL = revoke;
      },
    );
    vi.stubGlobal(
      "Image",
      class {
        naturalWidth = 900;
        naturalHeight = 450;
        decode = async () => {};
      },
    );
    const context = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    const encode = vi
      .spyOn(HTMLCanvasElement.prototype, "toDataURL")
      .mockReturnValue(png);
    try {
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(response({ data: systemConfig }))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: { ...systemConfig, site_icon: storedIcon },
          }),
        } as Response);
      render(<SettingsPage />);
      await screen.findByDisplayValue("Life OS");
      fireEvent.drop(
        screen.getByRole("button", { name: "Upload custom icon" }),
        {
          dataTransfer: {
            files: [new File(["logo"], "logo.svg", { type: "image/svg+xml" })],
          },
        },
      );
      await waitFor(() =>
        expect(global.fetch).toHaveBeenCalledWith(
          "/api/system",
          expect.objectContaining({
            method: "PUT",
            body: JSON.stringify({ site_icon: png }),
          }),
        ),
      );
      expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 45, 180, 90);
      expect(revoke).toHaveBeenCalledWith("blob:test");
      await waitFor(() =>
        expect(screen.getByAltText("Current favicon")).toHaveAttribute(
          "src",
          storedIcon,
        ),
      );
      expect(screen.getByLabelText("Or paste image URL")).toHaveValue("");
    } finally {
      context.mockRestore();
      encode.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("shows a structured loading skeleton in the Modules tab until system config resolves", async () => {
    navigationState.searchParams = new URLSearchParams("tab=modules");
    let resolveSystem!: (value: Response) => void;
    vi.mocked(global.fetch).mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveSystem = resolve;
        }),
    );

    render(<SettingsPage />);

    const status = screen.getByRole("status", { name: "Loading modules" });
    expect(status).toBeInTheDocument();
    expect(status).toHaveClass("motion-safe:animate-pulse");

    resolveSystem(
      response({
        data: { ...systemConfig, orderingStrategy: "alphabetical" },
      }),
    );

    expect(
      await screen.findByRole("button", { name: "Disable Expenses module" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("status", { name: "Loading modules" }),
    ).not.toBeInTheDocument();
  });

  it("shows an accessible shimmer skeleton in the module info modal and clears it on failure", async () => {
    navigationState.searchParams = new URLSearchParams("tab=modules");
    let rejectInfo!: (reason?: unknown) => void;
    vi.mocked(global.fetch).mockImplementation((input: RequestInfo | URL) => {
      const url = input.toString();
      if (url === "/api/system") {
        return Promise.resolve(
          response({
            data: { ...systemConfig, orderingStrategy: "alphabetical" },
          }),
        );
      }
      if (url === "/api/module-info/expenses") {
        return new Promise<Response>((_resolve, reject) => {
          rejectInfo = reject;
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    render(<SettingsPage />);

    const infoTrigger = await screen.findByRole("button", {
      name: /^Expenses/i,
    });
    fireEvent.click(infoTrigger);

    const status = screen.getByRole("status", {
      name: "Loading module information",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).not.toHaveClass("animate-pulse");
    expect(
      status.querySelector(
        ".motion-safe\\:animate-\\[shimmer_1\\.5s_infinite\\]",
      ),
    ).not.toBeNull();

    rejectInfo(new Error("network down"));

    expect(await screen.findByText(/Failed to load module info/)).toBeVisible();
    expect(
      screen.queryByRole("status", { name: "Loading module information" }),
    ).not.toBeInTheDocument();
  });

  it("keeps database statistics isolated to the Data tab", async () => {
    const { rerender } = render(<SettingsPage />);

    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    expect(window.location.search).toBe("?tab=data");
    navigationState.searchParams = new URLSearchParams(window.location.search);
    rerender(<SettingsPage />);

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith("/api/db-stats"),
    );
    fireEvent.click(screen.getByRole("tab", { name: "About" }));
    navigationState.searchParams = new URLSearchParams(window.location.search);
    rerender(<SettingsPage />);

    expect(
      vi
        .mocked(global.fetch)
        .mock.calls.filter(([input]) => input.toString() === "/api/db-stats"),
    ).toHaveLength(1);
  });
});
