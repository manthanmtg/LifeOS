import { ObjectId } from "mongodb";

export interface SystemConfig {
  _id: "global";
  site_title: string;
  site_icon?: string;
  active_theme: string;
  color_mode?: "light" | "dark";
  bio: string;
  moduleRegistry: Record<string, { enabled: boolean; isPublic: boolean }>;
  dashboardSettings?: import("./dashboard/settings").DashboardSettings;
  widgetRegistry?: Record<string, boolean>;
  moduleOrder?: string[];
  orderingStrategy?: "custom" | "name" | "visits";
  visitSortScope?: "admin" | "public" | "all";
  notificationSettings?: import("./notifications/contracts").NotificationSettings;
  notificationEncryptionKey?: string;
  notificationLastDispatchAt?: string;
  notificationWorker?: Partial<
    Record<
      "reminders" | "modules",
      { tick: number; at?: string; issues?: number }
    >
  >;
  tieredVisits?: Record<
    string,
    {
      admin: [number, number, number, number];
      public: [number, number, number, number];
    }
  >;
  [key: string]: unknown; // Allow for module-specific settings (e.g., expenseSettings)
}

export interface ContentDocument<T = unknown> {
  _id?: ObjectId;
  module_type:
    | "expense"
    | "blog_post"
    | "portfolio_profile"
    | "portfolio_resume"
    | string;
  is_public: boolean;
  created_at: string; // ISO String
  updated_at: string; // ISO String
  payload: T;
}
