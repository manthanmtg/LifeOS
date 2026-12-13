"use client";

import {
  createContext,
  useContext,
  useState,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export type ReportView = "easy" | "analytics" | "spreadsheet";

const SLIDE_MS = 260;
let pendingSlide: { from: ReportView; to: ReportView; at: number } | null =
  null;

type NavigationContextValue = {
  isPending: boolean;
  activeView: ReportView;
  pendingView: ReportView | null;
  navigate: (href: string, targetView?: ReportView) => void;
};

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function useSharedNavigation() {
  return useContext(NavigationContext);
}

export function resolveReportHref(pathname: string, href: string) {
  if (href.startsWith("?")) return (pathname || "") + href;
  return href;
}

export function isModifiedEvent(event: MouseEvent<HTMLAnchorElement>) {
  return (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  );
}

export function SharedCropLink({
  href,
  targetView,
  onClick,
  children,
  ...props
}: {
  href: string;
  targetView?: ReportView;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
} & Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  "href" | "onClick" | "children"
>) {
  const nav = useSharedNavigation();
  return (
    <Link
      href={href}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !nav || isModifiedEvent(event)) return;
        event.preventDefault();
        nav.navigate(href, targetView);
      }}
    >
      {children}
    </Link>
  );
}

export function peekPendingSlide(active: ReportView) {
  if (!pendingSlide || pendingSlide.to !== active) return null;
  const elapsed = performance.now() - pendingSlide.at;
  if (elapsed >= SLIDE_MS) return null;
  return {
    from: pendingSlide.from,
    remainingMs: Math.max(90, Math.round(SLIDE_MS - elapsed)),
  };
}

export function clearPendingSlide() {
  pendingSlide = null;
}

const loadingLabels: Record<ReportView, string> = {
  easy: "Loading Easy Read view",
  analytics: "Loading Analytics view",
  spreadsheet: "Loading spreadsheet view",
};

export function ReportBodySkeleton({
  mode,
  hasCrops,
}: {
  mode: ReportView;
  hasCrops: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={loadingLabels[mode]}
      data-skeleton-body=""
    >
      {hasCrops && (
        <div data-skeleton-pills="">
          <span data-skeleton-pill="" />
          <span data-skeleton-pill="" />
        </div>
      )}
      <div data-skeleton-bar="" />
      {mode === "spreadsheet" ? (
        <>
          <div data-skeleton-line="short" />
          <div data-skeleton-table="">
            <div data-skeleton-table-head="" />
            <div data-skeleton-table-row="" />
            <div data-skeleton-table-row="" />
            <div data-skeleton-table-row="" />
            <div data-skeleton-table-row="" />
            <div data-skeleton-table-row="" />
          </div>
        </>
      ) : mode === "analytics" ? (
        <>
          <div data-skeleton-kpis="">
            <div data-skeleton-tile="" />
            <div data-skeleton-tile="" />
            <div data-skeleton-tile="" />
            <div data-skeleton-tile="" />
          </div>
          <div data-skeleton-card="">
            <div data-skeleton-line="medium" />
            <div data-skeleton-chart="" />
          </div>
          <div data-skeleton-card="">
            <div data-skeleton-line="short" />
            <div data-skeleton-chart="compact" />
          </div>
        </>
      ) : (
        <>
          <div data-skeleton-hero="" />
          <div data-skeleton-card="">
            <div data-skeleton-pair="">
              <div data-skeleton-tile="" />
              <div data-skeleton-tile="" />
            </div>
            <div data-skeleton-line="full" />
          </div>
          <div data-skeleton-card="">
            <div data-skeleton-line="medium" />
            <div data-skeleton-line="full" />
            <div data-skeleton-line="full" />
          </div>
        </>
      )}
    </div>
  );
}

export function SharedCropReportShell({
  active,
  hasCrops,
  header,
  children,
}: {
  active: ReportView;
  hasCrops: boolean;
  header: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [pendingView, setPendingView] = useState<ReportView | null>(null);
  const activePendingView = isPending ? pendingView : null;

  const navigate = (href: string, targetView?: ReportView) => {
    const resolved = resolveReportHref(pathname, href);
    if (targetView && targetView !== active) {
      pendingSlide = {
        from: active,
        to: targetView,
        at: performance.now(),
      };
      setPendingView(targetView);
    } else {
      pendingSlide = null;
      setPendingView(active);
    }
    startTransition(() => {
      router.push(resolved);
    });
  };

  const targetMode = activePendingView ?? active;

  return (
    <NavigationContext.Provider
      value={{
        isPending,
        activeView: active,
        pendingView: activePendingView,
        navigate,
      }}
    >
      <article data-sheet={targetMode === "spreadsheet" ? "" : undefined}>
        {header}
        {isPending ? (
          <ReportBodySkeleton mode={targetMode} hasCrops={hasCrops} />
        ) : (
          <div data-report-body="">{children}</div>
        )}
      </article>
    </NavigationContext.Provider>
  );
}
