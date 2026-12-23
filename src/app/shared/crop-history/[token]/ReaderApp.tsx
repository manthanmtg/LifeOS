"use client";

import { useEffect } from "react";
import type { ReportView } from "@/modules/crop-history/components/SharedCropReportShell";

export default function ReaderApp({
  base,
  view,
}: {
  base: string;
  view: ReportView;
}) {
  useEffect(() => {
    const controller = new AbortController();
    const remember = (installed: boolean) => {
      void fetch(base + "/remember", {
        method: "HEAD",
        headers: {
          "X-Reader-View": view,
          "X-Reader-Installed": installed ? "1" : "0",
        },
        cache: "no-store",
        keepalive: installed,
        signal: installed ? undefined : controller.signal,
      }).catch(() => {
        // Direct links still work if the browser blocks the return cookie.
      });
    };
    const onInstall = () => {
      controller.abort();
      remember(true);
    };
    // Chrome can open the app before appinstalled fires. Keep an ordinary
    // tab's launch credential session-only until installation is confirmed.
    remember(window.matchMedia("(display-mode: standalone)").matches);
    window.addEventListener("appinstalled", onInstall);
    return () => {
      controller.abort();
      window.removeEventListener("appinstalled", onInstall);
    };
  }, [base, view]);

  return <link rel="manifest" href="/crop-history/reader.webmanifest" />;
}
