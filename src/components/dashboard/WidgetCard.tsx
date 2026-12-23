"use client";

import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { memo, ReactNode } from "react";
import Link from "@/components/shell/AdminNavigation";

import { SkeletonBlock } from "@/components/ui/Skeletons";

const COLOR_MAP: Record<string, string> = {
  accent: "var(--accent)",
  success: "var(--success)",
  warning: "var(--warning)",
  danger: "var(--danger)",
};

function resolveColor(color: string): string {
  return COLOR_MAP[color] || color;
}

interface WidgetCardProps {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  footer?: ReactNode;
  loading?: boolean;
  href?: string;
  className?: string;

  accentColor?: string;
}

function WidgetCard({
  title,
  icon: Icon,
  children,
  footer,
  loading,
  href,
  className,

  accentColor = "accent",
}: WidgetCardProps) {
  const resolved = resolveColor(accentColor);
  const CardContent = (
    <div
      className={cn(
        "surface p-5 flex flex-col h-full motion-safe:transition-colors group",
        href && "hover:border-accent/50",
        className,
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4 relative z-10 min-w-0">
        <span className="min-w-0 truncate text-sm font-semibold text-zinc-200">
          {title}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110"
            style={{
              backgroundColor: `color-mix(in srgb, ${resolved} 10%, transparent)`,
              color: resolved,
            }}
          >
            <Icon aria-hidden="true" className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        {loading ? (
          <div
            role="status"
            aria-label={`Loading ${title} widget`}
            aria-busy="true"
            className="space-y-3 animate-pulse"
          >
            <SkeletonBlock className="h-8 w-1/3" />
            <SkeletonBlock className="h-4 w-2/3" />
            <SkeletonBlock className="h-4 w-1/2" />
          </div>
        ) : (
          children
        )}
      </div>

      {/* Footer */}
      {footer && !loading && (
        <div className="mt-4 pt-3 border-t border-zinc-800 relative z-10">
          {footer}
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        prefetch={false}
        aria-label={`Open ${title} module`}
        className="block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
      >
        {CardContent}
      </Link>
    );
  }

  return CardContent;
}

export default memo(WidgetCard);
