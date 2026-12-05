"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * CLI device approval: `/admin/cli/link`.
 *
 * The lifeos CLI on this machine opens this page with a loopback callback.
 * The admin picks the token name/mode/lifetime, clicks Approve, the server
 * mints a fresh named token, and the page delivers the plaintext to the
 * CLI's receiver. The token is never displayed, and delivery is refused
 * for anything that is not the loopback interface (anti-exfiltration).
 */

interface CallbackTarget {
  url: string;
  host: string;
  port: string;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost"]);

function parseCallback(raw: string | null): CallbackTarget | { error: string } {
  if (!raw) {
    return {
      error:
        "Missing callback parameter. Launch this page from `lifeos auth login --browser`.",
    };
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { error: "The callback parameter is not a valid URL." };
  }
  if (url.protocol !== "http:") {
    return {
      error: "Refused: the callback must be a plain loopback HTTP address.",
    };
  }
  if (!LOOPBACK_HOSTS.has(url.hostname)) {
    return {
      error:
        "Refused: tokens are only delivered to this machine's loopback interface (127.0.0.1 / localhost).",
    };
  }
  if (!url.pathname || url.pathname === "/") {
    return { error: "Refused: the callback needs a one-time secret path." };
  }
  return { url: raw, host: url.hostname, port: url.port || "80" };
}

type Phase = "confirm" | "creating" | "delivering" | "delivered" | "failed";

function LinkApproval() {
  const params = useSearchParams();
  const [phase, setPhase] = useState<Phase>("confirm");
  const [failure, setFailure] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"read" | "write">("read");
  const [lifetimeDays, setLifetimeDays] = useState<30 | 90>(90);
  const target = parseCallback(params.get("callback"));

  useEffect(() => {
    if (target && "url" in target) {
      setName(params.get("name")?.trim() || "cli-device");
    }
    // Only prefill once from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const approve = async () => {
    if (!("url" in target)) return;
    setFailure(null);
    setPhase("creating");
    try {
      // Mint a named token with the admin's existing session.
      const response = await fetch("/api/admin/cli-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), mode, lifetimeDays }),
      });
      const payload = (await response.json()) as {
        success: boolean;
        data?: { token: string };
        error?: { message?: string };
      };
      if (response.status !== 201 || !payload.success || !payload.data) {
        setPhase("failed");
        setFailure(
          payload.error?.message ??
            "The server refused to create the token. Fix the details and retry.",
        );
        return;
      }

      // Deliver the plaintext to the CLI's one-time loopback receiver.
      setPhase("delivering");
      const delivery = await fetch(target.url, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: `token=${encodeURIComponent(payload.data.token)}`,
      });
      if (!delivery.ok) {
        setPhase("failed");
        setFailure(
          "The CLI did not accept the token. Close this page and run `lifeos auth login --browser` again.",
        );
        return;
      }
      setPhase("delivered");
    } catch {
      setPhase("failed");
      setFailure(
        "Could not reach the CLI. Make sure `lifeos auth login --browser` is still running on this machine and retry.",
      );
    }
  };

  if ("error" in target) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-zinc-900/60 border border-danger/30 rounded-3xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-danger" />
            <h1 className="text-lg font-semibold text-zinc-50">Refused</h1>
          </div>
          <p className="text-sm text-zinc-400">{target.error}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-zinc-900/60 border border-zinc-400/20 rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-zinc-800/80 rounded-xl border border-zinc-700/50">
            <KeyRound className="w-5 h-5 text-zinc-300" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-zinc-50 tracking-tight">
              CLI device approval
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Approve a token for the lifeos CLI on this machine.
            </p>
          </div>
        </div>

        {phase === "delivered" ? (
          <div className="space-y-3">
            <p className="text-sm text-success flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              Token delivered to the CLI and verified. You can close this tab.
            </p>
            <p className="text-xs text-zinc-500">
              The token was created in Settings &rarr; CLI Access ({" "}
              <span className="font-mono text-zinc-400">{name.trim()}</span>),
              where you can revoke it any time.
            </p>
          </div>
        ) : phase === "failed" ? (
          <div className="space-y-3">
            <p className="text-sm text-danger flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {failure}
            </p>
            <button
              type="button"
              onClick={() => {
                setPhase("confirm");
                setFailure(null);
              }}
              className="px-3 py-2 rounded-xl text-xs text-zinc-400 hover:text-zinc-200 border border-zinc-800/80"
            >
              Back
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-zinc-400 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-success" />
              The token will be sent only to{" "}
              <code className="text-zinc-300">
                {target.host}:{target.port}
              </code>{" "}
              on this machine&apos;s loopback interface — it is never displayed.
            </p>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={64}
              placeholder="Token name"
              aria-label="Token name"
              className="w-full bg-zinc-950/60 border border-zinc-800/80 rounded-xl px-3 py-2.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            />
            <div className="flex flex-wrap gap-2">
              <div className="flex items-center gap-1 bg-zinc-950/60 border border-zinc-800/80 p-1 rounded-xl">
                {(
                  [
                    { id: "read", label: "Read-only" },
                    { id: "write", label: "Read/write" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMode(option.id)}
                    aria-pressed={mode === option.id}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                      mode === option.id
                        ? "bg-accent/15 text-accent shadow-sm"
                        : "text-zinc-500 hover:text-zinc-300",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 bg-zinc-950/60 border border-zinc-800/80 p-1 rounded-xl">
                {([30, 90] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setLifetimeDays(days)}
                    aria-pressed={lifetimeDays === days}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                      lifetimeDays === days
                        ? "bg-accent/15 text-accent shadow-sm"
                        : "text-zinc-500 hover:text-zinc-300",
                    )}
                  >
                    {days} days
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void approve()}
              disabled={phase !== "confirm" || name.trim().length === 0}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border w-full justify-center",
                "bg-accent/15 border-accent/30 text-accent hover:bg-accent/25",
                (phase !== "confirm" || name.trim().length === 0) &&
                  "opacity-60 cursor-not-allowed",
              )}
            >
              {phase === "confirm" ? (
                <KeyRound className="w-4 h-4" />
              ) : (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              {phase === "confirm"
                ? "Approve & deliver token"
                : phase === "creating"
                  ? "Creating token…"
                  : "Delivering to CLI…"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

export default function CliLinkPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center p-6">
          <Loader2 className="w-6 h-6 animate-spin text-zinc-500" />
        </main>
      }
    >
      <LinkApproval />
    </Suspense>
  );
}
