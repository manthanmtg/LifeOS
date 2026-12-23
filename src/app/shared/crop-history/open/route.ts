import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/mongodb";
import { resumeReader } from "@/lib/crop-history-sharing/state";
import {
  launchCookie,
  launchPath,
  pendingCookie,
  setLaunchCookie,
} from "@/lib/crop-history-sharing/launch";

async function launch(request: NextRequest, probe: boolean) {
  try {
    for (const name of [pendingCookie, launchCookie]) {
      const cookie = request.cookies.get(name)?.value;
      if (!cookie) continue;
      const path = await resumeReader(await getDb(), cookie);
      if (!path) continue;
      if (probe) return new Response(null, { status: 204 });

      // Some browsers launch before appinstalled fires. Only promote a
      // session credential after rechecking the share on the server.
      const response = new NextResponse(null, {
        status: 307,
        headers: { Location: path },
      });
      setLaunchCookie(response, cookie, true);
      return response;
    }
    return probe
      ? new Response(null, { status: 404 })
      : new Response(null, {
          status: 307,
          headers: { Location: launchPath + "/connect" },
        });
  } catch {
    return new Response(
      "Crop History is temporarily unavailable. Please try again.",
      { status: 503 },
    );
  }
}

export function GET(request: NextRequest) {
  return launch(request, false);
}

export function HEAD(request: NextRequest) {
  return launch(request, true);
}
