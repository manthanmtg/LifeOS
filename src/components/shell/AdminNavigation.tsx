"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useOptimistic,
  type ComponentProps,
  type ReactNode,
} from "react";
import { moduleRegistry } from "@/registry";

type Navigate = (href: string) => void;
const Navigation = createContext<Navigate | null>(null);

function destination(href: string) {
  const slug = href.split(/[?#]/, 1)[0].split("/")[2];
  if (!slug) return "Dashboard";
  if (slug === "settings") return "System Settings";
  return moduleRegistry[slug]?.name ?? "module";
}

// Keep the status above the drawer and menus that unmount on activation.
// React clears the optimistic label when the router transition settles.
export function AdminNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [opening, setOpening] = useOptimistic<string | null>(null);
  const navigate = useCallback(
    (href: string) => {
      startTransition(() => {
        setOpening(destination(href));
        router.push(href);
      });
    },
    [router, setOpening],
  );

  return (
    <Navigation.Provider value={navigate}>
      {children}
      {opening && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 top-0 z-[250] flex flex-col items-center"
        >
          <div
            aria-hidden="true"
            className="h-1 w-full bg-accent motion-safe:animate-pulse"
          />
          <div className="mt-[calc(3.5rem+env(safe-area-inset-top))] max-w-[90vw] lg:mt-20 truncate rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 shadow-lg">
            Opening {opening}…
          </div>
        </div>
      )}
    </Navigation.Provider>
  );
}

export function useAdminNavigate() {
  const navigate = useContext(Navigation);
  const router = useRouter();
  return navigate ?? router.push;
}

// Next only calls onNavigate for same-window client navigation, after
// click handlers (including unsaved-change guards) have allowed it.
export default function AdminLink(props: ComponentProps<typeof Link>) {
  const navigate = useContext(Navigation);
  const { href } = props;
  if (
    !navigate ||
    typeof href !== "string" ||
    !/^\/admin(?:[/?#]|$)/.test(href) ||
    props.onNavigate ||
    props.replace ||
    props.scroll !== undefined
  ) {
    return <Link {...props} />;
  }
  return (
    <Link
      {...props}
      onNavigate={(event) => {
        event.preventDefault();
        navigate(href);
      }}
    />
  );
}
