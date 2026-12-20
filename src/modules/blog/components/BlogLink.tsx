"use client";

import Link, { useLinkStatus } from "next/link";
import { type ComponentProps, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BlogListSkeleton, BlogPostSkeleton } from "@/components/ui/Skeletons";

// A route-level Suspense fallback leaves the archive hidden on script-free
// visits. Only cover the previous page during slow client navigations.
function PendingPage({ article }: { article: boolean }) {
  const { pending } = useLinkStatus();
  return pending ? <DelayedSkeleton article={article} /> : null;
}

function DelayedSkeleton({ article }: { article: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setVisible(true), 180);
    return () => clearTimeout(id);
  }, []);
  if (!visible) return null;
  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 top-16 z-20 overflow-hidden bg-zinc-950"
      role="status"
      aria-label={article ? "Loading article" : "Loading posts"}
    >
      {article ? <BlogPostSkeleton /> : <BlogListSkeleton />}
    </div>,
    document.body,
  );
}

export default function BlogLink({
  children,
  href,
  ...props
}: ComponentProps<typeof Link> & { href: string }) {
  return (
    <Link href={href} {...props}>
      {children}
      <PendingPage article={href.startsWith("/blog/")} />
    </Link>
  );
}
