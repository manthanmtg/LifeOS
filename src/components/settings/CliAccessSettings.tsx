"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldOff,
  Terminal,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SkeletonBlock } from "@/components/ui/Skeletons";

/**
 * CLI Access settings panel.
 *
 * Fetches credential metadata separately from global Settings with no-store,
 * shows the single-token state (zero or one), issues and revokes tokens, and
 * reveals the one-time plaintext exactly once. The revealed token is cleared
 * on dismissal and unmount and is never persisted to localStorage, URLs,
 * analytics, logs or server-rendered markup. The whole panel hides when the
 * server reports the CLI feature as disabled.
 */

interface TokenMetadata {
  state: "absent" | "active" | "expired" | "revoked";
  generationId: string | null;
  mode: "read" | "write" | null;
  createdAt: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
}

interface InstallInfo {
  version: string;
  wheelUrl: string;
  installCommand: string;
  altInstallCommand: string;
  wheelSha256: string | null;
}

type Phase = "loading" | "ready" | "disabled" | "error";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}

function shortGeneration(value: string | null): string {
  if (!value) return "—";
  return value.slice(0, 8);
}

export function CliAccessSettings() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [metadata, setMetadata] = useState<TokenMetadata | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"read" | "write">("read");
  const [lifetimeDays, setLifetimeDays] = useState<30 | 90>(90);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reloadHint, setReloadHint] = useState(false);
  const [installInfo, setInstallInfo] = useState<InstallInfo | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const mountedRef = useRef(true);

  const load = useCallback(async () => {
    setError(null);
    setReloadHint(false);
    try {
      const response = await fetch("/api/admin/cli-token", {
        cache: "no-store",
      });
      if (response.status === 404) {
        // Feature disabled on this deployment.
        if (mountedRef.current) setPhase("disabled");
        return;
      }
      const payload = (await response.json()) as {
        success: boolean;
        data?: TokenMetadata;
        error?: unknown;
      };
      if (!mountedRef.current) return;
      if (response.ok && payload.success && payload.data) {
        setMetadata(payload.data);
        setPhase("ready");
      } else {
        setPhase("error");
        setError("Could not load CLI credential state.");
      }
    } catch {
      if (mountedRef.current) {
        setPhase("error");
        setError("Network error while loading CLI credential state.");
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void load();
    // Install metadata lives on a public endpoint; load it alongside the
    // credential state and hide the install section if unavailable.
    fetch("/api/cli/install-info", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (mountedRef.current && d?.success && d.data) {
          setInstallInfo(d.data as InstallInfo);
        }
      })
      .catch(() => undefined);
    return () => {
      mountedRef.current = false;
      // Clear any revealed plaintext on unmount.
      setRevealed(null);
    };
  }, [load]);

  const clearRevealed = useCallback(() => {
    setRevealed(null);
    setCopied(false);
    setConfirmRotate(false);
  }, []);

  const issueToken = async (replacement: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/cli-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          lifetimeDays,
          // A credential record in any state (active, revoked, expired)
          // requires the observed generation; `null` is first-issuance
          // semantics and the server answers 409 while a tombstone exists.
          expectedGeneration:
            replacement || (metadata && metadata.state !== "absent")
              ? (metadata?.generationId ?? null)
              : null,
        }),
      });
      const payload = (await response.json()) as {
        success: boolean;
        data?: { metadata: TokenMetadata; token: string };
        error?: { message?: string };
      };
      if (response.status === 409) {
        // Stale tab or conflicting state: reload server-truth first (load()
        // clears errors), then surface the server's reason so the click is
        // never silent.
        setConfirmRotate(false);
        setReloadHint(true);
        await load();
        setError(
          payload.error?.message ??
            "The credential changed. Review the state below and retry.",
        );
        return;
      }
      if (response.status === 201 && payload.success && payload.data) {
        setMetadata(payload.data.metadata);
        setRevealed(payload.data.token);
        setConfirmRotate(false);
      } else {
        setError(payload.error?.message ?? "Issuance failed.");
      }
    } catch {
      setError("Network error during issuance.");
    } finally {
      setBusy(false);
    }
  };

  const revokeToken = async () => {
    if (!metadata?.generationId) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/cli-token", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedGeneration: metadata.generationId }),
      });
      const payload = (await response.json()) as {
        success: boolean;
        data?: TokenMetadata;
        error?: { message?: string };
      };
      if (response.status === 409) {
        setConfirmRevoke(false);
        setReloadHint(true);
        await load();
        setError(
          payload.error?.message ??
            "The credential changed. Review the state below and retry.",
        );
        return;
      }
      if (response.ok && payload.success && payload.data) {
        setMetadata(payload.data);
        setConfirmRevoke(false);
        clearRevealed();
      } else {
        setError(payload.error?.message ?? "Revocation failed.");
      }
    } catch {
      setError("Network error during revocation.");
    } finally {
      setBusy(false);
    }
  };

  const copyToken = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  if (phase === "loading") {
    return (
      <section className="space-y-4" aria-busy="true">
        <div className="bg-zinc-900/60 border border-zinc-400/20 rounded-3xl p-6 space-y-4">
          <SkeletonBlock className="h-6 w-48 rounded" />
          <SkeletonBlock className="h-4 w-2/3 rounded" />
          <SkeletonBlock className="h-24 w-full rounded-2xl" />
        </div>
      </section>
    );
  }

  if (phase === "disabled") {
    // Feature flag off on this deployment: render nothing.
    return null;
  }

  const isActive = metadata?.state === "active";

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-zinc-800/80 rounded-xl border border-zinc-700/50">
          <KeyRound className="w-5 h-5 text-zinc-300" />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-zinc-50 tracking-tight">
            CLI Access
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            One personal access token for the lifeoscli command line. Rotating
            or revoking it immediately invalidates every copy.
          </p>
        </div>
      </div>

      {reloadHint && (
        <p className="text-xs text-warning flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5" />
          The credential changed in another tab. Review the state below and
          retry.
        </p>
      )}
      {error && (
        <p className="text-xs text-danger flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5" />
          {error}
        </p>
      )}

      <div className="bg-zinc-900/60 border border-zinc-400/20 rounded-3xl p-6 space-y-6">
        {/* Install */}
        {installInfo && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-zinc-400" />
              <h3 className="text-sm font-semibold text-zinc-200">
                Install the CLI (v{installInfo.version})
              </h3>
              <button
                type="button"
                onClick={() => setShowHelp(true)}
                aria-label="How to install, update, verify or uninstall the CLI"
                title="How to install, update, verify or uninstall the CLI"
                className="ml-auto p-1.5 rounded-lg text-zinc-400 hover:text-accent hover:bg-accent/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>
            {(
              [
                {
                  key: "install",
                  text: installInfo.installCommand,
                  alt: installInfo.altInstallCommand,
                },
                {
                  key: "login",
                  text: `lifeoscli auth login --server ${window.location.origin}`,
                  alt: null,
                },
              ] as const
            ).map((cmd) => (
              <div
                key={cmd.key}
                className="flex items-center gap-2 bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3"
              >
                <code className="flex-1 font-mono text-xs text-zinc-300 overflow-x-auto no-scrollbar whitespace-nowrap">
                  {cmd.text}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(cmd.key, cmd.text)}
                  aria-label={`Copy ${cmd.key} command`}
                  className="p-2 rounded-lg text-zinc-400 hover:text-accent shrink-0"
                >
                  {copiedKey === cmd.key ? (
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            ))}
            <p className="text-xs text-zinc-500">
              pipx isolates the client;{" "}
              <code className="text-zinc-400">
                {installInfo.altInstallCommand.split(" ").slice(0, 4).join(" ")}
              </code>{" "}
              works too. The wheel is served by this app — nothing external is
              involved
              {installInfo.wheelSha256
                ? ` (sha256 ${installInfo.wheelSha256.slice(0, 16)}…)`
                : ""}
              .
            </p>
          </div>
        )}

        {showHelp &&
          installInfo &&
          createPortal(
            <CliHelpModal
              info={installInfo}
              serverOrigin={window.location.origin}
              onClose={() => setShowHelp(false)}
            />,
            document.body,
          )}

        {/* Current credential state */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              State
            </p>
            <p
              className={cn(
                "font-medium",
                isActive && "text-success",
                metadata?.state === "absent" && "text-zinc-400",
                (metadata?.state === "revoked" ||
                  metadata?.state === "expired") &&
                  "text-danger",
              )}
            >
              {metadata?.state ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              Active tokens
            </p>
            <p className="font-medium text-zinc-300">{isActive ? 1 : 0}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              Mode
            </p>
            <p className="font-medium text-zinc-300">
              {metadata?.mode
                ? metadata.mode === "write"
                  ? "read/write"
                  : "read-only"
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              Generation
            </p>
            <p className="font-mono text-xs text-zinc-400">
              {shortGeneration(metadata?.generationId ?? null)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              Created
            </p>
            <p className="text-xs text-zinc-400">
              {formatDate(metadata?.createdAt ?? null)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              Expires
            </p>
            <p className="text-xs text-zinc-400">
              {formatDate(metadata?.expiresAt ?? null)}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              Last used
            </p>
            <p className="text-xs text-zinc-400">
              {formatDate(metadata?.lastUsedAt ?? null)}
            </p>
          </div>
        </div>

        {/* Issuance controls */}
        <div className="space-y-4 border-t border-zinc-800/80 pt-6">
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
          <p className="text-xs text-zinc-500">
            Write access also includes read access. The token is shown once;
            keep it in your password manager or secret store.
          </p>

          {!isActive ? (
            <button
              type="button"
              onClick={() => void issueToken(false)}
              disabled={busy}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border",
                "bg-accent/15 border-accent/30 text-accent hover:bg-accent/25",
                busy && "opacity-60 cursor-not-allowed",
              )}
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              Create token
            </button>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-warning flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                Creating a new token replaces the current one immediately. Every
                client using a copy of the old token stops working — including
                any terminal or CI job holding it.
              </p>
              {!confirmRotate ? (
                <button
                  type="button"
                  onClick={() => setConfirmRotate(true)}
                  disabled={busy}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border bg-zinc-950/50 border-zinc-800/80 text-zinc-300 hover:text-zinc-50"
                >
                  <RefreshCw className="w-4 h-4" />
                  Replace token
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void issueToken(true)}
                    disabled={busy}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border",
                      "bg-danger/15 border-danger/30 text-danger hover:bg-danger/25",
                      busy && "opacity-60 cursor-not-allowed",
                    )}
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    Confirm replacement
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRotate(false)}
                    disabled={busy}
                    className="px-3 py-2.5 rounded-xl text-sm text-zinc-400 hover:text-zinc-200"
                  >
                    Cancel
                  </button>
                </div>
              )}
              {!confirmRevoke ? (
                <button
                  type="button"
                  onClick={() => setConfirmRevoke(true)}
                  disabled={busy}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border bg-zinc-950/50 border-zinc-800/80 text-zinc-400 hover:text-danger hover:border-danger/30"
                >
                  <ShieldOff className="w-4 h-4" />
                  Revoke token
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void revokeToken()}
                    disabled={busy}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border",
                      "bg-danger/15 border-danger/30 text-danger hover:bg-danger/25",
                      busy && "opacity-60 cursor-not-allowed",
                    )}
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldOff className="w-4 h-4" />
                    )}
                    Confirm revoke
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRevoke(false)}
                    disabled={busy}
                    className="px-3 py-2.5 rounded-xl text-sm text-zinc-400 hover:text-zinc-200"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* One-time reveal */}
        {revealed && (
          <div className="border-t border-zinc-800/80 pt-6 space-y-3">
            <p className="text-xs text-zinc-500 flex items-center gap-2">
              <Eye className="w-3.5 h-3.5" />
              Copy it now — it will not be shown again.
            </p>
            <div className="flex items-center gap-2 bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3">
              <input
                type="text"
                readOnly
                value={revealed}
                aria-label="Personal access token"
                onFocus={(event) => event.currentTarget.select()}
                className="flex-1 bg-transparent font-mono text-xs text-zinc-200 outline-none"
              />
              <button
                type="button"
                onClick={() => void copyToken()}
                aria-label="Copy token"
                className="p-2 rounded-lg text-zinc-400 hover:text-accent"
              >
                {copied ? (
                  <CheckCircle2 className="w-4 h-4 text-success" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={clearRevealed}
                aria-label="Hide token"
                className="p-2 rounded-lg text-zinc-400 hover:text-zinc-200"
              >
                <EyeOff className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl bg-zinc-950/50 border border-zinc-800/60 p-3 font-mono text-xs text-zinc-400 space-y-1 overflow-x-auto">
              <p className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-zinc-500">
                  <Terminal className="w-3 h-3" />
                  Login example (token stays out of your shell history):
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      "login-example",
                      `lifeoscli auth login --server ${window.location.origin} --token-stdin <<'EOF'\n${revealed}\nEOF`,
                    )
                  }
                  aria-label="Copy login example"
                  className="p-1 rounded-md text-zinc-400 hover:text-accent shrink-0"
                >
                  {copiedKey === "login-example" ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </p>
              <p>
                lifeoscli auth login --server {window.location.origin}{" "}
                --token-stdin {"<<'EOF'"}
              </p>
              <p className="select-text">{revealed}</p>
              <p>EOF</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** Steps for install / update / verify / uninstall, shown on demand. */
function CliHelpModal({
  info,
  serverOrigin,
  onClose,
}: {
  info: InstallInfo;
  serverOrigin: string;
  onClose: () => void;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const sections: {
    title: string;
    steps: string[];
  }[] = [
    {
      title: "Install (first time)",
      steps: [
        info.installCommand,
        `lifeoscli auth login --server ${serverOrigin}`,
        "lifeoscli auth status",
      ],
    },
    {
      title: "Update an existing install",
      steps: [
        "lifeoscli update-self",
        // Fallback for installs the CLI cannot touch in place.
        `pipx install --force ${info.wheelUrl}`,
      ],
    },
    {
      title: "Check what you have",
      steps: ["lifeoscli --version", "lifeoscli auth status"],
    },
    {
      title: "Uninstall",
      steps: ["pipx uninstall lifeoscli"],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cli-help-title"
        onClick={(event) => event.stopPropagation()}
        className="relative w-full max-w-lg max-h-[85vh] overflow-y-auto no-scrollbar bg-zinc-900 border border-zinc-400/20 rounded-3xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              id="cli-help-title"
              className="text-lg font-semibold text-zinc-50 tracking-tight"
            >
              CLI lifecycle
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Install, update, verify, or remove the lifeoscli client. The wheel
              is served by this app; nothing external is involved.
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sections.map((section) => (
          <div key={section.title} className="space-y-2">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              {section.title}
            </p>
            {section.steps.map((step, index) => (
              <div
                key={`${section.title}-${index}`}
                className="flex items-center gap-2 bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-2.5"
              >
                <code className="flex-1 font-mono text-xs text-zinc-300 overflow-x-auto no-scrollbar whitespace-nowrap">
                  {step}
                </code>
                <button
                  type="button"
                  onClick={() => void copy(`${section.title}-${index}`, step)}
                  aria-label={`Copy command: ${step}`}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-accent shrink-0"
                >
                  {copiedKey === `${section.title}-${index}` ? (
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            ))}
          </div>
        ))}

        <p className="text-xs text-zinc-500 border-t border-zinc-800/80 pt-4">
          Updating never touches your credentials — tokens live in the OS
          keyring and on this server. Rotation and revocation always happen here
          in Settings. pipx requires the <code>.whl</code> URL (the redirect
          endpoint is for curl-based flows).
        </p>
      </div>
    </div>
  );
}
