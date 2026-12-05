/**
 * CLI client release metadata — fully app-dependent.
 *
 * The wheel and sdist are committed under `public/cli/` and served as static
 * assets by the Next server itself. There is no package index and no external
 * release host: installation is `pipx install https://<server>/cli/<wheel>.whl`
 * (pipx requires the URL to end in `.whl`, so it targets the asset directly;
 * `/api/cli/wheel` remains a redirect entrypoint for curl-based flows).
 * `LIFEOS_CLI_WHEEL_URL` may still point elsewhere (e.g. an internal mirror),
 * but nothing external is required.
 *
 * A test pins the committed artifacts against `cli/pyproject.toml` so a
 * version bump cannot silently serve a stale wheel. Rebuild and refresh with:
 *   cd cli && python -m build && cp dist/* ../public/cli/
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Mirrors `cli/pyproject.toml` `project.version`. */
export const CLI_CLIENT_VERSION = "1.0.0a1";

/** Static asset directory (relative to the server origin). */
export const CLI_ASSET_DIR = "/cli";

export function wheelFilename(version: string = CLI_CLIENT_VERSION): string {
  return `lifeoscli-${version}-py3-none-any.whl`;
}

export function sdistFilename(version: string = CLI_CLIENT_VERSION): string {
  return `lifeoscli-${version}.tar.gz`;
}

export function wheelPath(version: string = CLI_CLIENT_VERSION): string {
  return `${CLI_ASSET_DIR}/${wheelFilename(version)}`;
}

export function sdistPath(version: string = CLI_CLIENT_VERSION): string {
  return `${CLI_ASSET_DIR}/${sdistFilename(version)}`;
}

/**
 * Derive the public origin of this deployment from the request. Honors the
 * standard forwarding headers set by reverse proxies and platforms
 * (Netlify/Vercel/nginx) so redirects resolve to the URL the user actually
 * typed.
 */
export function requestOrigin(
  url: string,
  headers: { get(name: string): string | null },
): string {
  const forwardedHost = headers.get("x-forwarded-host");
  const host = forwardedHost ?? headers.get("host");
  const forwardedProto = headers.get("x-forwarded-proto");
  let proto = forwardedProto?.split(",")[0]?.trim();
  if (!proto) {
    try {
      proto = new URL(url).protocol.replace(":", "");
    } catch {
      proto = "https";
    }
  }
  if (host) {
    return `${proto}://${host}`;
  }
  try {
    return new URL(url).origin;
  } catch {
    return "https://localhost";
  }
}

export interface CliReleaseInfo {
  version: string;
  wheelPath: string;
  sdistPath: string;
  wheelUrl: string;
  sdistUrl: string;
  wheelSha256: string | null;
  sdistSha256: string | null;
  installCommand: string;
  altInstallCommand: string;
  verifyCommand: string | null;
}

async function fileSha256(relativePath: string): Promise<string | null> {
  try {
    const bytes = await readFile(
      path.join(process.cwd(), "public", relativePath),
    );
    return createHash("sha256").update(bytes).digest("hex");
  } catch {
    // Artifact missing from this deployment (e.g. serverless bundle without
    // static assets): degrade gracefully instead of failing the endpoint.
    return null;
  }
}

/** Everything a client needs to install and verify the matching CLI build. */
export async function getCliReleaseInfo(
  origin: string,
): Promise<CliReleaseInfo> {
  const [wheelSha256, sdistSha256] = await Promise.all([
    fileSha256(wheelPath()),
    fileSha256(sdistPath()),
  ]);
  const wheelUrl = `${origin}${wheelPath()}`;
  const sdistUrl = `${origin}${sdistPath()}`;
  return {
    version: CLI_CLIENT_VERSION,
    wheelPath: wheelPath(),
    sdistPath: sdistPath(),
    wheelUrl,
    sdistUrl,
    wheelSha256,
    sdistSha256,
    installCommand: `pipx install ${wheelUrl}`,
    altInstallCommand: `python -m pip install ${wheelUrl}`,
    verifyCommand: wheelSha256
      ? `python -m hashlib sha256 ${wheelFilename()} # expect ${wheelSha256}`
      : null,
  };
}
