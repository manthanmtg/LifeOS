import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { authorize } from "@/lib/crop-history-sharing/state";
import {
  isReaderView,
  launchKey,
  setLaunchCookie,
} from "@/lib/crop-history-sharing/launch";

export async function HEAD(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const view = request.headers.get("X-Reader-View");
  if (!isReaderView(view) || !/^[\w-]{43}$/.test(token))
    return new NextResponse(null, { status: 404 });
  try {
    if (!(await authorize(await getDb(), token)))
      return new NextResponse(null, { status: 404 });
    const response = new NextResponse(null, { status: 204 });
    const installed = request.headers.get("X-Reader-Installed") === "1";
    setLaunchCookie(response, view + "." + launchKey(token), installed);
    return response;
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}
