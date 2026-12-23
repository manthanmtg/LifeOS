import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyToken, signToken } from "@/lib/auth";

export default async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  const cropReader = path.startsWith("/shared/crop-history/");
  const noteReader = path.startsWith("/shared/notes/");
  if (noteReader || cropReader || path.startsWith("/shared/expense-space/")) {
    const headers = new Headers(request.headers);
    if (noteReader) headers.set("x-lifeos-note-reader", "1");
    if (cropReader) headers.set("x-lifeos-crop-reader", "1");
    const response =
      (cropReader || noteReader) && !["GET", "HEAD"].includes(request.method)
        ? new NextResponse(null, { status: 405 })
        : NextResponse.next({ request: { headers } });
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  const isDevBypass =
    process.env.NODE_ENV === "development" &&
    (process.env.DEV_BYPASS_AUTH === "true" ||
      process.env.DEV_BYPASS_AUTH === "1");

  let bypassToken: string | null = null;
  const rawToken = request.cookies.get("lifeos_token")?.value;
  let verified = rawToken ? await verifyToken(rawToken) : null;

  // CLI data endpoints: route the exact /api/cli/v1 path (and descendants)
  // ahead of dev-cookie injection and browser CSRF checks. These endpoints
  // accept only an explicit Authorization bearer PAT handled by their own
  // routes, so no cookie synthesis or origin check applies here.
  if (path === "/api/cli/v1" || path.startsWith("/api/cli/v1/")) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  // CLI credential management: recognize the management path prefix before
  // dev bypass and require a real signed admin session for every method
  // (collection + per-token subroutes + device approvals). The generic
  // same-origin CSRF check below still applies to mutations.
  if (
    path === "/api/backups" ||
    path === "/api/admin/cli-token" ||
    path.startsWith("/api/admin/cli-token/") ||
    path === "/api/admin/cli-device" ||
    path.startsWith("/api/admin/cli-device/")
  ) {
    if (!verified) {
      return NextResponse.json(
        { error: "An administrator session is required." },
        { status: 401 },
      );
    }
  }

  const shares =
    path === "/api/crop-history/shares" || path === "/api/notes/shares";
  const denied = (status: number, error: string) =>
    NextResponse.json(
      { error, ...(shares ? { success: false } : {}) },
      {
        status,
        headers: shares ? { "Cache-Control": "private, no-store" } : {},
      },
    );
  if (shares && verified?.sub !== "admin") return denied(401, "Unauthorized");

  if (!verified && isDevBypass && process.env.JWT_SECRET) {
    try {
      bypassToken = await signToken({ role: "admin" });
      verified = { role: "admin", sub: "admin" };
    } catch (err) {
      console.error("Failed to generate dev bypass token:", err);
    }
  }

  // If logged in and visiting /, redirect to /admin dashboard
  // Unless ?public=1 is set (explicit public view request)
  if (path === "/") {
    const wantsPublic = request.nextUrl.searchParams.get("public") === "1";
    if (!wantsPublic && verified) {
      const response = NextResponse.redirect(new URL("/admin", request.url));
      if (bypassToken) {
        response.cookies.set("lifeos_token", bypassToken, {
          httpOnly: true,
          secure: false,
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 7,
          path: "/",
        });
      }
      return response;
    }
    return NextResponse.next();
  }

  // If already logged in and visiting /admin/login, redirect to /admin
  if (path === "/admin/login") {
    if (verified) {
      const response = NextResponse.redirect(new URL("/admin", request.url));
      if (bypassToken) {
        response.cookies.set("lifeos_token", bypassToken, {
          httpOnly: true,
          secure: false,
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 7,
          path: "/",
        });
      }
      return response;
    }
    return NextResponse.next();
  }

  // Protect /admin and sensitive /api routes
  const isProtectedPath =
    path.startsWith("/admin") ||
    path.startsWith("/api/system") ||
    path === "/portfolio-preview" ||
    path.startsWith("/api/portfolio/themes") ||
    path.startsWith("/api/ai-usage") ||
    path.startsWith("/api/backups") ||
    path.startsWith("/api/export") ||
    path.startsWith("/api/import") ||
    path.startsWith("/api/db-stats") ||
    path.startsWith("/api/widgets") ||
    path.startsWith("/api/notifications") ||
    path.startsWith("/api/maintenance") ||
    path.startsWith("/api/module-info") ||
    (path.startsWith("/api/metrics") && request.method === "GET") ||
    (path.startsWith("/api/content") && request.method !== "GET") ||
    path.startsWith("/api/notes") ||
    path.startsWith("/api/bills") ||
    path.startsWith("/api/crop-history/") ||
    path.startsWith("/api/binge") ||
    path.startsWith("/api/warranty") ||
    path.startsWith("/api/insurance/") ||
    path.startsWith("/api/lending") ||
    path.startsWith("/api/expense-spaces") ||
    path.startsWith("/api/expenses") ||
    path.startsWith("/api/health/") ||
    path.startsWith("/api/fitness/");

  if (isProtectedPath && !verified) {
    if (path.startsWith("/api")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Redirect to admin login
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  // CSRF protection: validate Origin header on state-mutating requests
  if (
    request.method !== "GET" &&
    request.method !== "HEAD" &&
    path.startsWith("/api/")
  ) {
    const host = request.headers.get("host") || request.nextUrl.host;
    const csrfSource =
      request.headers.get("origin") || request.headers.get("referer");

    if (!host || !csrfSource) {
      return denied(403, "Forbidden");
    }

    try {
      const sourceHost = new URL(csrfSource).host;
      if (sourceHost !== host) {
        return denied(403, "Forbidden");
      }
    } catch {
      return denied(403, "Forbidden");
    }
  }

  if (bypassToken) {
    const requestHeaders = new Headers(request.headers);
    const existingCookie = request.headers.get("cookie");
    const cookiePart = `lifeos_token=${bypassToken}`;
    requestHeaders.set(
      "cookie",
      existingCookie ? `${existingCookie}; ${cookiePart}` : cookiePart,
    );

    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });

    response.cookies.set("lifeos_token", bypassToken, {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/admin/login",
    "/admin/:path*",
    "/portfolio-preview",
    "/api/:path*",
    "/shared/expense-space/:path*",
    "/shared/crop-history/:path*",
    "/shared/notes/:path*",
  ],
};
