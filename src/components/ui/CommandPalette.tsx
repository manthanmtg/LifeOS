"use client";

import { canNavigate } from "@/hooks/useUnsavedChanges";

import QuickCapture from "@/modules/notes/QuickCapture";
import { fetchSystem } from "@/lib/fetch-system";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useAdminNavigate } from "@/components/shell/AdminNavigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  ArrowRight,
  Palette,
  LayoutDashboard,
  FileText,
  DollarSign,
  User,
  Settings,
  Calculator,
  Wheat,
  CreditCard,
  BookOpen,
  Library,
  BookHeart,
  NotebookPen,
  Lightbulb,
  Target,
  BarChart3,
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
  Map,
  ShoppingBag,
  HeartPulse,
  Dumbbell,
  PenLine,
  Tv,
  Presentation,
  WalletCards,
  HandCoins,
  ShieldCheck,
  Plane,
  Umbrella,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getOrderedAdminModules, type SystemConfig } from "@/lib/admin-modules";
import { useDialogAccessibility } from "./Dialog";

interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

const IconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  User,
  FileText,
  DollarSign,
  LayoutDashboard,
  Settings,
  Palette,
  Calculator,
  Wheat,
  CreditCard,
  BookOpen,
  Library,
  BookHeart,
  NotebookPen,
  Lightbulb,
  Target,
  BarChart3,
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
  Map,
  ShoppingBag,
  HeartPulse,
  Dumbbell,
  PenLine,
  Tv,
  Presentation,
  WalletCards,
  HandCoins,
  ShieldCheck,
  Plane,
  Umbrella,
};

export default function CommandPalette() {
  const [capture, setCapture] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const navigate = useAdminNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const hasRequestedConfigRef = useRef(false);
  const dialogRef = useDialogAccessibility({
    isOpen: open,
    onClose: () => setOpen(false),
    initialFocusRef: inputRef,
  });

  useEffect(() => {
    if (!open || hasRequestedConfigRef.current) return;

    hasRequestedConfigRef.current = true;
    fetchSystem()
      .then((r) => r.json())
      .then((d) => setConfig((d.data || null) as SystemConfig | null))
      .catch(() => {});
  }, [open]);

  const commands: CommandItem[] = useMemo(() => {
    const modules = getOrderedAdminModules(config);
    return [
      {
        id: "nav-dashboard",
        label: "Go to Dashboard",
        icon: LayoutDashboard,
        action: () => canNavigate() && navigate("/admin"),
      },
      ...(modules.some((mod) => mod.key === "notes")
        ? [
            {
              id: "note-append",
              label: "Quick capture",
              description: "Append to a note",
              icon: NotebookPen,
              action: () => setCapture(true),
            },
          ]
        : []),
      ...modules.map((module) => ({
        id: `nav-${module.key}`,
        label: `Go to ${module.name}`,
        description: module.description,
        icon: IconMap[module.icon] || User,
        action: () => canNavigate() && navigate(module.href),
      })),
      {
        id: "nav-settings",
        label: "Go to Settings",
        icon: Settings,
        action: () => canNavigate() && navigate("/admin/settings"),
      },
      {
        id: "action-theme",
        label: "Change Theme",
        description: "Open theme gallery",
        icon: Palette,
        action: () => canNavigate() && navigate("/admin/settings"),
      },
    ];
  }, [config, navigate]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.toLowerCase();

    return normalizedQuery
      ? commands.filter(
          (cmd) =>
            cmd.label.toLowerCase().includes(normalizedQuery) ||
            cmd.description?.toLowerCase().includes(normalizedQuery),
        )
      : commands;
  }, [commands, query]);

  // Cmd+K global shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery("");
            setSelectedIndex(0);
          }
          return next;
        });
      }
    };
    const quickCapture = () => setCapture(true);
    window.addEventListener("quick-capture-note", quickCapture);
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      window.removeEventListener("quick-capture-note", quickCapture);
    };
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (filtered.length) {
          const step = e.key === "ArrowDown" ? 1 : -1;
          const next =
            (selectedIndex + step + filtered.length) % filtered.length;
          setSelectedIndex(next);
          resultsRef.current?.children[next]?.scrollIntoView({
            block: "nearest",
          });
        }
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
        setOpen(false);
      }
    },
    [filtered, selectedIndex],
  );

  if (capture) return <QuickCapture close={() => setCapture(false)} />;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm z-[100]"
            aria-hidden="true"
          />
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            transition={{ duration: 0.15 }}
            className="fixed top-[20%] left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-lg sm:w-full z-[101]"
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            tabIndex={-1}
          >
            <div className="bg-zinc-900/90 backdrop-blur-2xl border border-zinc-800/50 rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden">
              {/* Search input */}
              <div className="flex items-center gap-3 px-4 border-b border-zinc-800 focus-within:bg-accent/5">
                <Search className="w-5 h-5 text-zinc-500 shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  placeholder="Type a command or search..."
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSelectedIndex(0);
                  }}
                  onKeyDown={handleKeyDown}
                  className="flex-1 bg-transparent py-4 text-sm text-zinc-100 placeholder-zinc-500 outline-hidden!"
                  aria-label="Search commands"
                  role="combobox"
                  aria-expanded="true"
                  aria-autocomplete="list"
                  aria-controls="command-results"
                  aria-activedescendant={filtered[selectedIndex]?.id}
                />
                <kbd className="text-xs text-zinc-500 bg-zinc-800 px-1.5 py-0.5 rounded border border-zinc-700 font-mono">
                  ESC
                </kbd>
              </div>

              {/* Results */}
              <div
                ref={resultsRef}
                id="command-results"
                role="listbox"
                aria-label="Command results"
                className="max-h-[320px] overflow-y-auto p-2"
              >
                {filtered.length === 0 && (
                  <div className="py-8 text-center text-zinc-500 text-sm">
                    No results found
                  </div>
                )}
                {filtered.map((cmd, i) => {
                  const Icon = cmd.icon;
                  return (
                    <button
                      key={cmd.id}
                      id={cmd.id}
                      role="option"
                      tabIndex={-1}
                      aria-selected={i === selectedIndex}
                      onClick={() => {
                        cmd.action();
                        setOpen(false);
                      }}
                      onMouseEnter={() => setSelectedIndex(i)}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors text-left",
                        i === selectedIndex
                          ? "bg-accent/15 text-accent"
                          : "text-zinc-400 hover:bg-zinc-800",
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{cmd.label}</p>
                        {cmd.description && (
                          <p className="text-xs text-zinc-500 truncate">
                            {cmd.description}
                          </p>
                        )}
                      </div>
                      {i === selectedIndex && (
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="px-4 py-2.5 border-t border-zinc-800 flex flex-wrap gap-x-4 gap-y-1 items-center text-xs text-zinc-500">
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 bg-zinc-800 rounded border border-zinc-700 font-mono">
                    ↑↓
                  </kbd>{" "}
                  Navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 bg-zinc-800 rounded border border-zinc-700 font-mono">
                    ↵
                  </kbd>{" "}
                  Select
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 bg-zinc-800 rounded border border-zinc-700 font-mono">
                    esc
                  </kbd>{" "}
                  Close
                </span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
