"use client";
import { Check, Link2 } from "lucide-react";
import { useEffect, useState } from "react";

export default function CopyPostLink() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <button
      className="inline-flex min-h-11 items-center gap-2 text-sm text-zinc-300 hover:text-accent"
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(
            location.origin + location.pathname,
          );
          setMessage("Copied");
        } catch {
          setMessage("Copy from address bar");
        }
      }}
    >
      {message === "Copied" ? <Check size={16} /> : <Link2 size={16} />}{" "}
      {message || "Copy link"}
    </button>
  );
}
