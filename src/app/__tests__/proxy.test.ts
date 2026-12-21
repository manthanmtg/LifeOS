// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import proxy from "@/proxy";

vi.mock("@/lib/auth", () => ({
  verifyToken: vi.fn(),
  signToken: vi.fn(),
}));

import { verifyToken, signToken } from "@/lib/auth";

describe("proxy middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects logged-in users from / to /admin", async () => {
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });
    const request = new NextRequest("http://localhost/?foo=1", {
      headers: {
        cookie: "lifeos_token=valid-token",
      },
    });

    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/admin");
    expect(vi.mocked(verifyToken)).toHaveBeenCalledWith("valid-token");
  });

  it("keeps / public path when public=1 is requested", async () => {
    const request = new NextRequest("http://localhost/?public=1");
    const response = await proxy(request);

    expect(response.status).toBe(200);
  });

  it("redirects logged-in users away from /admin/login", async () => {
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });
    const request = new NextRequest("http://localhost/admin/login", {
      headers: {
        cookie: "lifeos_token=valid-token",
      },
    });

    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/admin");
  });

  it("redirects unauthenticated /admin access to login", async () => {
    const request = new NextRequest("http://localhost/admin/settings");
    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost/admin/login",
    );
  });

  it("allows authenticated /admin access", async () => {
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });
    const request = new NextRequest("http://localhost/admin/settings", {
      headers: {
        cookie: "lifeos_token=valid-token",
      },
    });

    const response = await proxy(request);

    expect(response.status).toBe(200);
  });

  it("returns unauthorized for protected API route without token", async () => {
    const request = new NextRequest("http://localhost/api/system");
    const response = await proxy(request);
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ error: "Unauthorized" });
  });

  it("requires a session for note history and attachments", async () => {
    const response = await proxy(
      new NextRequest("http://localhost/api/notes?id=1&file=2"),
    );
    expect(response.status).toBe(401);
  });

  it("protects notification API routes", async () => {
    const request = new NextRequest(
      "http://localhost/api/notifications/overview",
    );
    const response = await proxy(request);
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ error: "Unauthorized" });
  });

  it("protects all expense-space API reads", async () => {
    const response = await proxy(
      new NextRequest(
        "http://localhost/api/expense-spaces/analytics?scope=all",
      ),
    );

    expect(response.status).toBe(401);
  });

  it("allows authenticated same-origin expense-space mutations", async () => {
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });
    const response = await proxy(
      new NextRequest("http://localhost/api/expense-spaces", {
        method: "POST",
        headers: {
          cookie: "lifeos_token=valid-token",
          origin: "http://localhost",
        },
      }),
    );

    expect(response.status).toBe(200);
  });

  it("returns unauthorized for protected API route with invalid token", async () => {
    vi.mocked(verifyToken).mockResolvedValue(null);
    const request = new NextRequest("http://localhost/api/system", {
      headers: {
        cookie: "lifeos_token=bad-token",
      },
    });
    const response = await proxy(request);
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ error: "Unauthorized" });
    expect(vi.mocked(verifyToken)).toHaveBeenCalledWith("bad-token");
  });

  it("passes CLI data endpoints through without cookie or CSRF handling", async () => {
    const response = await proxy(
      new NextRequest("http://localhost/api/cli/v1/resources/expenses/list", {
        headers: { authorization: "Bearer lifeos_pat_x" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(vi.mocked(verifyToken)).not.toHaveBeenCalled();
  });

  it("does not apply the browser CSRF origin check to CLI data endpoints", async () => {
    const response = await proxy(
      new NextRequest("http://localhost/api/cli/v1/resources/expenses/create", {
        method: "POST",
        headers: { authorization: "Bearer lifeos_pat_x" },
      }),
    );

    expect(response.status).toBe(200);
  });

  it("requires a real session on the CLI management path before dev bypass", async () => {
    vi.mocked(verifyToken).mockResolvedValue(null);
    const response = await proxy(
      new NextRequest("http://localhost/api/admin/cli-token"),
    );

    expect(response.status).toBe(401);
  });

  it("allows a signed session on the CLI management path and keeps CSRF for mutations", async () => {
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });

    const getResponse = await proxy(
      new NextRequest("http://localhost/api/admin/cli-token", {
        headers: { cookie: "lifeos_token=valid-token" },
      }),
    );
    expect(getResponse.status).toBe(200);

    const postResponse = await proxy(
      new NextRequest("http://localhost/api/admin/cli-token", {
        method: "POST",
        headers: {
          cookie: "lifeos_token=valid-token",
          origin: "http://localhost",
        },
      }),
    );
    expect(postResponse.status).toBe(200);

    const missingOrigin = await proxy(
      new NextRequest("http://localhost/api/admin/cli-token", {
        method: "POST",
        headers: { cookie: "lifeos_token=valid-token" },
      }),
    );
    expect(missingOrigin.status).toBe(403);
  });

  it("does not protect GET requests to public content", async () => {
    const request = new NextRequest(
      "http://localhost/api/content?module_type=blog_post",
    );
    const response = await proxy(request);

    expect(response.status).toBe(200);
  });

  it("protects POST requests to content API routes", async () => {
    const request = new NextRequest("http://localhost/api/content", {
      method: "POST",
      headers: {
        cookie: "lifeos_token=valid-token",
        origin: "http://localhost",
      },
    });
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });

    const response = await proxy(request);

    expect(response.status).toBe(200);
  });

  it("requires same-origin headers for non-GET API requests", async () => {
    const request = new NextRequest("http://localhost/api/metrics", {
      method: "POST",
      headers: {
        cookie: "lifeos_token=valid-token",
        origin: "https://evil.example.com",
      },
    });
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });

    const response = await proxy(request);
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "Forbidden" });
  });

  it("permits non-GET API requests with matching origin", async () => {
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });
    const request = new NextRequest("http://localhost/api/widgets/summary", {
      method: "POST",
      headers: {
        cookie: "lifeos_token=valid-token",
        origin: "http://localhost",
      },
    });

    const response = await proxy(request);

    expect(response.status).toBe(200);
  });

  it("rejects non-GET API requests with missing origin", async () => {
    const request = new NextRequest("http://localhost/api/metrics", {
      method: "PATCH",
      headers: {
        cookie: "lifeos_token=valid-token",
      },
    });
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });

    const response = await proxy(request);
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "Forbidden" });
  });

  describe("development auth bypass", () => {
    beforeEach(() => {
      vi.stubEnv("JWT_SECRET", "test-secret");
      vi.mocked(signToken).mockResolvedValue("generated-dev-token");
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("auto-authenticates and sets cookie when accessing /admin without token in development", async () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("DEV_BYPASS_AUTH", "true");

      const request = new NextRequest("http://localhost/admin/settings");
      const response = await proxy(request);

      expect(response.status).toBe(200);
      expect(response.cookies.get("lifeos_token")?.value).toBe(
        "generated-dev-token",
      );
      expect(vi.mocked(signToken)).toHaveBeenCalledWith({ role: "admin" });
    });

    it("redirects /admin/login to /admin and sets cookie in development", async () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("DEV_BYPASS_AUTH", "true");

      const request = new NextRequest("http://localhost/admin/login");
      const response = await proxy(request);

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe("http://localhost/admin");
      expect(response.cookies.get("lifeos_token")?.value).toBe(
        "generated-dev-token",
      );
    });

    it("redirects / to /admin and sets cookie when public=1 is not requested", async () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("DEV_BYPASS_AUTH", "true");

      const request = new NextRequest("http://localhost/");
      const response = await proxy(request);

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe("http://localhost/admin");
      expect(response.cookies.get("lifeos_token")?.value).toBe(
        "generated-dev-token",
      );
    });

    it("does not bypass auth in production even if DEV_BYPASS_AUTH is true", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("DEV_BYPASS_AUTH", "true");

      const request = new NextRequest("http://localhost/admin/settings");
      const response = await proxy(request);

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        "http://localhost/admin/login",
      );
      expect(vi.mocked(signToken)).not.toHaveBeenCalled();
    });
  });
});

it("keeps the share boundary independent of dev auth and rejects foreign origins", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("DEV_BYPASS_AUTH", "true");
  try {
    const url = "http://localhost/api/crop-history/shares";
    const denied = await proxy(new NextRequest(url));
    expect(denied.status).toBe(401);
    expect(denied.headers.get("Cache-Control")).toBe("private, no-store");
    vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" });
    const foreign = await proxy(
      new NextRequest(url, {
        method: "DELETE",
        headers: {
          cookie: "lifeos_token=test",
          origin: "https://other.example",
        },
      }),
    );
    expect(foreign.status).toBe(403);
    for (const suffix of ["", "/easy", "/analytics"]) {
      const path = "http://localhost/shared/crop-history/example" + suffix;
      const read = await proxy(new NextRequest(path));
      expect(read.headers.get("Referrer-Policy")).toBe("no-referrer");
      expect(read.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      expect(
        (await proxy(new NextRequest(path, { method: "POST" }))).status,
      ).toBe(405);
    }
  } finally {
    vi.unstubAllEnvs();
  }
});

it("protects note sharing and serves the reader without tracking or writes", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("DEV_BYPASS_AUTH", "true");
  try {
    const url = "http://localhost/shared/notes/example";
    const read = await proxy(new NextRequest(url));
    expect(read.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(read.headers.get("Cache-Control")).toBe("private, no-store");
    expect(read.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect((await proxy(new NextRequest(url, { method: "POST" }))).status).toBe(
      405,
    );
    expect(
      (await proxy(new NextRequest("http://localhost/api/notes/shares")))
        .status,
    ).toBe(401);
  } finally {
    vi.unstubAllEnvs();
  }
});
