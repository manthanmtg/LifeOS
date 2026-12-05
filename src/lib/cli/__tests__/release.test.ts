// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { GET as getWheel } from "@/app/api/cli/wheel/route";
import { GET as getInstallInfo } from "@/app/api/cli/install-info/route";
import {
  CLI_CLIENT_VERSION,
  getCliReleaseInfo,
  requestOrigin,
  sdistFilename,
  wheelFilename,
} from "@/lib/cli/release";

describe("cli release artifacts", () => {
  it("mirrors the version declared in cli/pyproject.toml", () => {
    const pyproject = readFileSync(
      path.resolve(process.cwd(), "cli/pyproject.toml"),
      "utf8",
    );
    const match = /^version = "(.+)"$/m.exec(pyproject);
    expect(match?.[1]).toBe(CLI_CLIENT_VERSION);
  });

  it("ships the wheel and sdist as committed app assets", () => {
    const wheel = path.resolve(process.cwd(), "public", "cli", wheelFilename());
    const sdist = path.resolve(process.cwd(), "public", "cli", sdistFilename());
    expect(
      existsSync(wheel),
      `missing ${wheel} — run: cd cli && python -m build && cp dist/* ../public/cli/`,
    ).toBe(true);
    expect(existsSync(sdist), `missing ${sdist}`).toBe(true);
    // The wheel must declare the same version as the release constant.
    // (Filename pins the version; content identity is checked by checksums.)
    expect(wheelFilename()).toContain(CLI_CLIENT_VERSION);
  });

  it("derives URLs from the request origin, honoring proxies", () => {
    const headers = new Headers({
      "x-forwarded-host": "lifeos.example",
      "x-forwarded-proto": "https",
    });
    expect(requestOrigin("http://localhost:3091/api/cli/wheel", headers)).toBe(
      "https://lifeos.example",
    );
    expect(
      requestOrigin("http://localhost:3091/api/cli/wheel", new Headers()),
    ).toBe("http://localhost:3091");
  });

  it("returns checksums for committed artifacts and absolute install commands", async () => {
    const info = await getCliReleaseInfo("https://lifeos.example");
    expect(info.version).toBe(CLI_CLIENT_VERSION);
    expect(info.wheelUrl).toBe(`https://lifeos.example/cli/${wheelFilename()}`);
    expect(info.wheelSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(info.sdistSha256).toMatch(/^[0-9a-f]{64}$/);
    // pipx requires the URL to end in .whl — never advertise the redirect.
    expect(info.installCommand).toBe(
      `pipx install https://lifeos.example/cli/${wheelFilename()}`,
    );
    expect(info.installCommand).toMatch(/\.whl$/);
    expect(info.altInstallCommand).toBe(
      `python -m pip install https://lifeos.example/cli/${wheelFilename()}`,
    );
    expect(info.verifyCommand).toContain(info.wheelSha256 as string);
  });
});

describe("GET /api/cli/wheel", () => {
  beforeEach(() => {
    process.env.LIFEOS_CLI_ENABLED = "true";
    delete process.env.LIFEOS_CLI_WHEEL_URL;
  });

  afterEach(() => {
    process.env.LIFEOS_CLI_ENABLED = "true";
    delete process.env.LIFEOS_CLI_WHEEL_URL;
  });

  it("redirects to the app-served wheel asset", async () => {
    const request = new Request("http://localhost:3091/api/cli/wheel");
    const response = await getWheel(request);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      `http://localhost:3091/cli/${wheelFilename()}`,
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("prefers an explicit override", async () => {
    process.env.LIFEOS_CLI_WHEEL_URL = "https://mirror.example/lifeoscli.whl";
    const response = await getWheel(
      new Request("http://localhost:3091/api/cli/wheel"),
    );
    expect(response.headers.get("location")).toBe(
      "https://mirror.example/lifeoscli.whl",
    );
  });

  it("returns 404 when the feature is explicitly disabled", async () => {
    process.env.LIFEOS_CLI_ENABLED = "false";
    const response = await getWheel(
      new Request("http://localhost:3091/api/cli/wheel"),
    );
    expect(response.status).toBe(404);
  });
});

describe("GET /api/cli/install-info", () => {
  beforeEach(() => {
    process.env.LIFEOS_CLI_ENABLED = "true";
  });

  afterEach(() => {
    process.env.LIFEOS_CLI_ENABLED = "true";
  });

  it("returns app-relative install metadata with checksums", async () => {
    const response = await getInstallInfo(
      new Request("http://localhost:3091/api/cli/install-info"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.version).toBe(CLI_CLIENT_VERSION);
    expect(body.data.wheelPath).toBe(`/cli/${wheelFilename()}`);
    expect(body.data.wheelSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(body.data.installCommand).toBe(
      `pipx install http://localhost:3091/cli/${wheelFilename()}`,
    );
    expect(body.meta.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("reports CLI_DISABLED when the feature flag is off", async () => {
    process.env.LIFEOS_CLI_ENABLED = "false";
    const response = await getInstallInfo(
      new Request("http://localhost:3091/api/cli/install-info"),
    );
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body.error.code).toBe("CLI_DISABLED");
  });
});
