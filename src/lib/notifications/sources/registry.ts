import { maintenanceNotificationSource } from "./maintenance";
import type { NotificationSource } from "../contracts";
import { recurringExpensesNotificationSource } from "./recurring-expenses";
import { peopleNotificationSource } from "./people";
import { healthNotificationSource } from "./health";
import { reminderNotificationSource } from "./reminders";
import { warrantyNotificationSource } from "./warranty";
import { wishlistNotificationSource } from "./wishlist";

import { agendaSources, healthAgendaSource } from "./agenda";
import { usageSources } from "./usage";
import { routineSources } from "./routines";
import { eventEnabled, sourceRoute } from "../catalog";

const health: NotificationSource = {
  moduleType: "health_profile",
  async collectCandidates(ctx) {
    const vaccination = eventEnabled(
      "health_profile",
      sourceRoute(ctx.settings, "health_profile"),
      "vaccination",
    );
    const [a, b] = await Promise.all([
      vaccination
        ? healthNotificationSource.collectCandidates(ctx)
        : { candidates: [], items_skipped: 0 },
      healthAgendaSource.collectCandidates(ctx),
    ]);
    return {
      candidates: [...a.candidates, ...b.candidates],
      items_skipped: a.items_skipped + b.items_skipped,
    };
  },
  async getActivationSummary(ctx) {
    const vaccination = eventEnabled(
      "health_profile",
      sourceRoute(ctx.settings, "health_profile"),
      "vaccination",
    );
    const [a, b] = await Promise.all([
      vaccination
        ? healthNotificationSource.getActivationSummary(ctx)
        : { eligible_count: 0, explicit_count: 0 },
      healthAgendaSource.getActivationSummary(ctx),
    ]);
    return {
      ...b,
      eligible_count: a.eligible_count + b.eligible_count,
      explicit_count: a.explicit_count,
    };
  },
};

export const notificationSources: NotificationSource[] = [
  recurringExpensesNotificationSource,
  peopleNotificationSource,
  health,
  warrantyNotificationSource,
  reminderNotificationSource,
  wishlistNotificationSource,
  maintenanceNotificationSource,
  ...agendaSources,
  ...usageSources,
  ...routineSources,
];
