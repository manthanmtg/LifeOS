/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CliAccessSettings } from "../CliAccessSettings";

const REVOKED_METADATA = {
  state: "revoked",
  generationId: "gen-revoked-tombstone",
  mode: "write",
  createdAt: "2026-12-05T12:25:00.000Z",
  expiresAt: "2027-01-04T12:25:00.000Z",
  lastUsedAt: "2026-12-05T12:25:00.000Z",
};

const ACTIVE_METADATA = {
  ...REVOKED_METADATA,
  state: "active",
};

const INSTALL_INFO = {
  version: "1.0.0a1",
  wheelUrl: "https://example.com/cli/lifeoscli-1.0.0a1-py3-none-any.whl",
  installCommand:
    "pipx install https://example.com/cli/lifeoscli-1.0.0a1-py3-none-any.whl",
  altInstallCommand:
    "python -m pip install https://example.com/cli/lifeoscli-1.0.0a1-py3-none-any.whl",
  wheelSha256: "a".repeat(64),
};

describe("CliAccessSettings token issuance", () => {
  let postBody: any;
  let postResponse: () => any;

  const json = (data: unknown) => ({
    json: async () => data,
    ok: true,
    status: 200,
  });

  beforeEach(() => {
    postBody = null;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = input.toString();
        if (url === "/api/cli/install-info") {
          return Promise.resolve(json({ success: true, data: INSTALL_INFO }));
        }
        if (init?.method === "POST") {
          postBody = JSON.parse(String(init.body));
          return Promise.resolve(postResponse());
        }
        // GET metadata: the smoke test left a revoked tombstone.
        return Promise.resolve(json({ success: true, data: REVOKED_METADATA }));
      }),
    );
    postResponse = () => ({
      status: 201,
      ok: true,
      json: async () => ({
        success: true,
        data: {
          metadata: { ...ACTIVE_METADATA },
          token: "lifeos_pat_newtoken",
        },
      }),
    });
  });

  it("clicking Create token on a revoked tombstone rotates with the observed generation", async () => {
    render(<CliAccessSettings />);

    const button = await screen.findByRole("button", { name: /create token/i });
    fireEvent.click(button);

    await waitFor(() => {
      expect(postBody).toEqual({
        mode: "read",
        lifetimeDays: 90,
        expectedGeneration: "gen-revoked-tombstone",
      });
    });

    // The one-time reveal appears instead of nothing happening.
    await waitFor(() => {
      expect(screen.getByLabelText("Personal access token")).toHaveValue(
        "lifeos_pat_newtoken",
      );
    });
  });

  it("surfaces the server's conflict reason instead of failing silently", async () => {
    postResponse = () => ({
      status: 409,
      ok: false,
      json: async () => ({
        success: false,
        error: {
          code: "CONFLICT",
          message:
            "The credential changed since it was last observed. Reload and retry.",
        },
      }),
    });

    render(<CliAccessSettings />);
    fireEvent.click(
      await screen.findByRole("button", { name: /create token/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/credential changed since it was last observed/i),
      ).toBeTruthy();
    });
  });
});
