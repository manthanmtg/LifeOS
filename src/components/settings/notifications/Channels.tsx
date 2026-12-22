"use client";
import { useState, type FormEvent } from "react";
import {
  Plus,
  Send,
  MessagesSquare,
  Hash,
  LockKeyhole,
  Pencil,
  Trash2,
  Radio,
} from "lucide-react";
import { providers } from "@/lib/notifications/catalog";
import type {
  NotificationAdapterType,
  NotificationOverview,
  NotificationChannelDto,
} from "@/lib/notifications/contracts";
import {
  btn,
  primary,
  field,
  heading,
  muted,
  card,
  linkBtn,
  Toggle,
  timestamp,
  type Mutate,
} from "./controls";
import { cn } from "@/lib/utils";

const icons = { telegram: Send, discord: MessagesSquare, slack: Hash };
function ChannelForm({
  channel,
  mutate,
  close,
}: {
  channel?: NotificationChannelDto;
  mutate: Mutate;
  close: () => void;
}) {
  const [type, setType] = useState<NotificationAdapterType>(
    channel?.adapter_type ?? "telegram",
  );
  const telegram = type === "telegram";
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const secret = String(values.get("secret")).trim();
    const chat = String(values.get("chat") ?? "").trim();
    const name = String(values.get("name")).trim();
    if (!name || (!channel && (!secret || (telegram && !chat)))) {
      setError("Complete the connection details.");
      return;
    }
    if (telegram && secret && !/^\d+:[\w-]+$/.test(secret)) {
      setError("Enter the full token from BotFather.");
      return;
    }
    setError("");
    const payload = {
      name,
      ...(channel ? {} : { adapter_type: type, enabled: false }),
      ...(secret
        ? telegram
          ? { bot_token: secret }
          : { webhook_url: secret }
        : {}),
      ...(chat ? { chat_id: chat } : {}),
    };
    const ok = await mutate(
      channel ? `channels/${channel.id}` : "channels",
      channel ? "PUT" : "POST",
      payload,
      channel
        ? "Channel saved."
        : "Test sent. Review module routes before turning this channel on.",
    );
    if (ok) {
      form.reset();
      close();
    } else setError("Check your credentials and destination, then try again.");
  }
  return (
    <form
      className="space-y-3 border-t border-zinc-800 p-5 text-sm text-zinc-300"
      onSubmit={submit}
    >
      {channel ? (
        <h4 className={heading}>Edit {providers[type]}</h4>
      ) : (
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-950 p-1">
          {(Object.keys(providers) as NotificationAdapterType[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === type}
              className={cn(
                "min-h-11 rounded-lg text-xs font-medium hover:text-accent",
                key === type && "bg-zinc-800 text-zinc-50 shadow-sm",
              )}
              onClick={() => {
                setType(key);
                setError("");
              }}
            >
              {providers[key]}
            </button>
          ))}
        </div>
      )}
      <label className="block">
        Connection name
        <input
          name="name"
          className={field}
          defaultValue={channel?.name}
          placeholder="Personal"
          required
          maxLength={100}
        />
      </label>
      <div key={type} className="space-y-3">
        <label className="block">
          {telegram ? "Bot token" : "Webhook URL"}
          <input
            type="password"
            name="secret"
            className={field}
            placeholder={
              channel
                ? "Leave blank to keep current"
                : telegram
                  ? "From @BotFather"
                  : type === "slack"
                    ? "https://hooks.slack.com/services/…"
                    : "https://discord.com/api/webhooks/…"
            }
            required={!channel}
            autoComplete="new-password"
            maxLength={telegram ? 300 : 512}
            minLength={10}
          />
        </label>
        {telegram && (
          <label className="block">
            Chat ID
            <input
              name="chat"
              className={field}
              required={!channel}
              maxLength={100}
              placeholder={channel?.config.chat_id_hint ?? "Chat or group ID"}
            />
          </label>
        )}
      </div>
      <p className="text-xs leading-relaxed text-zinc-400">
        {telegram
          ? "Start the bot or add it to the destination chat."
          : type === "slack"
            ? "Use an incoming webhook from your Slack app."
            : "Copy a webhook from the channel’s Integrations settings."}{" "}
        {channel
          ? "Changing credentials sends a test message."
          : "Connecting sends a test message. Reminders start paused."}
      </p>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button className={primary}>
          <Send size={15} />
          {channel ? "Save changes" : `Connect ${providers[type]}`}
        </button>
        <button className={linkBtn} type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export function Channels({
  data,
  mutate,
}: {
  data: NotificationOverview;
  mutate: Mutate;
}) {
  const [editing, setEditing] = useState<string | null>(
    data.channels.length ? null : "new",
  );
  const [remove, setRemove] = useState("");
  return (
    <section className={card}>
      <div className="flex items-center justify-between gap-2 px-5 py-3">
        <h3 className={cn(heading, "flex items-center gap-2")}>
          <Radio size={18} />
          Channels
        </h3>
        {data.encryption_ready && editing !== "new" && (
          <button className={linkBtn} onClick={() => setEditing("new")}>
            <Plus size={16} />
            Add channel
          </button>
        )}
      </div>
      {!data.encryption_ready ? (
        <div className="space-y-3 border-t border-zinc-800 p-5">
          <p className={muted}>
            Encrypt channel credentials before connecting. Generate a key in
            this database or set{" "}
            <code className="break-all">NOTIFICATION_ENCRYPTION_KEY</code> on
            the server.
          </p>
          <button
            className={btn}
            onClick={() =>
              mutate(
                "encryption-key",
                "POST",
                undefined,
                "Encryption is ready.",
              )
            }
          >
            <LockKeyhole size={16} />
            Set up encryption
          </button>
        </div>
      ) : (
        <>
          {editing === "new" && (
            <ChannelForm mutate={mutate} close={() => setEditing(null)} />
          )}
          {data.channels.map((channel) => {
            const Icon = icons[channel.adapter_type] ?? Send;
            const path = "channels/" + channel.id;
            return (
              <div key={channel.id} className="border-t border-zinc-800">
                <div className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="rounded-xl bg-accent/10 p-2.5 text-accent">
                      <Icon size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-medium text-zinc-100 [overflow-wrap:anywhere]">
                        {channel.name}
                      </h4>
                      <p className="text-xs text-zinc-400">
                        {providers[channel.adapter_type]} ·{" "}
                        {channel.enabled ? "On" : "Paused"}
                      </p>
                    </div>
                    <Toggle
                      label={`Enable ${channel.name}`}
                      on={channel.enabled}
                      change={() =>
                        mutate(
                          path,
                          "PUT",
                          { enabled: !channel.enabled },
                          channel.enabled
                            ? "Channel paused."
                            : "Channel enabled.",
                        )
                      }
                    />
                  </div>
                  {channel.config.bot_username && (
                    <p className="mt-3 break-all text-sm text-zinc-300">
                      @{channel.config.bot_username} ·{" "}
                      {channel.config.destination_label}
                    </p>
                  )}
                  {channel.last_test_status === "failed" ? (
                    <p className="mt-2 text-sm text-danger">
                      Test failed · {channel.last_error}
                    </p>
                  ) : (
                    channel.last_tested_at && (
                      <p className="mt-2 text-xs text-zinc-400">
                        Test passed · {timestamp(channel.last_tested_at)}
                      </p>
                    )
                  )}
                  <div className="mt-1 flex items-center gap-5">
                    <button
                      className={linkBtn}
                      onClick={() =>
                        mutate(
                          path + "/test",
                          "POST",
                          undefined,
                          "Test message sent.",
                        )
                      }
                    >
                      <Send size={14} />
                      Send test
                    </button>
                    <button
                      className={linkBtn}
                      onClick={() =>
                        setEditing(channel.id === editing ? null : channel.id)
                      }
                    >
                      <Pencil size={14} />
                      Edit
                    </button>
                    <button
                      className={cn(linkBtn, "ml-auto w-11 hover:text-danger")}
                      aria-label={`Remove ${channel.name}`}
                      onClick={() => setRemove(channel.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  {remove === channel.id && (
                    <div className="rounded-xl bg-danger/10 p-3 text-sm">
                      <p>
                        Remove this channel? Its history stays. Routes limited
                        to it will stop sending.
                      </p>
                      <div className="flex gap-4">
                        <button
                          className={cn(linkBtn, "text-danger")}
                          onClick={() =>
                            mutate(
                              path,
                              "DELETE",
                              undefined,
                              "Channel removed.",
                            )
                          }
                        >
                          Remove channel
                        </button>
                        <button
                          className={linkBtn}
                          onClick={() => setRemove("")}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {editing === channel.id && (
                  <ChannelForm
                    channel={channel}
                    mutate={mutate}
                    close={() => setEditing(null)}
                  />
                )}
              </div>
            );
          })}
          <div className="flex items-center gap-2 border-t border-zinc-800 px-5 py-3 text-xs text-zinc-400">
            <LockKeyhole size={14} />
            Credentials encrypted{" "}
            {data.encryption_key_source === "environment"
              ? "· Server key"
              : data.encryption_key_source === "database"
                ? "· Database key"
                : ""}
          </div>
        </>
      )}
    </section>
  );
}
