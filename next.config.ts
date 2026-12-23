import type { NextConfig } from "next";
import packageJson from "./package.json";
import { resolveBuildInfo } from "./src/lib/build-info-config";

const buildInfo = resolveBuildInfo({
  version: packageJson.version,
});

const nextConfig: NextConfig = {
  output: "standalone",
  logging: {
    incomingRequests: {
      ignore: [/^\/shared\/crop-history\//, /^\/shared\/notes\//],
    },
  },
  env: {
    NEXT_PUBLIC_LIFEOS_VERSION: buildInfo.version,
    NEXT_PUBLIC_LIFEOS_COMMIT_SHA: buildInfo.commitSha ?? "",
    NEXT_PUBLIC_LIFEOS_DEPLOYED_AT: buildInfo.deployedAt,
    NEXT_PUBLIC_LIFEOS_DEPLOY_PROVIDER: buildInfo.provider,
    NEXT_PUBLIC_LIFEOS_DEPLOY_CONTEXT: buildInfo.context,
    NEXT_PUBLIC_LIFEOS_BRANCH: buildInfo.branch ?? "",
    NEXT_PUBLIC_LIFEOS_DEPLOY_ID: buildInfo.deployId ?? "",
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
        ],
      },
      {
        source: "/portfolio-preview",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/api/portfolio/resume",
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
    ];
  },
  experimental: {
    // Keep encoded 10 MiB files intact for restore and single-request uploads.
    // Individual routes still enforce their own request and decoded file limits.
    proxyClientMaxBodySize: 15 * 1024 * 1024,
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
