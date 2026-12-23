import "server-only";
import type { NextResponse } from "next/server";
import { createHash } from "node:crypto";

export const pendingCookie = "crop_reader_session";
export const launchCookie = "crop_reader";
export const launchPath = "/shared/crop-history/open";

// Separate this device credential from both the share URL and its database hash.
// It only matches the specific link the reader already presented.
export function launchKey(token: string) {
  return createHash("sha256")
    .update("crop-reader-launch:" + token)
    .digest("base64url");
}

export function isReaderView(view: string | null) {
  return view === "spreadsheet" || view === "easy" || view === "analytics";
}

export function setLaunchCookie(
  response: NextResponse,
  credential: string,
  persistent: boolean,
) {
  const options = {
    httpOnly: true,
    path: launchPath,
    // Android starts a WebAPK with an external top-level GET. Strict omits
    // the credential on that request even when Chrome has saved it.
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
  if (persistent) {
    response.cookies.set(launchCookie, credential, {
      ...options,
      maxAge: 365 * 24 * 60 * 60,
    });
    response.cookies.set(pendingCookie, "", { ...options, maxAge: 0 });
  } else {
    response.cookies.set(pendingCookie, credential, options);
  }
}
