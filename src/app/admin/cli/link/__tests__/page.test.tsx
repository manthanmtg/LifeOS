/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import CliLinkPage from "../page";

const LOOPBACK = "http://127.0.0.1:49152/one-time-secret";
const REMOTE = "http://evil.example/steal";

const TOKEN = "lifeos_pat_secret";

function setupSearchParam(callback: string | null, name = "cron") {
  vi.doMock("next/navigation", () => ({
    useSearchParams: () => {
      const params = new URLSearchParams();
      if (callback !== null) params.set("callback", callback);
      if (name) params.set("name", name);
      return params;
    },
  }));
}

describe("CLI device approval page", () => {
  let calls: { url: string; method?: string; body?: any }[];

  beforeEach(() => {
    vi.resetModules();
    calls = [];
  });

  it("refuses non-loopback callbacks without creating anything", async () => {
    setupSearchParam(REMOTE);
    const { default: Page } = await import("../page");
    render(<Page />);

    expect(await screen.findByText("Refused")).toBeTruthy();
    expect(screen.getByText(/loopback interface/i)).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it("refuses https callbacks", async () => {
    setupSearchParam("https://127.0.0.1:49152/x");
    const { default: Page } = await import("../page");
    render(<Page />);
    expect(await screen.findByText("Refused")).toBeTruthy();
  });

  it("shows the refusal when the callback is missing", async () => {
    setupSearchParam(null);
    const { default: Page } = await import("../page");
    render(<Page />);
    expect(await screen.findByText(/Missing callback parameter/)).toBeTruthy();
  });

  it("approves: mints the named token and delivers it to loopback", async () => {
    setupSearchParam(LOOPBACK);
    const { default: Page } = await import("../page");
    const fetchSpy = vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = input.toString();
        const call = {
          url,
          method: init?.method ?? "GET",
          body: init?.body
            ? (() => {
                try {
                  return JSON.parse(String(init.body));
                } catch {
                  return String(init.body);
                }
              })()
            : undefined,
        };
        calls.push(call);
        if (url === "/api/admin/cli-token") {
          return Promise.resolve({
            status: 201,
            ok: true,
            json: async () => ({
              success: true,
              data: { token: TOKEN, metadata: { name: "cron" } },
            }),
          });
        }
        return Promise.resolve({ status: 200, ok: true, json: async () => "" });
      }),
    );

    render(<Page />);
    const input = await screen.findByLabelText("Token name");
    expect((input as HTMLInputElement).value).toBe("cron");
    fireEvent.click(screen.getByRole("button", { name: /approve & deliver/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Token delivered to the CLI and verified/i),
      ).toBeTruthy();
    });
    // The named token was created through the admin API…
    const create = calls.find((c) => c.url === "/api/admin/cli-token");
    expect(create?.body).toEqual({
      name: "cron",
      mode: "read",
      lifetimeDays: 90,
    });
    // …and delivered to the exact loopback callback.
    const delivery = calls.find((c) => c.url === LOOPBACK);
    expect(delivery?.body).toBe(`token=${encodeURIComponent(TOKEN)}`);
    // The token itself is never shown on the page.
    expect(document.body.textContent).not.toContain(TOKEN);
    void fetchSpy;
  });

  it("shows an error on delivery failure and never the token", async () => {
    setupSearchParam(LOOPBACK);
    const { default: Page } = await import("../page");
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = input.toString();
        if (url === "/api/admin/cli-token") {
          return Promise.resolve({
            status: 201,
            ok: true,
            json: async () => ({
              success: true,
              data: { token: TOKEN, metadata: { name: "cron" } },
            }),
          });
        }
        // Loopback receiver gone (CLI exited).
        return Promise.resolve({
          status: 404,
          ok: false,
          json: async () => "",
        });
      }),
    );

    render(<Page />);
    fireEvent.click(
      await screen.findByRole("button", { name: /approve & deliver/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/did not accept the token/i)).toBeTruthy();
    });
    expect(document.body.textContent).not.toContain(TOKEN);
  });

  it("surfaces the server's conflict reason (duplicate name)", async () => {
    setupSearchParam(LOOPBACK);
    const { default: Page } = await import("../page");
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          status: 409,
          ok: false,
          json: async () => ({
            success: false,
            error: {
              code: "CONFLICT",
              message: 'A token named "cron" already exists.',
            },
          }),
        }),
      ),
    );

    render(<Page />);
    fireEvent.click(
      await screen.findByRole("button", { name: /approve & deliver/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/already exists/i)).toBeTruthy();
    });
    expect(document.body.textContent).not.toContain(TOKEN);
  });
});
