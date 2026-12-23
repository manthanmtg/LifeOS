import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/mongodb";
import { resumeReader } from "@/lib/crop-history-sharing/state";
import {
  launchCookie,
  pendingCookie,
  setLaunchCookie,
} from "@/lib/crop-history-sharing/launch";

export async function GET(request: NextRequest) {
  const cookie =
    request.cookies.get(pendingCookie)?.value ??
    request.cookies.get(launchCookie)?.value;
  try {
    const path = cookie ? await resumeReader(await getDb(), cookie) : null;
    if (path && cookie) {
      // Some Chrome installs start in a browser tab without appinstalled.
      // Persist only after a successful, authorized launch in that case.
      const response = new NextResponse(null, {
        status: 307,
        headers: { Location: path },
      });
      setLaunchCookie(response, cookie, true);
      return response;
    }
    return new Response(
      "Open your original Crop History share link in this browser to reconnect. If the link is unavailable, ask the owner for a new one.",
      { status: 404 },
    );
  } catch {
    return new Response(
      "Crop History is temporarily unavailable. Please try again.",
      { status: 503 },
    );
  }
}
