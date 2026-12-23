"use client";
import { InboxButton } from "@/components/notifications/Inbox";

import { fetchSystem } from "@/lib/fetch-system";

import { useState, useEffect, useRef } from "react";
import Link from "@/components/shell/AdminNavigation";
import { usePathname } from "next/navigation";
import { moduleRegistry } from "@/registry";
import { cn } from "@/lib/utils";
import GlobalModuleSearch from "@/components/shell/GlobalModuleSearch";
import ActionMenu from "@/components/ui/ActionMenu";
import {
  Ellipsis,
  User,
  FileText,
  DollarSign,
  CreditCard,
  BookOpen,
  Library,
  BookHeart,
  NotebookPen,
  Lightbulb,
  Target,
  BarChart3,
  Calculator,
  Wheat,
  CloudRain,
  CalendarDays,
  BellRing,
  CheckSquare,
  Bot,
  Users,
  Car,
  MapPin,
  Wrench,
  Map,
  ShoppingBag,
  HeartPulse,
  Dumbbell,
  PenLine,
  Tv,
  Presentation,
  Menu,
  WalletCards,
  HandCoins,
  Receipt,
  ShieldCheck,
  Plane,
  Umbrella,
  Gift,
  type LucideIcon,
} from "lucide-react";

const IconMap: Record<string, LucideIcon> = {
  User,
  FileText,
  DollarSign,
  CreditCard,
  BookOpen,
  Library,
  BookHeart,
  NotebookPen,
  Lightbulb,
  Target,
  BarChart3,
  Calculator,
  Wheat,
  CloudRain,
  CalendarDays,
  BellRing,
  CheckSquare,
  Bot,
  Users,
  Car,
  MapPin,
  Wrench,
  Map,
  ShoppingBag,
  HeartPulse,
  Dumbbell,
  PenLine,
  Tv,
  Presentation,
  WalletCards,
  HandCoins,
  Receipt,
  ShieldCheck,
  Plane,
  Umbrella,
  Gift,
};

interface SystemConfig {
  pageVisits?: Record<string, number>;
  moduleRegistry?: Record<string, { enabled: boolean; isPublic: boolean }>;
}

export default function AdminHeader() {
  const pathname = usePathname();
  const mobileNav = useRef<HTMLElement>(null);
  const [slots, setSlots] = useState(0);
  const [notesEnabled, setNotesEnabled] = useState(false);
  const [topModules, setTopModules] = useState<
    Array<{ slug: string; name: string; icon: LucideIcon; visits: number }>
  >([]);

  useEffect(() => {
    async function loadTopModules() {
      try {
        const r = await fetchSystem();
        const d = await r.json();
        const cfg = d.data as SystemConfig | undefined;

        const visits = cfg?.pageVisits || {};
        const moduleSettings = cfg?.moduleRegistry || {};

        setNotesEnabled(moduleSettings.notes?.enabled !== false);
        const modules = Object.entries(moduleRegistry)
          .filter(([slug]) => {
            const settings = moduleSettings[slug];
            return !settings || settings.enabled !== false;
          })
          .map(([slug, mod]) => ({
            slug,
            name: mod.name,
            icon: IconMap[mod.icon] || User,
            visits: visits[slug] || 0,
          }))
          .sort((a, b) => b.visits - a.visits)
          .slice(0, 8);

        setTopModules(modules);
      } catch {
        setNotesEnabled(false);
        const modules = Object.entries(moduleRegistry)
          .slice(0, 8)
          .map(([slug, mod]) => ({
            slug,
            name: mod.name,
            icon: IconMap[mod.icon] || User,
            visits: 0,
          }));
        setTopModules(modules);
      }
    }
    loadTopModules();
  }, []);

  useEffect(() => {
    const nav = mobileNav.current;
    if (!nav) return;
    const observer = new ResizeObserver(([entry]) => {
      // The row and its square tap targets share the same height (h-11).
      const { width, height } = entry.contentRect;
      setSlots(height ? Math.floor(width / height) : 0);
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  const currentModule = pathname.split("/")[2] || "";
  const visibleCount =
    topModules.length > slots ? Math.max(0, slots - 1) : topModules.length;
  const overflow = topModules.slice(visibleCount);

  return (
    <>
      {/* Mobile: Unified top bar — hamburger + quick-access icons */}
      <div
        data-zen-chrome
        className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-zinc-950/95 backdrop-blur-md border-b border-zinc-800/50 [padding-top:env(safe-area-inset-top)]"
      >
        <div className="flex items-center h-12">
          {/* Hamburger */}
          <button
            onClick={() =>
              window.dispatchEvent(new Event("open-mobile-sidebar"))
            }
            aria-label="Open navigation menu"
            className="flex items-center justify-center w-12 h-12 text-zinc-400 hover:text-zinc-200 active:bg-zinc-800/60 transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Divider */}
          <div className="w-px h-5 bg-zinc-800 shrink-0" aria-hidden="true" />

          {/* Quick Access Icons */}
          <nav
            ref={mobileNav}
            className={cn(
              "flex h-11 min-w-0 flex-1 items-center px-1",
              overflow.length > 0 && "justify-around",
            )}
            aria-label="Mobile quick access"
          >
            {topModules.slice(0, visibleCount).map((mod) => {
              const Icon = mod.icon;
              const isActive = currentModule === mod.slug;
              return (
                <Link
                  key={mod.slug}
                  prefetch={false}
                  href={`/admin/${mod.slug}`}
                  aria-label={mod.name}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex items-center justify-center w-11 h-11 rounded-lg transition-all duration-200 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                    isActive
                      ? "bg-accent/15 text-accent"
                      : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50",
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {isActive && (
                    <span
                      className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-accent"
                      aria-hidden="true"
                    />
                  )}
                </Link>
              );
            })}
            {slots > 0 && overflow.length > 0 && (
              <ActionMenu
                label="More shortcuts"
                icon={Ellipsis}
                active={overflow.some((mod) => mod.slug === currentModule)}
                panelClassName="max-w-[calc(100vw-8rem)]"
              >
                {overflow.map(({ slug, name, icon: Icon }) => (
                  <Link
                    key={slug}
                    prefetch={false}
                    href={`/admin/${slug}`}
                    aria-current={currentModule === slug ? "page" : undefined}
                    className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-accent aria-[current=page]:bg-accent/15 aria-[current=page]:text-accent"
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="wrap-anywhere">{name}</span>
                  </Link>
                ))}
              </ActionMenu>
            )}
          </nav>
          <InboxButton mobile />
          {notesEnabled && (
            <button
              type="button"
              aria-label="Quick capture"
              className="flex h-12 w-12 shrink-0 items-center justify-center text-accent"
              onClick={() =>
                window.dispatchEvent(new Event("quick-capture-note"))
              }
            >
              <NotebookPen size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Desktop: Standard header */}
      <header
        data-zen-chrome
        className={
          pathname === "/admin"
            ? "hidden"
            : "hidden lg:block pb-3 mb-5 border-b border-zinc-800"
        }
      >
        <div className="flex min-h-10 items-center justify-between gap-4">
          {/* Quick Access Modules */}
          <nav
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 py-1"
            aria-label="Quick access"
          >
            {topModules.map((mod) => {
              const Icon = mod.icon;
              const isActive = currentModule === mod.slug;
              return (
                <Link
                  key={mod.slug}
                  prefetch={false}
                  href={`/admin/${mod.slug}`}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-1.5 px-2.5 py-2 rounded-lg transition-all duration-200 shrink-0",
                    isActive
                      ? "bg-accent/10 text-accent"
                      : "text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60",
                  )}
                >
                  <Icon
                    className={cn(
                      "w-4 h-4 transition-transform duration-200",
                      !isActive && "group-hover:scale-110",
                    )}
                    aria-hidden="true"
                  />
                  <span
                    className={cn(
                      "text-xs font-medium transition-colors",
                      isActive
                        ? "text-accent"
                        : "text-zinc-400 group-hover:text-zinc-200",
                    )}
                  >
                    {mod.name}
                  </span>
                  {isActive && (
                    <span
                      className="absolute -bottom-1 inset-x-3 h-0.5 rounded-full bg-accent"
                      aria-hidden="true"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Command Palette Hint */}
          <div className="flex items-center gap-2 shrink-0">
            <GlobalModuleSearch variant="header" />
            <kbd className="inline-flex items-center gap-1 px-2 py-1 text-xs text-zinc-500 bg-zinc-900/80 border border-zinc-800 rounded-lg font-mono">
              ⌘K
            </kbd>
          </div>
        </div>
      </header>
    </>
  );
}
