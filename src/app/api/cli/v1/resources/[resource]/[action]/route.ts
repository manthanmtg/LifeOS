import { NextResponse } from "next/server";
import {
  dispatchCliRequest,
  cliResponseHeaders,
} from "@/lib/cli/dispatch";

/**
 * Resource action endpoint: `/api/cli/v1/resources/{resource}/{action}`.
 *
 * A single guarded dispatcher authenticates, resolves the catalog, checks
 * module enablement and token mode, then runs exactly one bound adapter
 * handler. Reads use GET with query parameters; writes use POST JSON.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ resource: string; action: string }> },
) {
  const { resource, action } = await context.params;
  const result = await dispatchCliRequest({ resource, action, request });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { ...cliResponseHeaders(), "X-Request-Id": result.requestId },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ resource: string; action: string }> },
) {
  const { resource, action } = await context.params;
  const result = await dispatchCliRequest({ resource, action, request });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { ...cliResponseHeaders(), "X-Request-Id": result.requestId },
  });
}
