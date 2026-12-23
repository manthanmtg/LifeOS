import type { Db, ObjectId } from "mongodb";

import type { SystemConfig } from "@/lib/types";

import type { providers, SourceId } from "./catalog";
export type NotificationAdapterType = keyof typeof providers;
export interface EventRoute {
  enabled: boolean;
  channel_ids?: string[];
  urgent?: boolean;
}
export interface SourceRoute {
  events?: Record<string, EventRoute>;
  offsets_days?: number[];
  deliveryTime?: string;
  weekdays?: number[];
  digest?: boolean;
  inbox?: boolean;
  threshold?: number;
  enabled: boolean;
  // Missing means all enabled channels. Empty means no destinations.
  channel_ids?: string[];
}

export interface NotificationRule {
  event: string;
  offsets_days: number[];
  channel_ids?: string[];
  cadence_days?: number;
}

export interface NotificationPreferences {
  enabled: boolean;
  rules: NotificationRule[];
  disabled_events?: string[];
}

export interface NotificationSettings {
  enabled: boolean;
  timezone: string;
  deliveryHour: number;
  catchUpHours: number;
  deliveryMinute?: number;
  appOrigin?: string | null;
  inbox?: boolean;
  quietHours?: { start: string; end: string } | null;
  routes?: Partial<Record<SourceId, SourceRoute>>;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  timezone: "UTC",
  deliveryHour: 9,
  catchUpHours: 36,
};

export const DEFAULT_RECURRING_NOTIFICATION_OFFSETS = [1];

export const NOTIFICATION_OFFSET_PRESETS = [0, 1, 2, 3, 7, 14, 30] as const;

export const NOTIFICATION_DELIVERY_TTL_DAYS = 90;
export const NOTIFICATION_LEASE_MINUTES = 5;
export const NOTIFICATION_BATCH_SIZE = 10;
export const NOTIFICATION_MAX_BATCH_SIZE = 100;
export const NOTIFICATION_SEND_CONCURRENCY = 5;

export interface NotificationMessage {
  title: string;
  body: string;
  url?: string;
}

export interface NotificationCandidate {
  scheduled_at?: string;
  source: {
    module_type: string;
    document_id: string;
    event: string;
    event_date: string;
  };
  scheduled_date: string;
  offset_days: number;
  channel_ids?: string[];
  message: NotificationMessage;
}

export interface NotificationSourceContext {
  db: Db;
  // The shared planner decides timing after inspecting neighboring offsets.
  includeSchedule?: boolean;
  now: Date;
  systemConfig: SystemConfig;
  settings: NotificationSettings;
}

export interface NotificationSourceActivationSummary {
  module_type: string;
  label: string;
  eligible_count: number;
  explicit_count: number;
  inherited_count: number;
  module_enabled?: boolean;
  unavailable?: boolean;
}

export interface NotificationSourceCollectionResult {
  candidates: NotificationCandidate[];
  items_skipped: number;
}

export interface NotificationSource {
  readonly moduleType: SourceId;
  /** Override day-based timing for sources with an exact due instant. */
  isDue?(
    candidate: NotificationCandidate,
    settings: NotificationSettings,
    now: Date,
  ): boolean;
  collectCandidates(
    context: NotificationSourceContext,
  ): Promise<NotificationSourceCollectionResult>;
  getActivationSummary(
    context: NotificationSourceContext,
  ): Promise<NotificationSourceActivationSummary>;
}

export interface AdapterTestResult {
  provider_account_label: string;
  destination_label: string;
}

export interface AdapterSendResult {
  external_message_id?: string;
}

export interface NotificationAdapter<RuntimeConfig = unknown> {
  readonly type: NotificationAdapterType;
  test(config: RuntimeConfig): Promise<AdapterTestResult>;
  send(
    config: RuntimeConfig,
    message: NotificationMessage,
  ): Promise<AdapterSendResult>;
}

export interface TelegramRuntimeConfig {
  botToken: string;
  chatId: string;
}

export interface EncryptedCredential {
  version: 1;
  algorithm: "aes-256-gcm";
  iv: string;
  auth_tag: string;
  ciphertext: string;
}

export interface TelegramChannelConfig {
  chat_id: string;
  bot_username: string;
  destination_label: string;
}

export interface NotificationChannelDocument {
  _id?: ObjectId;
  adapter_type: NotificationAdapterType;
  name: string;
  enabled: boolean;
  config: TelegramChannelConfig | { destination_label: string };
  credentials: EncryptedCredential;
  last_tested_at: string;
  last_test_status: "success" | "failed";
  last_error?: string;
  created_at: string;
  updated_at: string;
}

export interface NotificationChannelDto {
  id: string;
  adapter_type: NotificationAdapterType;
  name: string;
  enabled: boolean;
  config: {
    bot_username?: string;
    destination_label: string;
    chat_id_hint?: string;
  };
  has_credentials: true;
  last_tested_at: string;
  last_test_status: "success" | "failed";
  last_error?: string;
  created_at: string;
  updated_at: string;
}

export type NotificationDeliveryStatus =
  | "pending"
  | "processing"
  | "sent"
  | "failed"
  | "dead_letter";

export interface NotificationDeliveryDocument {
  _id?: ObjectId;
  dedupe_key: string;
  channel_id: ObjectId;
  channel_snapshot: {
    name: string;
    adapter_type: NotificationAdapterType;
  };
  source: NotificationCandidate["source"];
  scheduled_date: string;
  offset_days: number;
  message_snapshot: NotificationMessage;
  status: NotificationDeliveryStatus;
  attempt_count: number;
  next_attempt_at?: string;
  lease_expires_at?: string;
  external_message_id?: string;
  sent_at?: string;
  last_error?: {
    code: string;
    message: string;
    retryable: boolean;
  };
  created_at: string;
  updated_at: string;
  expire_at: Date;
}

export interface NotificationDeliveryDto {
  id: string;
  channel: {
    id: string;
    name: string;
    adapter_type: NotificationAdapterType;
  };
  source: NotificationCandidate["source"];
  scheduled_date: string;
  offset_days: number;
  message: {
    title: string;
    url?: string;
  };
  status: NotificationDeliveryStatus;
  attempt_count: number;
  next_attempt_at?: string;
  sent_at?: string;
  last_error?: {
    code: string;
    message: string;
    retryable: boolean;
  };
  created_at: string;
  updated_at: string;
}

export interface NotificationDispatchSummary {
  sources_failed?: string[];
  inbox_created?: number;
  unrouted?: number;
  sources_scanned: number;
  candidates_discovered: number;
  deliveries_created: number;
  deliveries_deduplicated: number;
  deliveries_sent: number;
  deliveries_failed: number;
  deliveries_dead_lettered: number;
  items_skipped: number;
}

export const ZERO_NOTIFICATION_DISPATCH_SUMMARY: NotificationDispatchSummary = {
  sources_scanned: 0,
  candidates_discovered: 0,
  deliveries_created: 0,
  deliveries_deduplicated: 0,
  deliveries_sent: 0,
  deliveries_failed: 0,
  deliveries_dead_lettered: 0,
  items_skipped: 0,
};

export interface NotificationOverview {
  last_dispatch_at?: string;
  last_worker_at?: string;
  worker_errors?: number;
  link_origin?: boolean;
  settings: NotificationSettings;
  encryption_ready: boolean;
  encryption_key_source?: "environment" | "database" | null;
  channels: NotificationChannelDto[];
  sources: NotificationSourceActivationSummary[];
  delivery_counts: {
    sent: number;
    failed: number;
    dead_letter: number;
  };
  last_success_at?: string;
  last_failure_at?: string;
  recent_deliveries: NotificationDeliveryDto[];
}

export interface NotificationPreview {
  total: number;
  skipped: number;
  failed_sources: string[];
  items: Array<{
    title: string;
    module_type: string;
    scheduled_date: string;
    channel?: string;
    status: NotificationDeliveryStatus | "ready" | "unrouted";
  }>;
}

export interface ModuleDestinations {
  global_enabled: boolean;
  inbox?: boolean;
  module_enabled: boolean;
  channels: Array<
    Pick<NotificationChannelDto, "id" | "name" | "adapter_type" | "enabled">
  >;
}

export interface InboxItem {
  id: string;
  title: string;
  body: string;
  href: string;
  module_type: string;
  created_at: string;
  read: boolean;
  resolved?: boolean;
}
export interface InboxPage {
  items: InboxItem[];
  unread: number;
  next?: string;
}
export type InboxAction =
  | "read"
  | "unread"
  | "dismiss"
  | "snooze"
  | "complete"
  | "read_all";
