"use client";

import { useEffect, useState } from "react";
import { BarChart3, BookOpen, Table2 } from "lucide-react";
import {
  clearPendingSlide,
  peekPendingSlide,
  SharedCropLink,
  useSharedNavigation,
  type ReportView,
} from "./SharedCropReportShell";

export function SharedCropViewSwitcher({
  active,
  easyHref,
  analyticsHref,
  spreadsheetHref,
}: {
  active: ReportView;
  easyHref?: string;
  analyticsHref?: string;
  spreadsheetHref?: string;
}) {
  const nav = useSharedNavigation();
  const [slide] = useState(() => peekPendingSlide(active));
  const [visualView, setVisualView] = useState<ReportView>(() =>
    slide ? slide.from : active,
  );

  useEffect(() => {
    if (!slide) return;
    clearPendingSlide();
    const frame = requestAnimationFrame(() => {
      setVisualView(active);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, slide]);

  if (!easyHref && !analyticsHref && !spreadsheetHref) return null;

  const currentVisual = nav?.pendingView ?? visualView;
  const thumbStyle =
    slide && visualView === active
      ? { transitionDuration: `${slide.remainingMs}ms` }
      : undefined;

  const items: {
    id: ReportView;
    label: string;
    href?: string;
    Icon: typeof BookOpen;
  }[] = [
    { id: "easy", label: "Easy Read", href: easyHref, Icon: BookOpen },
    {
      id: "analytics",
      label: "Analytics",
      href: analyticsHref,
      Icon: BarChart3,
    },
    {
      id: "spreadsheet",
      label: "Spreadsheet",
      href: spreadsheetHref,
      Icon: Table2,
    },
  ];

  return (
    <nav
      aria-label="Report view"
      data-views=""
      data-active-view={currentVisual}
    >
      <span aria-hidden="true" data-view-thumb="" style={thumbStyle} />
      {items.map(({ id, label, href, Icon }) =>
        active === id || !href ? (
          <span
            key={id}
            aria-current={active === id ? "page" : undefined}
            data-view-item=""
            data-view-selected={currentVisual === id ? "true" : "false"}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </span>
        ) : (
          <SharedCropLink
            key={id}
            href={href}
            targetView={id}
            data-view-item=""
            data-view-selected={currentVisual === id ? "true" : "false"}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </SharedCropLink>
        ),
      )}
    </nav>
  );
}
