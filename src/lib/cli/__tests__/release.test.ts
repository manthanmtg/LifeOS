// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GET as getWheel } from "@/app/api/cli/wheel/route";
import { GET as getInstallInfo } from "@/app/api/cli/install-info/route";
import {
  CLI_CLIENT_VERSION,
  CLI_RELEASE_TAG,
  getCliReleaseInfo,
  getWheelUrl,
} from "@/lib/cli/release";

describe("cli release metadata", () => {
  const envWith = (overrides: Record<string, string>) => ({
    ...process.env,
    ...overrides,
  });

  it("mirrors the version declared in cli/pyproject.toml", () => {
    const pyproject = readFileSync(
      path.resolve(process.cwd(), "cli/pyproject.toml"),
      "utf8",
    );
    const match = /^version = "(.+)"$/m.exec(pyproject);
    expect(match?.[1]).toBe(CLI_CLIENT_VERSION);
  });

  it("derives tagged release URLs by default", () => {
    const wheelUrl = getWheelUrl(envWith({}));
    expect(wheelUrl).toBe(
      `https://github.com/manthanmtg/LifeOS/releases/download/${CLI_RELEASE_TAG}/lifeoscli-${CLI_CLIENT_VERSION}-py3-none-any.whl`,
    );
  });

  it("prefers explicit URL overrides", () => {
    const info = getCliReleaseInfo(
      envWith({ LIFEOS_CLI_WHEEL_URL: "https://mirror.example/lifeoscli.whl" }),
    );
    expect(info.wheelUrl).toBe("https://mirror.example/lifeoscli.whl");
    expect(info.installCommand).toBe("pipx install https://mirror.example/lifeoscli.whl");
  });

  it("honours a custom release base and trims trailing slashes", () => {
    const wheelUrl = getWheelUrl(
      envWith({ LIFEOS_CLI_RELEASE_BASE: "https://example.com/rel/" }),
    );
    expect(wheelUrl).toBe(
      `https://example.com/rel/${CLI_RELEASE_TAG}/lifeoscli-${CLI_CLIENT_VERSION}-py3-none-any.whl`,
    );
  });

  it("omits checksums unless configured", () => {
    expect(getCliReleaseInfo(envWith({})).checksumsUrl).toBeNull();
    expect(
      getCliReleaseInfo(envWith({ LIFEOS_CLI_CHECKSUMS_URL: "https://example.com/sha256" }))
        .checksumsUrl,
    ).toBe("https://example.com/sha256");
  });
});

describe("GET /api/cli/wheel", () => {
  beforeEach(() => {
    process.env.LIFEOS_CLI_ENABLED = "true";
  });

  afterEach(() => {
    delete process.env.LIFEOS_CLI_ENABLED;
  });

  it("redirects to the release wheel when enabled", async () => {
    const response = await getWheel();
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toContain("releases/download");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("returns 404 when the feature is disabled", async () => {
    delete process.env.LIFEOS_CLI_ENABLED;
    const response = await getWheel();
    expect(response.status).toBe(404);
  });
});

describe("GET /api/cli/install-info", () => {
  beforeEach(() => {
    process.env.LIFEOS_CLI_ENABLED = "true";
  });

  afterEach(() => {
    delete process.env.LIFEOS_CLI_ENABLED;
  });

  it("returns public install metadata in the success envelope", async () => {
    const response = await getInstallInfo();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.version).toBe(CLI_CLIENT_VERSION);
    expect(body.data.installCommand).toMatch(/^pipx install /);
    expect(body.data.altInstallCommand).toMatch(/^python -m pip install /);
    expect(body.meta.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("reports CLI_DISABLED when the feature flag is off", async () => {
    delete process.env.LIFEOS_CLI_ENABLED;
    const response = await getInstallInfo();
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body.error.code).toBe("CLI_DISABLED");
  });
});
