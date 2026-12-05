"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldOff,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * CLI device login approval: `/admin/cli/device`.
 *
 * The lifeos CLI on a (possibly remote) machine shows a short code. The
 * admin enters it here, picks name/mode/lifetime, and approves — the
 * server mints a fresh named token (encrypted at rest) and the CLI picks
 * it up by polling. The token is never displayed on this page.
 */

const USER_CODE_PATTERN = /^[A-Z2-9]{3}-[A-Z2-9]{3}$/;

type Phase = "enter" | "creating" | "approved" | "denied" | "failed";

function DeviceApproval() {
  const params = useSearchParams();
  const [phase, setPhase] = useState<Phase>("enter");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"read" | "write">("read");
  const [lifetimeDays, setLifetimeDays] = useState<30 | 90>(90);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    // Prefill the code from ?code= when the CLI can open a browser on the
    // same machine; typed entry is the cross-machine path.
    const prefilled = (params.get("code") ?? "").toUpperCase().trim();
    if (USER_CODE_PATTERN.test(prefilled)) {
      setCode(prefilled);
    }
    const suggested = params.get("name")?.trim();
    if (suggested) {
      setName(suggested);
    }
    // Prefill once from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const codeValid = USER_CODE_PATTERN.test(code.trim().toUpperCase());
  const nameValid = name.trim().length > 0;

  const act = async (action: "approve" | "deny") => {
    setFailure(null);
    setPhase("creating");
    try {
      const response = await fetch(`/api/admin/cli-device/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userCode: code.trim().toUpperCase(),
          name: name.trim(),
          mode,
          lifetimeDays,
        }),
      });
      const payload = (await response.json()) as {
        success: boolean;
        data?: { state: string };
        error?: { message?: string };
      };
      if (!response.ok || !payload.success) {
        setPhase("failed");
        setFailure(
          payload.error?.message ??
            "The request failed. Check the code and retry.",
        );
        return;
      }
      if (action === "deny") {
        setPhase("denied");
        return;
      }
      setPhase("approved");
    } catch {
      setPhase("failed");
      setFailure("Network error while contacting the server.");
    }
  };

  if (phase === "approved") {
    return (
      <Shell>
        <p className="text-sm text-success flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          Approved. The CLI picks up its token on the next poll — check its
          terminal.
        </p>
        <p className="text-xs text-zinc-500">
          Token <span className="font-mono text-zinc-400">{name.trim()}</span>{" "}
          was created in Settings &rarr; CLI Access, where you can revoke it any
          time.
        </p>
      </Shell>
    );
  }

  if (phase === "denied") {
    return (
      <Shell>
        <p className="text-sm text-zinc-300 flex items-center gap-2">
          <ShieldOff className="w-4 h-4 text-warning" />
          Denied. The CLI has been told to stop; no token was created.
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="space-y-4">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Device code
          </span>
          <input
            type="text"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            maxLength={7}
            placeholder="ABC-123"
            aria-label="Device code"
            className="w-full bg-zinc-950/60 border border-zinc-800/80 rounded-xl px-3 py-2.5 text-sm font-mono tracking-widest text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          />
        </label>
        <div className="space-y-2">
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={64}
            placeholder="Token name (e.g. cloud-laptop)"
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
        </div>

        {failure && (
          <p className="text-xs text-danger flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            {failure}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void act("approve")}
            disabled={phase !== "enter" || !codeValid || !nameValid}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border flex-1 justify-center",
              "bg-accent/15 border-accent/30 text-accent hover:bg-accent/25",
              (phase !== "enter" || !codeValid || !nameValid) &&
                "opacity-60 cursor-not-allowed",
            )}
          >
            {phase === "creating" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            {phase === "creating" ? "Working…" : "Approve & mint token"}
          </button>
          <button
            type="button"
            onClick={() => void act("deny")}
            disabled={phase !== "enter" || !codeValid}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border bg-zinc-950/50 border-zinc-800/80 text-zinc-400 hover:text-danger hover:border-danger/30 disabled:opacity-60"
          >
            <ShieldOff className="w-4 h-4" />
            Deny
          </button>
        </div>
        <p className="text-xs text-zinc-500">
          Only approve codes you requested yourself with{" "}
          <code className="text-zinc-400">lifeos auth login --device</code>. The
          token is delivered encrypted to the CLI and never shown on this page.
        </p>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-zinc-900/60 border border-zinc-400/20 rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-zinc-800/80 rounded-xl border border-zinc-700/50">
            <KeyRound className="w-5 h-5 text-zinc-300" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-zinc-50 tracking-tight">
              CLI device login
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Approve a lifeos CLI running on another machine.
            </p>
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}

export default function CliDevicePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center p-6">
          <Loader2 className="w-6 h-6 animate-spin text-zinc-500" />
        </main>
      }
    >
      <DeviceApproval />
    </Suspense>
  );
}
