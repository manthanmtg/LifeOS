"use client";

import { useSyncExternalStore } from "react";
import {
  ChartColumn,
  Files,
  LayoutDashboard,
  ReceiptText,
  Settings2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ExpenseSpaceTab } from "../types";

const phoneQuery = "(width < 48rem)";

function subscribe(listener: () => void) {
  const query = window.matchMedia(phoneQuery);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function usePhoneLayout() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(phoneQuery).matches,
    () => false,
  );
}

const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "expenses", label: "Ledger", icon: ReceiptText },
  { id: "analytics", label: "Analytics", icon: ChartColumn },
  { id: "docs", label: "Docs", icon: Files },
] as const;

const adminTabs = [
  ...tabs,
  { id: "settings", label: "Settings", icon: Settings2 },
] as const;
export type SharedTab = (typeof tabs)[number]["id"];

type Props =
  | {
      active: ExpenseSpaceTab;
      onChange: (tab: ExpenseSpaceTab) => void;
      admin: true;
    }
  | { active: SharedTab; onChange: (tab: SharedTab) => void; admin?: false };

export default function MobileSpaceTabs(props: Props) {
  const items = props.admin ? adminTabs : tabs;
  return (
    <div
      role="tablist"
      aria-label="Expense space sections"
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center border-t border-zinc-800 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_var(--background)] backdrop-blur-xl md:hidden"
    >
      {items.map(({ id, label, icon: Icon }, index) => {
        const selected = props.active === id;
        return (
          <button
            key={id}
            id={`space-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls="space-tab-panel"
            tabIndex={selected ? 0 : -1}
            onKeyDown={(event) => {
              let next;
              switch (event.key) {
                case "ArrowRight":
                  next = (index + 1) % items.length;
                  break;
                case "ArrowLeft":
                  next = (index + items.length - 1) % items.length;
                  break;
                case "Home":
                  next = 0;
                  break;
                case "End":
                  next = items.length - 1;
                  break;
                default:
                  return;
              }
              event.preventDefault();
              const button =
                event.currentTarget.parentElement?.querySelectorAll("button")[
                  next
                ];
              button?.focus();
              button?.click();
            }}
            onClick={() => {
              if (selected) return;
              if (props.admin) props.onChange(id);
              else if (id !== "settings") props.onChange(id);
            }}
            className={cn(
              "relative flex h-[4.5rem] min-w-0 max-w-32 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent max-[360px]:tracking-tight",
              selected
                ? "font-semibold text-accent"
                : "text-zinc-400 hover:text-zinc-100",
            )}
          >
            <span
              className={cn(
                "grid h-8 w-12 place-items-center rounded-full transition-colors motion-reduce:transition-none",
                selected && "bg-accent/15",
              )}
            >
              <Icon
                aria-hidden="true"
                size={21}
                strokeWidth={selected ? 2.25 : 1.75}
              />
            </span>
            {label}
          </button>
        );
      })}
    </div>
  );
}
