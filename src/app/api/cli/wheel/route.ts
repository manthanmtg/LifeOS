import { NextResponse } from "next/server";
import { isCliEnabled } from "@/lib/cli/dispatch";
import { requestOrigin, wheelPath } from "@/lib/cli/release";

/**
 * GET /api/cli/wheel — install entrypoint.
 *
 * Returns HTTP 302 to the wheel asset committed under `public/cli/`.
 * pipx cannot follow redirects (it requires the URL to end in `.whl`), so
 * scripted installs target the asset URL directly; this endpoint exists for
 * humans and `curl -fsSL <server>/api/cli/wheel -o cli.whl` flows.
 * `LIFEOS_CLI_WHEEL_URL` may still point elsewhere (e.g. an internal
 * mirror). Gated by the CLI feature flag.
 */
export async function GET(request: Request) {
  if (!isCliEnabled()) {
    return new NextResponse("CLI feature is disabled on this server.\n", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const override = process.env.LIFEOS_CLI_WHEEL_URL?.trim();
  const target =
    override ?? `${requestOrigin(request.url, request.headers)}${wheelPath()}`;

  return NextResponse.redirect(target, {
    status: 302,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
