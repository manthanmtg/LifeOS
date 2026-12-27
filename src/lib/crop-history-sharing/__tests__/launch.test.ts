import { afterEach, describe, expect, it, vi } from "vitest";
import type { NextResponse } from "next/server";

vi.mock("server-only", () => ({}));

import {
  isReaderView,
  launchCookie,
  launchPath,
  pendingCookie,
  setLaunchCookie,
} from "../launch";

afterEach(() => vi.unstubAllEnvs());

describe("isReaderView", () => {
  it.each(["spreadsheet", "easy", "analytics"])("accepts %s", (view) => {
    expect(isReaderView(view)).toBe(true);
  });

  it.each([null, "", "Spreadsheet", "admin"])("rejects %s", (view) => {
    expect(isReaderView(view)).toBe(false);
  });
});

describe("setLaunchCookie", () => {
  it("sets a session cookie for a temporary launch", () => {
    vi.stubEnv("NODE_ENV", "test");
    const set = vi.fn();
    setLaunchCookie(
      { cookies: { set } } as unknown as NextResponse,
      "credential",
      false,
    );
    expect(set).toHaveBeenCalledOnce();
    expect(set).toHaveBeenCalledWith(pendingCookie, "credential", {
      httpOnly: true,
      path: launchPath,
      sameSite: "lax",
      secure: false,
    });
  });

  it("sets a persistent secure cookie and clears the pending cookie in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const set = vi.fn();
    setLaunchCookie(
      { cookies: { set } } as unknown as NextResponse,
      "credential",
      true,
    );
    const options = {
      httpOnly: true,
      path: launchPath,
      sameSite: "lax",
      secure: true,
    };
    expect(set).toHaveBeenCalledTimes(2);
    expect(set).toHaveBeenNthCalledWith(1, launchCookie, "credential", {
      ...options,
      maxAge: 365 * 24 * 60 * 60,
    });
    expect(set).toHaveBeenNthCalledWith(2, pendingCookie, "", {
      ...options,
      maxAge: 0,
    });
  });
});
