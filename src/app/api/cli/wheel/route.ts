import { NextResponse } from "next/server";
import { isCliEnabled } from "@/lib/cli/dispatch";
import { getWheelUrl } from "@/lib/cli/release";

/**
 * GET /api/cli/wheel — convenience redirect to the current release wheel.
 *
 * Returns HTTP 302 to the tagged release artifact so `pipx install
 * <server>/api/cli/wheel` works directly. The server never serves the wheel
 * bytes itself: it can't drift from what CI built and verified from the
 * release tag. Gated by the CLI feature flag like the other CLI routes.
 */
export async function GET() {
  if (!isCliEnabled()) {
    return new NextResponse("CLI feature is disabled on this server.\n", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  return NextResponse.redirect(getWheelUrl(), {
    status: 302,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
