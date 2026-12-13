import { headers } from "next/headers";
import type { Metadata } from "next";
import "./globals.css";
import { Suspense } from "react";
import ThemeProvider from "@/components/ThemeProvider";
import MetricsTracker from "@/components/analytics/MetricsTracker";
import { ensureSystemConfig } from "@/lib/seed";
import { getDb } from "@/lib/mongodb";
import { SystemConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  if ((await headers()).get("x-lifeos-crop-reader") === "1")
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
    const portfolio = await db
      .collection("content")
      .findOne({ module_type: "portfolio_profile" });
    const config = await db
      .collection<SystemConfig>("system")
      .findOne({ _id: "global" });

    if (portfolio?.payload?.full_name) {
      title = portfolio.payload.full_name;
    } else if (config?.site_title) {
      title = config.site_title;
    }

    if (config?.site_icon) {
      icon = config.site_icon;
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
  if ((await headers()).get("x-lifeos-crop-reader") === "1")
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
    const db = await getDb();
    const config = await db
      .collection<SystemConfig>("system")
      .findOne({ _id: "global" });
    if (config?.active_theme) {
      activeTheme = config.active_theme;
    }
    if (config?.color_mode) {
      colorMode = config.color_mode;
    }

    await db
      .collection("content")
      .findOne({ module_type: "portfolio_profile" });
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
