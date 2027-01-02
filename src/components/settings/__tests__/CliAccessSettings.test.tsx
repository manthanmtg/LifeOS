// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CliAccessSettings } from "../CliAccessSettings";

const INSTALL_INFO = {
  version: "1.2.0a1",
  wheelUrl: "https://example.com/cli/lifeos-1.2.0a1-py3-none-any.whl",
  installCommand:
    "pipx install https://example.com/cli/lifeos-1.2.0a1-py3-none-any.whl",
  altInstallCommand:
    "python -m pip install https://example.com/cli/lifeos-1.2.0a1-py3-none-any.whl",
  wheelSha256: "a".repeat(64),
};

const ACTIVE_TOKEN = {
  tokenId: "tok-active",
  name: "cron",
  state: "active",
  mode: "read",
  createdAt: "2026-12-05T12:25:00.000Z",
  expiresAt: "2027-01-04T12:25:00.000Z",
  revokedAt: null,
  lastUsedAt: "2026-12-05T12:25:00.000Z",
};

const REVOKED_TOKEN = {
  tokenId: "tok-revoked",
  name: "old-job",
  state: "revoked",
  mode: "write",
  createdAt: "2026-11-01T00:00:00.000Z",
  expiresAt: "2027-01-01T00:00:00.000Z",
  revokedAt: "2026-12-01T00:00:00.000Z",
  lastUsedAt: null,
};

describe("CliAccessSettings token manager", () => {
  let calls: { url: string; method?: string; body?: unknown }[];
  let responses: (call: {
    url: string;
    method?: string;
  }) => ReturnType<typeof json>;

  const json = (data: unknown, status = 200) => ({
    json: async () => data,
    ok: status < 400,
    status,
  });

  beforeEach(() => {
    calls = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = input.toString();
        const method = init?.method ?? "GET";
        const call = {
          url,
          method,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        };
        calls.push(call);
        if (url === "/api/cli/install-info") {
          return Promise.resolve(json({ success: true, data: INSTALL_INFO }));
        }
        return Promise.resolve(responses(call));
      }),
    );
    // Default server truth: one active and one revoked token.
    responses = () =>
      json({ success: true, data: { tokens: [ACTIVE_TOKEN, REVOKED_TOKEN] } });
  });

  it("renders an accessible skeleton while loading and clears it on load", async () => {
    let resolveTokens!: (value: ReturnType<typeof json>) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = input.toString();
        if (url === "/api/cli/install-info") {
          return Promise.resolve(json({ success: true, data: INSTALL_INFO }));
        }
        return new Promise((resolve) => {
          resolveTokens = resolve;
        });
      }),
    );

    render(<CliAccessSettings />);
    const status = screen.getByRole("status", {
      name: /loading cli access settings/i,
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText(/loading\.\.\./i)).not.toBeInTheDocument();

    resolveTokens(
      json({ success: true, data: { tokens: [ACTIVE_TOKEN, REVOKED_TOKEN] } }),
    );
    expect(await screen.findByText("cron")).toBeTruthy();
    expect(
      screen.queryByRole("status", { name: /loading cli access settings/i }),
    ).not.toBeInTheDocument();
  });

  it("clears the loading skeleton and shows an error when loading fails", async () => {
    responses = () => json({ success: false }, 500);

    render(<CliAccessSettings />);
    expect(
      await screen.findByText(/could not load cli token state/i),
    ).toBeTruthy();
    expect(
      screen.queryByRole("status", { name: /loading cli access settings/i }),
    ).not.toBeInTheDocument();
  });

  it("renders every named token with its status", async () => {
    render(<CliAccessSettings />);

    expect(await screen.findByText("cron")).toBeTruthy();
    expect(screen.getByText("old-job")).toBeTruthy();
    expect(screen.getByText("active")).toBeTruthy();
    expect(screen.getByText("revoked")).toBeTruthy();
    // Counter reflects the cap accounting.
    expect(screen.getByText(/1 active · 2\/10 tokens/)).toBeTruthy();
  });

  it("creates a named token and reveals the plaintext exactly once", async () => {
    responses = (call) => {
      if (call.method === "POST" && call.url === "/api/admin/cli-token") {
        return json(
          {
            success: true,
            data: {
              metadata: { ...ACTIVE_TOKEN, tokenId: "tok-new", name: "backup" },
              token: "lifeos_pat_newtoken",
            },
          },
          201,
        );
      }
      return json({
        success: true,
        data: { tokens: [ACTIVE_TOKEN, REVOKED_TOKEN] },
      });
    };

    render(<CliAccessSettings />);
    fireEvent.change(await screen.findByLabelText("Token name"), {
      target: { value: "backup" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create token" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Personal access token")).toHaveValue(
        "lifeos_pat_newtoken",
      );
    });
    // The request carried the typed flags verbatim.
    const create = calls.find(
      (c) => c.method === "POST" && c.url === "/api/admin/cli-token",
    );
    expect(create?.body).toEqual({
      name: "backup",
      mode: "read",
      lifetimeDays: 90,
    });
  });

  it("surfaces the server's conflict reason instead of failing silently", async () => {
    responses = (call) => {
      if (call.method === "POST" && call.url === "/api/admin/cli-token") {
        return json(
          {
            success: false,
            error: {
              code: "CONFLICT",
              message: 'A token named "backup" already exists.',
            },
          },
          409,
        );
      }
      return json({
        success: true,
        data: { tokens: [ACTIVE_TOKEN, REVOKED_TOKEN] },
      });
    };

    render(<CliAccessSettings />);
    fireEvent.change(await screen.findByLabelText("Token name"), {
      target: { value: "backup" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create token" }));

    await waitFor(() => {
      expect(screen.getByText(/already exists/i)).toBeTruthy();
    });
  });

  it("rotates an active token after confirmation", async () => {
    responses = (call) => {
      if (call.url.includes("/rotate")) {
        return json(
          {
            success: true,
            data: {
              metadata: { ...ACTIVE_TOKEN },
              token: "lifeos_pat_newtoken",
            },
          },
          201,
        );
      }
      return json({
        success: true,
        data: { tokens: [ACTIVE_TOKEN, REVOKED_TOKEN] },
      });
    };

    render(<CliAccessSettings />);

    fireEvent.click(
      await screen.findByRole("button", { name: /rotate token cron/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /confirm rotate/i }));

    await waitFor(() => {
      const rotate = calls.find((c) => c.url.includes("/rotate"));
      expect(rotate).toBeTruthy();
      expect(rotate?.url).toBe("/api/admin/cli-token/tok-active/rotate");
      expect(rotate?.body).toEqual({ lifetimeDays: 90 });
    });
    await waitFor(() => {
      expect(screen.getByLabelText("Personal access token")).toHaveValue(
        "lifeos_pat_newtoken",
      );
    });
  });

  it("revokes an active token after confirmation and reloads the list", async () => {
    render(<CliAccessSettings />);

    fireEvent.click(
      await screen.findByRole("button", { name: /revoke token cron/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /confirm revoke/i }));

    await waitFor(() => {
      const revoke = calls.find((c) => c.url.includes("/revoke"));
      expect(revoke?.url).toBe("/api/admin/cli-token/tok-active/revoke");
    });
    // The list reloaded (a second GET happened after the revoke).
    await waitFor(() => {
      expect(
        calls.filter(
          (c) => c.url === "/api/admin/cli-token" && c.method === "GET",
        ).length,
      ).toBeGreaterThanOrEqual(2);
    });
  });

  it("deletes a revoked row after confirmation", async () => {
    render(<CliAccessSettings />);

    fireEvent.click(
      await screen.findByRole("button", { name: /delete token old-job/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /confirm delete/i }));

    await waitFor(() => {
      const removed = calls.find((c) => c.method === "DELETE");
      expect(removed?.url).toBe("/api/admin/cli-token/tok-revoked");
    });
  });

  it("keeps the create button disabled without a name", async () => {
    render(<CliAccessSettings />);
    const button = await screen.findByRole("button", { name: "Create token" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("links to the device approval page for cloud logins", async () => {
    render(<CliAccessSettings />);
    const link = await screen.findByRole("link", {
      name: /approve a device login/i,
    });
    expect(link.getAttribute("href")).toBe("/admin/cli/device");
  });
});
