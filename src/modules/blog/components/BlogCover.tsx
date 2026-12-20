"use client";

import { useState } from "react";

/** Reserve the cover's space even when an author-hosted image cannot load. */
export default function BlogCover({
  src,
  alt,
  className,
  fallback,
  loading,
}: {
  src: string;
  alt: string;
  className: string;
  fallback?: React.ReactNode;
  loading?: "eager" | "lazy";
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  if (failedSource === src) {
    if (fallback) return fallback;
    return (
      <div
        className={className}
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      />
    );
  }
  return (
    // Author-hosted covers load directly, without a remote image proxy.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={loading}
      className={className}
      onError={() => setFailedSource(src)}
    />
  );
}
