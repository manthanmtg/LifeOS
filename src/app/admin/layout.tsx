"use client";
import { InboxProvider } from "@/components/notifications/Inbox";

import { AdminNavigation } from "@/components/shell/AdminNavigation";
import AdminSidebar from "@/components/shell/AdminSidebar";
import AdminHeader from "@/components/shell/AdminHeader";
import CommandPalette from "@/components/ui/CommandPalette";
import ZenModeProvider from "@/components/ZenMode";
import { preload } from "react-dom";
import { usePathname } from "next/navigation";
import { motion, MotionConfig } from "framer-motion";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/admin/login";

  if (isLoginPage) {
    return <>{children}</>;
  }

  // Start the shared authenticated read while the admin bundle hydrates.
  preload("/api/system", { as: "fetch", crossOrigin: "anonymous" });

  return (
    <MotionConfig reducedMotion="user">
      <AdminNavigation>
        <ZenModeProvider>
          <InboxProvider>
            <div className="workspace flex h-dvh bg-zinc-950 text-zinc-50 font-sans overflow-hidden">
              <AdminSidebar />
              <main className="min-w-0 flex-1 overflow-y-auto bg-zinc-950 relative">
                <div
                  className={`px-4 sm:px-6 lg:px-8 ${pathname === "/admin/crop-history" || pathname === "/admin/trips" || pathname === "/admin/places" || pathname === "/admin/insurance" ? "max-w-[1680px]" : "max-w-7xl"} mx-auto w-full pt-[calc(3.5rem+env(safe-area-inset-top))] lg:pt-4 [padding-bottom:max(1.5rem,env(safe-area-inset-bottom))]`}
                >
                  <AdminHeader />
                  <motion.div
                    key={pathname}
                    initial={false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                  >
                    {children}
                  </motion.div>
                </div>
              </main>
              <CommandPalette />
            </div>
          </InboxProvider>
        </ZenModeProvider>
      </AdminNavigation>
    </MotionConfig>
  );
}
