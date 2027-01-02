"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/shell/AdminNavigation";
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
  MonitorSmartphone,
  Plus,
  RefreshCw,
  ShieldOff,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SkeletonBlock } from "@/components/ui/Skeletons";

/**
 * CLI Access settings panel: the token manager.
 *
 * Fetches the named-token list separately from global Settings with
 * no-store, creates / rotates / revokes / deletes tokens, and reveals the
 * one-time plaintext exactly once per issuance or rotation. Revealed
 * tokens are cleared on dismissal and unmount and are never persisted to
 * localStorage, URLs, analytics, logs or server-rendered markup. The whole
 * panel hides when the server reports the CLI feature as disabled.
 */

interface TokenMetadata {
  tokenId: string | null;
  name: string | null;
  state: "absent" | "active" | "expired" | "revoked";
  mode: "read" | "write" | null;
  createdAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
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
type PendingAction = {
  tokenId: string;
  kind: "rotate" | "revoke" | "delete";
} | null;

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}

const STATE_STYLES: Record<TokenMetadata["state"], string> = {
  active: "bg-success/15 text-success",
  expired: "bg-warning/15 text-warning",
  revoked: "bg-zinc-800/80 text-zinc-400",
  absent: "bg-zinc-800/80 text-zinc-400",
};

export function CliAccessSettings() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [tokens, setTokens] = useState<TokenMetadata[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadHint, setReloadHint] = useState(false);
  const [busy, setBusy] = useState(false);

  // Create form state.
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"read" | "write">("read");
  const [lifetimeDays, setLifetimeDays] = useState<30 | 90>(90);

  // One pending confirm per row; one reveal at a time.
  const [pending, setPending] = useState<PendingAction>(null);
  const [revealed, setRevealed] = useState<{
    token: string;
    name: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [installInfo, setInstallInfo] = useState<InstallInfo | null>(null);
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
        data?: { tokens?: TokenMetadata[] };
      };
      if (!mountedRef.current) return;
      if (response.ok && payload.success && payload.data) {
        setTokens(payload.data.tokens ?? []);
        setPhase("ready");
      } else {
        setPhase("error");
        setError("Could not load CLI token state.");
      }
    } catch {
      if (mountedRef.current) {
        setPhase("error");
        setError("Network error while loading CLI token state.");
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void load();
    // Install metadata lives on a public endpoint; load it alongside the
    // token list and hide the install section if unavailable.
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
    setPending(null);
  }, []);

  const handleConflict = useCallback(
    async (message: string | undefined, fallback: string) => {
      // Stale tab or conflicting state: reload server-truth first (load()
      // clears errors), then surface the server's reason so the click is
      // never silent.
      setPending(null);
      setReloadHint(true);
      await load();
      setError(message ?? fallback);
    },
    [load],
  );

  const createToken = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/cli-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, mode, lifetimeDays }),
      });
      const payload = (await response.json()) as {
        success: boolean;
        data?: { metadata: TokenMetadata; token: string };
        error?: { message?: string };
      };
      if (response.status === 409) {
        await handleConflict(
          payload.error?.message,
          "Could not create the token. Review the list and retry.",
        );
        return;
      }
      if (response.status === 201 && payload.success && payload.data) {
        setRevealed({
          token: payload.data.token,
          name: payload.data.metadata.name ?? "",
        });
        setName("");
        setPending(null);
        await load();
      } else {
        setError(payload.error?.message ?? "Token creation failed.");
      }
    } catch {
      setError("Network error during token creation.");
    } finally {
      setBusy(false);
    }
  };

  const rotateToken = async (tokenId: string) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/cli-token/${tokenId}/rotate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lifetimeDays }),
      });
      const payload = (await response.json()) as {
        success: boolean;
        data?: { metadata: TokenMetadata; token: string };
        error?: { message?: string };
      };
      if (response.status === 409) {
        await handleConflict(
          payload.error?.message,
          "The token changed. Review the list and retry.",
        );
        return;
      }
      if (response.status === 201 && payload.success && payload.data) {
        setRevealed({
          token: payload.data.token,
          name: payload.data.metadata.name ?? "",
        });
        setPending(null);
        await load();
      } else {
        setError(payload.error?.message ?? "Rotation failed.");
      }
    } catch {
      setError("Network error during rotation.");
    } finally {
      setBusy(false);
    }
  };

  const revokeToken = async (tokenId: string) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/cli-token/${tokenId}/revoke`, {
        method: "POST",
      });
      const payload = (await response.json()) as {
        success: boolean;
        error?: { message?: string };
      };
      if (response.status === 409) {
        await handleConflict(
          payload.error?.message,
          "The token changed. Review the list and retry.",
        );
        return;
      }
      if (response.ok && payload.success) {
        setPending(null);
        clearRevealed();
        await load();
      } else {
        setError(payload.error?.message ?? "Revocation failed.");
      }
    } catch {
      setError("Network error during revocation.");
    } finally {
      setBusy(false);
    }
  };

  const deleteToken = async (tokenId: string) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/cli-token/${tokenId}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        success: boolean;
        error?: { message?: string };
      };
      if (response.status === 409) {
        await handleConflict(
          payload.error?.message,
          "The token changed. Review the list and retry.",
        );
        return;
      }
      if (response.ok && payload.success) {
        setPending(null);
        await load();
      } else {
        setError(payload.error?.message ?? "Deletion failed.");
      }
    } catch {
      setError("Network error during deletion.");
    } finally {
      setBusy(false);
    }
  };

  const copyToken = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.token);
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
      <section
        role="status"
        aria-busy="true"
        aria-label="Loading CLI access settings"
        className="space-y-4 motion-safe:animate-pulse"
      >
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-9 w-9 shrink-0 rounded-xl" />
          <div className="space-y-1.5 min-w-0 flex-1">
            <SkeletonBlock className="h-6 w-32 rounded" />
            <SkeletonBlock className="h-3.5 w-72 max-w-full rounded" />
          </div>
          <SkeletonBlock className="h-3.5 w-28 shrink-0 rounded hidden sm:block" />
        </div>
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

  const activeCount = tokens.filter((t) => t.state === "active").length;
  const capReached = tokens.length >= 10;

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
            Named personal access tokens for the lifeos command line. Revoking
            or rotating one immediately invalidates every copy of it.
          </p>
        </div>
        <p className="ml-auto text-xs text-zinc-500 shrink-0">
          {activeCount} active · {tokens.length}/10 tokens
        </p>
      </div>

      {reloadHint && (
        <p className="text-xs text-warning flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5" />
          The token list changed in another tab. Review the state below and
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
                },
                {
                  key: "login",
                  text: `lifeos auth login --server ${window.location.origin}`,
                },
              ] as const
            ).map((cmd) => (
              <div
                key={cmd.key}
                className="flex items-center gap-2 bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3"
              >
                <code
                  tabIndex={0}
                  className="min-w-0 flex-1 font-mono text-xs text-zinc-300 overflow-x-auto whitespace-nowrap"
                >
                  {cmd.text}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(cmd.key, cmd.text)}
                  aria-label={`Copy ${cmd.key} command`}
                  className="size-11 flex items-center justify-center rounded-lg text-zinc-400 hover:text-accent shrink-0"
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
            <Link
              href="/admin/cli/device"
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border w-fit",
                "bg-zinc-950/50 border-zinc-800/80 text-zinc-300 hover:text-accent hover:border-accent/30 transition-colors",
              )}
              title="Approve a `lifeos auth login --device` request from a cloud machine"
            >
              <MonitorSmartphone className="w-4 h-4" />
              Approve a device login
            </Link>
            <p className="text-xs text-zinc-500">
              For machines where the browser runs elsewhere:{" "}
              <code className="text-zinc-400">lifeos auth login --device</code>{" "}
              shows a short code — enter it on the approval page and the CLI
              picks up its own credential. No token is ever displayed.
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

        {/* Token list */}
        <div className="space-y-3 border-t border-zinc-800/80 pt-6">
          <h3 className="text-sm font-semibold text-zinc-200">Tokens</h3>
          {tokens.length === 0 ? (
            <p className="text-xs text-zinc-500 rounded-2xl border border-dashed border-zinc-800/80 p-6 text-center">
              No tokens yet. Create the first one below.
            </p>
          ) : (
            <ul className="space-y-3">
              {tokens.map((token) => (
                <li key={token.tokenId ?? token.name}>
                  <TokenRow
                    token={token}
                    busy={busy}
                    pending={pending}
                    onPending={setPending}
                    onRotate={(id) => void rotateToken(id)}
                    onRevoke={(id) => void revokeToken(id)}
                    onDelete={(id) => void deleteToken(id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Create form */}
        <div className="space-y-4 border-t border-zinc-800/80 pt-6">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={64}
              placeholder="Token name (e.g. backup-cron)"
              aria-label="Token name"
              className={cn(
                "flex-1 min-w-48 bg-zinc-950/60 border border-zinc-800/80 rounded-xl px-3 py-2.5 text-sm text-zinc-200",
                "placeholder:text-zinc-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
              )}
            />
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
            Write access also includes read access. Each token is shown once;
            keep it in your password manager or secret store. Revoked and
            expired rows can be deleted to make room for new tokens.
          </p>
          <button
            type="button"
            onClick={() => void createToken()}
            disabled={busy || name.trim().length === 0 || capReached}
            title={
              capReached
                ? "Token limit reached (10). Delete a token first."
                : undefined
            }
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border",
              "bg-accent/15 border-accent/30 text-accent hover:bg-accent/25",
              (busy || name.trim().length === 0 || capReached) &&
                "opacity-60 cursor-not-allowed",
            )}
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Create token
          </button>
        </div>

        {/* One-time reveal */}
        {revealed && (
          <div className="border-t border-zinc-800/80 pt-6 space-y-3">
            <p className="text-xs text-zinc-500 flex items-center gap-2">
              <Eye className="w-3.5 h-3.5" />
              Token{" "}
              {revealed.name && (
                <span className="font-semibold text-zinc-400">
                  &ldquo;{revealed.name}&rdquo;
                </span>
              )}{" "}
              — copy it now, it will not be shown again.
            </p>
            <div className="flex items-center gap-2 bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3">
              <input
                type="text"
                readOnly
                value={revealed.token}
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
                      `lifeos auth login --server ${window.location.origin} --token-stdin <<'EOF'\n${revealed.token}\nEOF`,
                    )
                  }
                  aria-label="Copy login example"
                  className="size-11 flex items-center justify-center rounded-md text-zinc-400 hover:text-accent shrink-0"
                >
                  {copiedKey === "login-example" ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </p>
              <div tabIndex={0} className="overflow-x-auto whitespace-nowrap">
                <p>
                  lifeos auth login --server {window.location.origin}{" "}
                  --token-stdin {"<<'EOF'"}
                </p>
                <p className="select-text">{revealed.token}</p>
                <p>EOF</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** One named token with per-state actions and inline confirmation. */
function TokenRow({
  token,
  busy,
  pending,
  onPending,
  onRotate,
  onRevoke,
  onDelete,
}: {
  token: TokenMetadata;
  busy: boolean;
  pending: PendingAction;
  onPending: (pending: PendingAction) => void;
  onRotate: (tokenId: string) => void;
  onRevoke: (tokenId: string) => void;
  onDelete: (tokenId: string) => void;
}) {
  const tokenId = token.tokenId;
  if (!tokenId) return null;
  const isActive = token.state === "active";
  const isPending = pending?.tokenId === tokenId;
  const modeLabel =
    token.mode === "write"
      ? "read/write"
      : token.mode === "read"
        ? "read-only"
        : "—";

  return (
    <div
      className={cn(
        "rounded-2xl border p-4 space-y-3 transition-colors",
        isActive
          ? "border-zinc-400/20 bg-zinc-950/40"
          : "border-zinc-800/60 bg-zinc-950/20",
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-zinc-100 truncate">{token.name}</p>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wider",
                STATE_STYLES[token.state],
              )}
            >
              {token.state}
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            {modeLabel} · created {formatDate(token.createdAt)} · expires{" "}
            {formatDate(token.expiresAt)} · last used{" "}
            {formatDate(token.lastUsedAt)}
          </p>
        </div>
        <div
          role="group"
          aria-label={`Manage token ${token.name}`}
          className="flex w-full flex-wrap items-center gap-2 border-t border-zinc-800 pt-3"
        >
          <span className="mr-auto text-xs font-medium text-zinc-400">
            Token actions
          </span>
          {isActive ? (
            <>
              <button
                type="button"
                onClick={() => onPending({ tokenId, kind: "rotate" })}
                disabled={busy || isPending}
                aria-label={`Rotate token ${token.name}`}
                className="flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border bg-zinc-950/50 border-zinc-800/80 text-zinc-300 hover:text-zinc-50 disabled:opacity-60"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Rotate
              </button>
              <button
                type="button"
                onClick={() => onPending({ tokenId, kind: "revoke" })}
                disabled={busy || isPending}
                aria-label={`Revoke token ${token.name}`}
                className="flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border bg-zinc-950/50 border-zinc-800/80 text-zinc-400 hover:text-danger hover:border-danger/30 disabled:opacity-60"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                Revoke
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onPending({ tokenId, kind: "delete" })}
              disabled={busy || isPending}
              aria-label={`Delete token ${token.name}`}
              className="flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border bg-zinc-950/50 border-zinc-800/80 text-zinc-400 hover:text-danger hover:border-danger/30 disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
        </div>
      </div>

      {isPending && (
        <div className="rounded-xl bg-zinc-950/60 border border-zinc-800/60 p-3 space-y-2">
          <p className="text-xs text-zinc-400 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-warning" />
            {pending?.kind === "rotate" &&
              "Rotating replaces this token's secret immediately. Every client holding a copy of the old token stops working until you re-login."}
            {pending?.kind === "revoke" &&
              "Revoking immediately invalidates this token everywhere it is used. The row stays visible for audit."}
            {pending?.kind === "delete" &&
              "This removes the row permanently. Nothing can use a deleted token, and this cannot be undone."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!pending) return;
                if (pending.kind === "rotate") onRotate(pending.tokenId);
                if (pending.kind === "revoke") onRevoke(pending.tokenId);
                if (pending.kind === "delete") onDelete(pending.tokenId);
              }}
              disabled={busy}
              className={cn(
                "flex min-h-11 items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all",
                "bg-danger/15 border-danger/30 text-danger hover:bg-danger/25",
                busy && "opacity-60 cursor-not-allowed",
              )}
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <KeyRound className="w-3.5 h-3.5" />
              )}
              Confirm {pending.kind}
            </button>
            <button
              type="button"
              onClick={() => onPending(null)}
              disabled={busy}
              className="min-h-11 px-3 py-2 rounded-xl text-xs text-zinc-400 hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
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
        `lifeos auth login --server ${serverOrigin}`,
        "lifeos auth status",
      ],
    },
    {
      title: "Update an existing install",
      steps: [
        "lifeos update-self",
        // Fallback for installs the CLI cannot touch in place.
        `pipx install --force ${info.wheelUrl}`,
      ],
    },
    {
      title: "Check what you have",
      steps: ["lifeos --version", "lifeos auth status"],
    },
    {
      title: "Uninstall",
      steps: ["pipx uninstall lifeos"],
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
              Install, update, verify, or remove the lifeos client. The wheel is
              served by this app; nothing external is involved.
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
                <code
                  tabIndex={0}
                  className="min-w-0 flex-1 font-mono text-xs text-zinc-300 overflow-x-auto whitespace-nowrap"
                >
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
