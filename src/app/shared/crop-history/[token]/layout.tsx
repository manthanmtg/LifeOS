import { Suspense } from "react";
import { headers } from "next/headers";
import Loading from "./_reader/loading";
import type { Metadata } from "next";
import styles from "./report.module.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Crop history" },
  description: "Read-only crop history",
  // Only a successfully authorized report renders the reader manifest.
  manifest: null,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  openGraph: {
    title: "Crop history",
    description: "Read-only crop history",
    type: "website",
  },
  icons: {
    icon: "/crop-history/reader-192.png",
    apple: "/crop-history/reader-192.png",
  },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  // A streamed Suspense fallback needs React to reveal the finished HTML.
  // Keep full document requests readable even with scripts disabled.
  const streaming = (await headers()).get("rsc") === "1";
  return (
    <main className={styles.report} data-theme="minimal-light">
      {streaming ? (
        <Suspense fallback={<Loading />}>{children}</Suspense>
      ) : (
        children
      )}
    </main>
  );
}
