/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import CliDevicePage from "../page";

describe("CLI device login page", () => {
  let calls: { url: string; method?: string; body?: any }[];

  beforeEach(() => {
    vi.resetModules();
    calls = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const call = {
          url: input.toString(),
          method: init?.method ?? "GET",
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        };
        calls.push(call);
        return Promise.resolve({
          status: 200,
          ok: true,
          json: async () => ({
            success: true,
            data: { state: "approved" },
          }),
        });
      }),
    );
  });

  function setSearchParams(code: string | null, name: string | null) {
    vi.doMock("next/navigation", () => ({
      useSearchParams: () => {
        const params = new URLSearchParams();
        if (code !== null) params.set("code", code);
        if (name !== null) params.set("name", name);
        return params;
      },
    }));
  }

  async function typeCode(code: string) {
    fireEvent.change(await screen.findByLabelText("Device code"), {
      target: { value: code },
    });
  }

  it("rejects malformed codes (approve stays disabled)", async () => {
    setSearchParams(null, null);
    const { default: Page } = await import("../page");
    render(<Page />);
    await typeCode("ABC1-23");
    const approve = screen.getByRole("button", { name: /approve & mint/i });
    expect((approve as HTMLButtonElement).disabled).toBe(true);
    const deny = screen.getByRole("button", { name: "Deny" });
    expect((deny as HTMLButtonElement).disabled).toBe(true);
    expect(calls).toEqual([]);
  });

  it("prefills the code and name from the URL", async () => {
    setSearchParams("ABC-234", "cloud-box");
    const { default: Page } = await import("../page");
    render(<Page />);
    const input = (await screen.findByLabelText(
      "Device code",
    )) as HTMLInputElement;
    expect(input.value).toBe("ABC-234");
    const name = (await screen.findByLabelText(
      "Token name",
    )) as HTMLInputElement;
    expect(name.value).toBe("cloud-box");
  });

  it("approves: posts the code and token details to the admin endpoint", async () => {
    setSearchParams("ABC-234", "cloud-box");
    const { default: Page } = await import("../page");
    render(<Page />);
    fireEvent.click(
      await screen.findByRole("button", { name: /approve & mint/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Approved. The CLI picks up its token/i),
      ).toBeTruthy();
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      url: "/api/admin/cli-device/approve",
      method: "POST",
      body: {
        userCode: "ABC-234",
        name: "cloud-box",
        mode: "read",
        lifetimeDays: 90,
      },
    });
    // The response never contains token material to display.
    expect(document.body.textContent).not.toContain("lifeos_pat_");
  });

  it("denies: posts the code to the deny endpoint", async () => {
    setSearchParams("ABC-234", null);
    const { default: Page } = await import("../page");
    render(<Page />);
    await typeCode("ABC-234");
    fireEvent.click(screen.getByRole("button", { name: "Deny" }));

    await waitFor(() => {
      expect(
        screen.getByText(/Denied. The CLI has been told to stop/i),
      ).toBeTruthy();
    });
    expect(calls[0]).toMatchObject({
      url: "/api/admin/cli-device/deny",
      body: { userCode: "ABC-234" },
    });
  });

  it("surfaces the server's conflict reason (cap reached)", async () => {
    setSearchParams(null, null);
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
              message: "Token limit reached (10). Delete a token first.",
            },
          }),
        }),
      ),
    );
    render(<Page />);
    await typeCode("ABC-234");
    fireEvent.change(await screen.findByLabelText("Token name"), {
      target: { value: "cloud-box" },
    });
    fireEvent.click(screen.getByRole("button", { name: /approve & mint/i }));

    await waitFor(() => {
      expect(screen.getByText(/Token limit reached/i)).toBeTruthy();
    });
  });
});
