/**
 * CLI client release metadata.
 *
 * The wheel is a tagged repository release artifact (built and verified in
 * CI from the tag); the server never ships or serves the bytes itself — the
 * wheel endpoint redirects to the release URL. The client version is
 * mirrored from `cli/pyproject.toml` and kept honest by a test.
 */

/** Mirrors `cli/pyproject.toml` `project.version`. */
export const CLI_CLIENT_VERSION = "1.0.0a1";

/** Release tag prefix used by the CI release job. */
export const CLI_RELEASE_TAG = `lifeoscli-v${CLI_CLIENT_VERSION}`;

/** Default repository release base; override with LIFEOS_CLI_RELEASE_BASE. */
const DEFAULT_RELEASE_BASE =
  "https://github.com/manthanmtg/LifeOS/releases/download";

export interface CliReleaseInfo {
  version: string;
  tag: string;
  wheelUrl: string;
  sdistUrl: string;
  checksumsUrl: string | null;
  installCommand: string;
  altInstallCommand: string;
}

function wheelFilename(version: string): string {
  return `lifeoscli-${version}-py3-none-any.whl`;
}

function sdistFilename(version: string): string {
  return `lifeoscli-${version}.tar.gz`;
}

function releaseBase(env: NodeJS.ProcessEnv): string {
  const base = env.LIFEOS_CLI_RELEASE_BASE?.trim();
  return base ? base.replace(/\/+$/, "") : DEFAULT_RELEASE_BASE;
}

/** Full wheel URL: explicit override wins, otherwise the tagged release. */
export function getWheelUrl(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.LIFEOS_CLI_WHEEL_URL?.trim();
  if (explicit) {
    return explicit;
  }
  return `${releaseBase(env)}/${CLI_RELEASE_TAG}/${wheelFilename(CLI_CLIENT_VERSION)}`;
}

export function getSdistUrl(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.LIFEOS_CLI_SDIST_URL?.trim();
  if (explicit) {
    return explicit;
  }
  return `${releaseBase(env)}/${CLI_RELEASE_TAG}/${sdistFilename(CLI_CLIENT_VERSION)}`;
}

/** Optional checksums document published alongside the release. */
export function getChecksumsUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.LIFEOS_CLI_CHECKSUMS_URL?.trim();
  return explicit ? explicit : null;
}

/** Everything a client needs to install the matching CLI version. */
export function getCliReleaseInfo(env: NodeJS.ProcessEnv = process.env): CliReleaseInfo {
  const wheelUrl = getWheelUrl(env);
  return {
    version: CLI_CLIENT_VERSION,
    tag: CLI_RELEASE_TAG,
    wheelUrl,
    sdistUrl: getSdistUrl(env),
    checksumsUrl: getChecksumsUrl(env),
    installCommand: `pipx install ${wheelUrl}`,
    altInstallCommand: `python -m pip install ${wheelUrl}`,
  };
}
