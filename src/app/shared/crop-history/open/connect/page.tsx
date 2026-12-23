"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link2, ArrowRight } from "lucide-react";
import { CropCover } from "@/modules/crop-history/components/CropArtwork";
import Loading from "./loading";

const launch = "/shared/crop-history/open";

function parseLink(input: string) {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin || url.username || url.password)
    return null;
  const match =
    /^\/shared\/crop-history\/([\w-]{43})(?:\/(easy|analytics))?\/?$/.exec(
      url.pathname,
    );
  if (!match) return null;
  const base = "/shared/crop-history/" + match[1];
  return {
    base,
    view: match[2] ?? "spreadsheet",
    path: url.pathname + url.search,
  };
}

export default function ConnectReader() {
  const input = useRef<HTMLInputElement>(null);
  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Old installations used Strict cookies. A same-origin request from
    // this document can see them even when the Android launch could not.
    const controller = new AbortController();
    void fetch(launch, {
      method: "HEAD",
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.status === 204) window.location.replace(launch);
        else setChecking(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, []);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const link = parseLink(input.current?.value.trim() ?? "");
    if (!link) {
      setError("Use a Crop History share link from this site.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const response = await fetch(link.base + "/remember", {
        method: "HEAD",
        headers: { "X-Reader-View": link.view, "X-Reader-Installed": "1" },
        cache: "no-store",
        redirect: "error",
      });
      if (response.status === 204) {
        window.location.replace(link.path);
        return;
      }
      if (response.status !== 404) throw new Error();
      setError("This link is unavailable. Ask the owner for an active link.");
    } catch {
      setError("Could not connect. Check your connection and try again.");
    }
    setSaving(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-zinc-900 p-4 text-zinc-100">
      <div className="w-full max-w-md">
        {checking ? (
          <Loading />
        ) : (
          <section className="overflow-hidden rounded-3xl border border-zinc-700 bg-background shadow-sm">
            <div className="relative isolate overflow-hidden bg-success-muted/10 px-6 py-9">
              <CropCover name="Coffee" />
              <h1 className="relative text-2xl font-bold tracking-tight">
                Crop History
              </h1>
            </div>
            <form onSubmit={connect} className="space-y-5 p-6">
              <div>
                <h2 className="text-xl font-semibold">Reconnect your report</h2>
                <p className="mt-2 text-zinc-300">
                  Paste your original share link to open the report and remember
                  it on this device.
                </p>
              </div>
              <div>
                <label
                  htmlFor="link"
                  className="mb-2 block text-sm font-semibold"
                >
                  Share link
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-zinc-600 px-3 focus-within:ring-2 focus-within:ring-success-muted">
                  <Link2
                    aria-hidden
                    className="size-5 shrink-0 text-zinc-400"
                  />
                  <input
                    ref={input}
                    id="link"
                    className="min-w-0 flex-1 py-3 text-base outline-none"
                    type="url"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    placeholder="https://…"
                  />
                </div>
                {error && (
                  <p role="alert" className="mt-2 text-sm text-danger">
                    {error}
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 font-semibold text-zinc-900 disabled:opacity-60"
              >
                {saving ? "Connecting…" : "Open report"}{" "}
                <ArrowRight aria-hidden className="size-4" />
              </button>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
