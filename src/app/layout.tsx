import { siteIconUrl } from "@/lib/site-icon";
import { headers } from "next/headers";
import type { Metadata } from "next";
import "./globals.css";
import { Suspense } from "react";
import ThemeProvider from "@/components/ThemeProvider";
import MetricsTracker from "@/components/analytics/MetricsTracker";
import { ensureSystemConfig } from "@/lib/seed";
import { getDb } from "@/lib/mongodb";
import { getBranding } from "@/lib/branding";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  if (requestHeaders.get("x-lifeos-note-reader") === "1")
    return {
      title: "Shared note",
      description: "Read-only note",
      robots: { index: false, follow: false },
      referrer: "no-referrer",
      icons: { icon: "/favicon.ico" },
    };
  if (requestHeaders.get("x-lifeos-crop-reader") === "1")
    return {
      title: "Crop history",
      description: "Read-only crop history",
      robots: { index: false, follow: false },
      icons: { icon: "/favicon.ico" },
    };
  let title = "Life OS";
  let icon = "/favicon.ico";

  try {
    const db = await getDb();
    const [portfolio, config] = await Promise.all([
      db
        .collection("content")
        .findOne(
          { module_type: "portfolio_profile" },
          { projection: { "payload.full_name": 1 } },
        ),
      getBranding(),
    ]);

    if (portfolio?.payload?.full_name) {
      title = portfolio.payload.full_name;
    } else if (config?.site_title) {
      title = config.site_title;
    }

    if (config?.site_icon) {
      icon = siteIconUrl(config.site_icon);
    }
  } catch {
    // Fallback
  }

  return {
    title: {
      default: title,
      template: `%s | ${title}`,
    },
    description:
      "A high-fidelity, open-source template framework for personal portfolio and life management.",
    icons: {
      icon: icon,
      apple: icon,
    },
    manifest: "/manifest.webmanifest",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const requestHeaders = await headers();
  if (
    requestHeaders.get("x-lifeos-crop-reader") === "1" ||
    requestHeaders.get("x-lifeos-note-reader") === "1"
  )
    return (
      <html lang="en" className="light" data-theme="minimal-light">
        <body className="font-sans antialiased">{children}</body>
      </html>
    );
  await ensureSystemConfig();

  // Fetch the active theme and branding from the database
  let activeTheme = "one-dark";
  let colorMode = "dark";

  try {
    const config = await getBranding();
    if (config?.active_theme) {
      activeTheme = config.active_theme;
    }
    if (config?.color_mode) {
      colorMode = config.color_mode;
    }
  } catch {
    // Fallback to default on error
  }

  return (
    <html
      lang="en"
      className={colorMode}
      data-theme={activeTheme}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning className="font-sans antialiased">
        <ThemeProvider defaultTheme={activeTheme}>
          <Suspense fallback={null}>
            <MetricsTracker />
          </Suspense>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
