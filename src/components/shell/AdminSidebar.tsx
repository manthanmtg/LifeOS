"use client";
import { InboxButton } from "@/components/notifications/Inbox";

import { fetchSystem } from "@/lib/fetch-system";

import Link from "@/components/shell/AdminNavigation";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Fragment, useCallback, useState, useEffect, useMemo } from "react";
import {
  getOrderedAdminModules,
  type AdminModuleItem,
  type SystemConfig,
} from "@/lib/admin-modules";
import {
  LayoutDashboard,
  PanelLeft,
  Pin,
  PinOff,
  Layers,
  Settings,
  User,
  FileText,
  DollarSign,
  LogOut,
  CreditCard,
  X,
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
  ExternalLink,
  Bot,
  Users,
  Car,
  MapPin,
  Wrench,
  Home,
  Map as MapIcon,
  ShoppingBag,
  HeartPulse,
  Dumbbell,
  PenLine,
  Tv,
  Presentation,
  Receipt,
  WalletCards,
  HandCoins,
  ShieldCheck,
  Plane,
  Umbrella,
  Gift,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import GlobalModuleSearch from "@/components/shell/GlobalModuleSearch";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { moduleRegistry } from "@/registry";

interface LinkItem {
  href: string;
  name: string;
  icon: LucideIcon;
  pinned?: boolean;
}

const sections = {
  Money: [
    "expenses",
    "expense-spaces",
    "recurring-expenses",
    "emi-tracker",
    "bills",
    "lending",
    "insurance",
    "calculators",
    "wishlist",
  ],
  Wellness: ["journal", "fitness", "habits", "health", "people"],
  Work: [
    "todo",
    "calendar",
    "reminders",
    "notes",
    "ideas",
    "whiteboard",
    "compass",
    "slides",
    "ai-usage",
  ],
  Library: ["reading", "bookshelf", "binge", "blog", "portfolio", "analytics"],
};
function groupOf(link: LinkItem) {
  if (link.pinned) return "Pinned";
  return (
    Object.entries(sections).find(([, slugs]) =>
      slugs.includes(link.href.split("/")[2]),
    )?.[0] || "Home & outdoors"
  );
}
function renderNavLinks(
  links: LinkItem[],
  pathname: string,
  setMobileOpen: (v: boolean) => void,
  label: string,
  grouped = false,
  togglePin?: (href: string) => void,
) {
  return (
    <nav className="space-y-1" aria-label={label}>
      {links.map((link, i) => {
        const Icon = link.icon;
        const isActive = pathname === link.href;
        return (
          <Fragment key={link.href}>
            {grouped &&
              (i === 0 || groupOf(link) !== groupOf(links[i - 1])) && (
                <p className="px-3 pt-4 pb-1 text-xs font-semibold text-zinc-400">
                  {groupOf(link)}
                </p>
              )}
            <div className="group flex items-center">
              <Link
                title={link.name}
                href={link.href}
                prefetch={false}
                onClick={() => setMobileOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex flex-1 min-w-0 items-center gap-2 pl-3 pr-1 py-2 rounded-lg transition-colors min-h-[44px] lg:min-h-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950 text-zinc-400 hover:text-zinc-200",
                  isActive
                    ? "text-zinc-50 font-semibold"
                    : "hover:bg-zinc-900 hover:text-zinc-300",
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="sidebar-active-pill"
                    className="absolute inset-0 rounded-lg bg-accent/12"
                    transition={{ type: "spring", bounce: 0.15, duration: 0.4 }}
                  />
                )}
                <Icon
                  className={cn(
                    "w-4 h-4 shrink-0 relative z-10",
                    isActive ? "text-accent" : "text-zinc-400",
                  )}
                  aria-hidden="true"
                />
                <span className="relative z-10 break-words">{link.name}</span>
              </Link>
              {togglePin && (
                <button
                  type="button"
                  onClick={() => togglePin(link.href)}
                  className={cn(
                    "grid size-11 lg:size-9 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-accent",
                    link.pinned
                      ? "text-accent"
                      : !isActive &&
                          "lg:pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                  )}
                  aria-label={
                    link.pinned ? "Unpin " + link.name : "Pin " + link.name
                  }
                  title={link.pinned ? "Unpin from sidebar" : "Pin to sidebar"}
                >
                  {link.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                </button>
              )}
            </div>
          </Fragment>
        );
      })}
    </nav>
  );
}

const IconMap: Record<string, LucideIcon> = {
  User,
  FileText,
  DollarSign,
  LayoutDashboard,
  Settings,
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
  Home,
  Map: MapIcon,
  ShoppingBag,
  HeartPulse,
  Dumbbell,
  PenLine,
  Tv,
  Presentation,
  Receipt,
  WalletCards,
  HandCoins,
  ShieldCheck,
  Plane,
  Umbrella,
  Gift,
};

export const ADMIN_SIDEBAR_CACHE_KEY = "lifeos-admin-sidebar-order-v1";

const registryModules: AdminModuleItem[] = Object.entries(moduleRegistry).map(
  ([key, module]) => ({
    key,
    href: `/admin/${key}`,
    name: module.name,
    description: module.description,
    tags: module.tags,
    icon: module.icon,
  }),
);

const registryModuleMap = new globalThis.Map(
  registryModules.map((module) => [module.key, module]),
);

function readCachedModuleOrder(key = ADMIN_SIDEBAR_CACHE_KEY): string[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;

    const normalized = Array.from(
      new Set(
        parsed.filter((value): value is string => typeof value === "string"),
      ),
    );

    return normalized;
  } catch {
    return null;
  }
}

function writeCachedModuleOrder(
  order: string[],
  key = ADMIN_SIDEBAR_CACHE_KEY,
) {
  try {
    window.localStorage.setItem(key, JSON.stringify(order));
  } catch {
    // localStorage unavailable or quota issue; fail silently
  }
}

export default function AdminSidebar() {
  const pathname = usePathname();
  const [collapsed, collapse] = useState(false);
  const [grouped, group] = useState(false);
  function toggle(key: string, value: boolean, set: (v: boolean) => void) {
    set(!value);
    try {
      localStorage.setItem(key, value ? "0" : "1");
    } catch {
      /* optional */
    }
  }
  const [pinned, setPinned] = useState<string[]>([]);
  function togglePin(href: string) {
    const next = pinned.includes(href)
      ? pinned.filter((item) => item !== href)
      : [...pinned, href];
    setPinned(next);
    writeCachedModuleOrder(next, "sidebar.pins");
  }
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const mobileDrawerRef = useDialogAccessibility({
    isOpen: mobileOpen,
    onClose: closeMobile,
  });
  const [siteTitle, setSiteTitle] = useState("Life OS");
  const [config, setConfig] = useState<SystemConfig | null>(null);
  // Start with the server order during hydration, then use the cached order while loading.
  const [cachedModuleOrder, setCachedModuleOrder] = useState<string[] | null>(
    null,
  );

  useEffect(() => {
    async function loadConfig() {
      try {
        collapse(localStorage.getItem("sidebar.compact") === "1");
        group(localStorage.getItem("sidebar.groups") === "1");
      } catch {
        /* optional */
      }
      setPinned(readCachedModuleOrder("sidebar.pins") ?? []);
      const cached = readCachedModuleOrder();
      if (cached) setCachedModuleOrder(cached);
      try {
        const r = await fetchSystem();
        const d = await r.json();
        const cfg = d.data as SystemConfig | undefined;
        if (cfg?.site_title) {
          setSiteTitle(cfg.site_title);
        }
        setConfig(cfg || null);

        const orderedModules = getOrderedAdminModules(cfg || null);
        const orderedKeys = orderedModules.map((module) => module.key);
        writeCachedModuleOrder(orderedKeys);

        setCachedModuleOrder(orderedKeys);
      } catch {
        if (cached === null) {
          const orderedModules = getOrderedAdminModules(null);
          const fallbackKeys = orderedModules.map((module) => module.key);
          setCachedModuleOrder(fallbackKeys);
        }
        // silently fail
      }
    }
    loadConfig();
  }, []);

  useEffect(() => {
    if (!config?.site_icon) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (link) link.href = config.site_icon;
    const apple = document.querySelector<HTMLLinkElement>(
      'link[rel="apple-touch-icon"]',
    );
    if (apple) apple.href = config.site_icon;
  }, [config?.site_icon]);

  const sortedModules = useMemo(() => {
    const moduleOrder = cachedModuleOrder
      ? cachedModuleOrder
          .map((moduleKey) => registryModuleMap.get(moduleKey))
          .filter((module): module is AdminModuleItem => Boolean(module))
          .map((module) => ({
            href: module.href,
            name: module.name,
            icon: IconMap[module.icon] || User,
          }))
      : getOrderedAdminModules(config).map((module) => ({
          href: module.href,
          name: module.name,
          icon: IconMap[module.icon] || User,
        }));

    const byHref = new Map(moduleOrder.map((item) => [item.href, item]));
    const favorites = pinned.flatMap((href) => {
      const item = byHref.get(href);
      return item ? [{ ...item, pinned: true }] : [];
    });
    const rest = moduleOrder.filter((item) => !pinned.includes(item.href));
    if (grouped) rest.sort((a, b) => groupOf(a).localeCompare(groupOf(b)));
    return [...favorites, ...rest];
  }, [cachedModuleOrder, config, grouped, pinned]);

  const links = useMemo(
    () => [
      { href: "/admin", name: "Dashboard", icon: LayoutDashboard },
      ...sortedModules,
      { href: "/admin/settings", name: "System Settings", icon: Settings },
    ],
    [sortedModules],
  );

  useEffect(() => {
    const handler = () => setMobileOpen(true);
    window.addEventListener("open-mobile-sidebar", handler);
    return () => window.removeEventListener("open-mobile-sidebar", handler);
  }, []);

  return (
    <>
      {/* Mobile drawer overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              data-zen-chrome
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="lg:hidden fixed inset-0 bg-zinc-950/60 backdrop-blur-sm z-[60]"
            />
            <motion.div
              ref={mobileDrawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              tabIndex={-1}
              data-zen-chrome
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="lg:hidden fixed left-0 top-0 h-dvh w-[85vw] max-w-[280px] bg-[var(--surface)] border-r border-zinc-800/80 flex flex-col text-sm text-zinc-400 z-[70] shadow-lg shadow-zinc-950/40 [padding-top:env(safe-area-inset-top)] [padding-bottom:env(safe-area-inset-bottom)] focus:outline-none"
            >
              <div className="flex items-center justify-between p-6">
                <div className="flex items-center gap-3 min-w-0">
                  {config?.site_icon ? (
                    <Image
                      src={config.site_icon}
                      alt=""
                      width={32}
                      height={32}
                      unoptimized
                      className="w-8 h-8 rounded-lg object-contain shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0">
                      <LayoutDashboard className="w-4 h-4 text-accent" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-zinc-50 font-semibold tracking-tight text-lg leading-tight truncate">
                      {siteTitle}
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Admin Command Center
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 -mr-2 flex items-center justify-center min-w-[44px] min-h-[44px] rounded-md text-zinc-500 hover:bg-zinc-900/50 hover:text-zinc-300 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="px-4 space-y-1 pb-2">
                {renderNavLinks(
                  links.slice(0, 1),
                  pathname,
                  setMobileOpen,
                  "Main navigation",
                )}
                <GlobalModuleSearch
                  variant="sidebar"
                  initialConfig={config}
                  onSelect={() => setMobileOpen(false)}
                />
              </div>
              <div className="flex-1 px-4 space-y-1 overflow-y-auto min-h-0">
                {renderNavLinks(
                  links.slice(1, -1),
                  pathname,
                  setMobileOpen,
                  "Modules",
                  grouped,
                  togglePin,
                )}
              </div>
              <div className="p-4 border-t border-zinc-800 space-y-1">
                <Link
                  href="/admin/settings"
                  onClick={() => setMobileOpen(false)}
                  aria-current={
                    pathname === "/admin/settings" ? "page" : undefined
                  }
                  className="flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-zinc-400 hover:bg-zinc-900 hover:text-zinc-300 transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
                >
                  <Settings className="w-4 h-4" /> System Settings
                </Link>
                <Link
                  href="/?public=1"
                  onClick={() => setMobileOpen(false)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-zinc-400 hover:bg-zinc-900 hover:text-zinc-300 transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
                >
                  <ExternalLink className="w-4 h-4" /> Public View
                </Link>
                <button
                  onClick={async () => {
                    await fetch("/api/auth/logout", { method: "POST" });
                    window.location.href = "/";
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-zinc-400 hover:bg-zinc-900 transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
                >
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Desktop sidebar */}
      <div
        data-zen-chrome
        className={cn(
          "hidden lg:flex h-full bg-[var(--surface)] border-r border-zinc-800/80 flex-col text-sm text-zinc-400 shrink-0",
          collapsed ? "w-[76px] [&_nav_a_span]:sr-only" : "w-60",
        )}
      >
        <div
          className={cn(
            "flex items-center gap-1 py-4",
            collapsed ? "justify-center" : "px-3",
          )}
        >
          {!collapsed && (
            <>
              <div className="flex items-center gap-2 min-w-0">
                {config?.site_icon ? (
                  <Image
                    src={config.site_icon}
                    alt=""
                    width={32}
                    height={32}
                    unoptimized
                    className="w-8 h-8 rounded-lg object-contain shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0">
                    <LayoutDashboard className="w-4 h-4 text-accent" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-zinc-50 font-semibold tracking-tight text-sm leading-tight line-clamp-2 break-words">
                    {siteTitle}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">Workspace</p>
                </div>
              </div>
            </>
          )}
          {!collapsed && (
            <button
              title="Group modules by domain"
              aria-label="Group modules by domain"
              aria-pressed={grouped}
              className={cn(
                "ml-auto p-2 rounded-lg hover:bg-zinc-800",
                grouped && "text-accent bg-accent/10",
              )}
              onClick={() => toggle("sidebar.groups", grouped, group)}
            >
              <Layers size={16} />
            </button>
          )}
          <button
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-2 rounded-lg hover:bg-zinc-800"
            onClick={() => toggle("sidebar.compact", collapsed, collapse)}
          >
            <PanelLeft size={16} />
          </button>
        </div>
        <div className="px-4 space-y-1 pb-2">
          {renderNavLinks(
            links.slice(0, 1),
            pathname,
            setMobileOpen,
            "Main navigation",
          )}
        </div>
        <div className="flex-1 px-4 space-y-1 overflow-y-auto min-h-0">
          {renderNavLinks(
            links.slice(1, -1),
            pathname,
            setMobileOpen,
            "Modules",
            grouped && !collapsed,
            collapsed ? undefined : togglePin,
          )}
        </div>
        <div
          className={cn(
            "p-3 border-t border-zinc-800 mt-auto space-y-1",
            collapsed && "[&>a]:justify-center [&>button]:justify-center",
          )}
        >
          <InboxButton collapsed={collapsed} />
          <Link
            href="/admin/settings"
            prefetch={false}
            aria-current={pathname === "/admin/settings" ? "page" : undefined}
            className="flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-zinc-400 hover:bg-zinc-900 hover:text-zinc-300 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
          >
            <Settings className="w-4 h-4" />{" "}
            <span className={collapsed ? "sr-only" : ""}>System Settings</span>
          </Link>
          <Link
            href="/?public=1"
            prefetch={false}
            className="flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-zinc-400 hover:bg-zinc-900 hover:text-zinc-300 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
          >
            <ExternalLink className="w-4 h-4" />{" "}
            <span className={collapsed ? "sr-only" : ""}>Public View</span>
          </Link>
          <button
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              window.location.href = "/";
            }}
            className="flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-zinc-400 hover:bg-zinc-900 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
          >
            <LogOut className="w-4 h-4" />{" "}
            <span className={collapsed ? "sr-only" : ""}>Logout</span>
          </button>
        </div>
      </div>
    </>
  );
}
