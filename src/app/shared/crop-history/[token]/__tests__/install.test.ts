// @vitest-environment node
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, it, expect, vi, afterEach } from "vitest";
import { getDb } from "@/lib/mongodb";
import { authorize, resumeReader } from "@/lib/crop-history-sharing/state";
import {
  launchPath,
  launchCookie,
  pendingCookie,
  launchKey,
} from "@/lib/crop-history-sharing/launch";
import { HEAD } from "../remember/route";
import { GET, HEAD as probe } from "../../open/route";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/crop-history-sharing/state", () => ({
  authorize: vi.fn(),
  resumeReader: vi.fn(),
}));

const token = "a".repeat(43);
function remember(view: string, installed = false) {
  return HEAD(
    new Request(
      "https://example.org/shared/crop-history/" + token + "/remember",
      {
        method: "HEAD",
        headers: {
          "X-Reader-View": view,
          "X-Reader-Installed": installed ? "1" : "0",
        },
      },
    ),
    { params: Promise.resolve({ token }) },
  );
}
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe("Crop History installation", () => {
  it("has a standalone reader identity and correctly sized PNG icons", () => {
    const manifest = JSON.parse(
      readFileSync("public/crop-history/reader.webmanifest", "utf8"),
    );
    expect(manifest).toMatchObject({
      name: "Crop History",
      id: launchPath,
      start_url: launchPath,
      scope: "/shared/crop-history/",
      display: "standalone",
    });
    for (const size of [192, 512]) {
      const icon = manifest.icons.find(
        (i: { sizes: string }) => i.sizes === size + "x" + size,
      );
      expect(icon.type).toBe("image/png");
      const bytes = readFileSync("public" + icon.src);
      expect(bytes.toString("ascii", 1, 4)).toBe("PNG");
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
        size,
        size,
      ]);
    }
  });
  it("limits an ordinary visit to a session and scopes the installed credential to app launch", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.mocked(authorize).mockResolvedValue({
      crops: [],
      areas: [],
      includeNotes: false,
      revision: "r",
      epoch: "e",
    });
    const session = await remember("analytics");
    expect(session.cookies.get(pendingCookie)?.maxAge).toBeUndefined();
    expect(session.cookies.get(pendingCookie)?.sameSite).toBe("lax");
    expect(session.cookies.has(launchCookie)).toBe(false);
    expect(session.cookies.get(pendingCookie)?.value).toEqual(
      "analytics." + launchKey(token),
    );
    const app = await remember("easy", true);
    expect(app.cookies.get(launchCookie)).toMatchObject({
      value: "easy." + launchKey(token),
      path: launchPath,
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 31536000,
    });
    expect(app.headers.get("set-cookie")).not.toContain(token);
    expect(app.cookies.get(pendingCookie)?.maxAge).toBe(0);
  });
  it("persists a verified launch without depending on a browser install event", async () => {
    const credential = "easy." + launchKey(token);
    const request = new NextRequest("https://example.org" + launchPath, {
      headers: { cookie: pendingCookie + "=" + credential },
    });
    const target = "/shared/crop-history/" + token + "/easy";
    vi.mocked(resumeReader)
      .mockResolvedValueOnce(target)
      .mockResolvedValueOnce(null);
    const launch = await GET(request);
    expect(launch.status).toBe(307);
    expect(launch.headers.get("location")).toBe(target);
    expect(launch.headers.get("set-cookie")).toContain(
      launchCookie + "=" + credential,
    );
    expect(launch.headers.get("set-cookie")).toContain("Max-Age=31536000");
    const denied = await GET(request);
    expect(denied.headers.get("location")).toBe(launchPath + "/connect");
    expect(denied.headers.has("set-cookie")).toBe(false);
  });
  it("does not remember unavailable shares, accept custom redirect targets or launch without a cookie", async () => {
    vi.mocked(authorize).mockResolvedValue(null);
    expect((await remember("easy")).headers.has("set-cookie")).toBe(false);
    expect((await remember("//other.example")).status).toBe(404);
    expect(getDb).toHaveBeenCalledTimes(1);
    const missing = new NextRequest("https://example.org" + launchPath);
    expect((await GET(missing)).headers.get("location")).toBe(
      launchPath + "/connect",
    );
    expect((await probe(missing)).status).toBe(404);
    expect(resumeReader).not.toHaveBeenCalled();
  });
  it("checks legacy credentials on a same-site retry without exposing the report URL", async () => {
    const request = new NextRequest("https://example.org" + launchPath, {
      method: "HEAD",
      headers: { cookie: launchCookie + "=easy." + launchKey(token) },
    });
    vi.mocked(resumeReader)
      .mockResolvedValueOnce("/shared/crop-history/" + token + "/easy")
      .mockResolvedValueOnce(null);
    const retry = await probe(request);
    expect(retry.status).toBe(204);
    expect(retry.headers.has("location")).toBe(false);
    expect((await probe(request)).status).toBe(404);
  });
  it("falls back to the authorized install when the pending credential is stale", async () => {
    const credential = "easy." + launchKey(token);
    const request = new NextRequest("https://example.org" + launchPath, {
      headers: {
        cookie: pendingCookie + "=stale; " + launchCookie + "=" + credential,
      },
    });
    const target = "/shared/crop-history/" + token + "/easy";
    vi.mocked(resumeReader)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(target);
    const launch = await GET(request);
    expect(launch.headers.get("location")).toBe(target);
    expect(launch.headers.get("set-cookie")).toContain(
      launchCookie + "=" + credential,
    );
  });
});
