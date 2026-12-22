import { maintenanceNotificationSource } from "./maintenance";
import type { NotificationSource } from "../contracts";
import { recurringExpensesNotificationSource } from "./recurring-expenses";
import { peopleNotificationSource } from "./people";
import { healthNotificationSource } from "./health";
import { reminderNotificationSource } from "./reminders";
import { warrantyNotificationSource } from "./warranty";
import { wishlistNotificationSource } from "./wishlist";

export const notificationSources: NotificationSource[] = [
  recurringExpensesNotificationSource,
  peopleNotificationSource,
  healthNotificationSource,
  warrantyNotificationSource,
  reminderNotificationSource,
  wishlistNotificationSource,
  maintenanceNotificationSource,
];
