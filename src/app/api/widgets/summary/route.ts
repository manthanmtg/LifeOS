import {
  monthlyEquivalent,
  renewalReminderDays,
  daysUntil,
} from "@/modules/recurring-expenses/analytics";
import { dueDay, healthDates, vehicleDates } from "@/lib/dashboard/reminders";
import { contactDates, loadPeopleSettings } from "@/lib/dashboard/people";
import { nextInstallment } from "@/lib/dashboard/emi";
import { getBriefing } from "@/lib/dashboard/briefing";
import {
  calendar,
  distance,
  period,
  billingRange,
  shift,
} from "@/lib/dashboard/period";
import { spending } from "@/lib/dashboard/spending";
import { validateIanaTimezone } from "@/lib/notifications/time";
import { FITNESS_WORKOUT, FitnessWorkoutSchema } from "@/modules/fitness/model";
import { fitnessWeek, localFitnessDate } from "@/modules/fitness/history";
import {
  LENDING_TYPE,
  outstanding,
  type LendingLoan,
} from "@/modules/lending/model";
import { getDb } from "@/lib/mongodb";
import { ContentDocument, SystemConfig } from "@/lib/types";
import { ApiSuccess, ApiError } from "@/lib/api-response";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { getIdeaMetrics, getIdeaSpotlight } from "@/modules/ideas/insights";
import type { IdeaRecord } from "@/modules/ideas/shared";
import { getPeopleSummary, toPersonDocument } from "@/modules/people/insights";
import type { PersonPayload } from "@/modules/people/types";
import { getCropHistorySummary } from "@/modules/crop-history/insights";
import type {
  CropRecord,
  ModuleSettings as CropSettings,
} from "@/modules/crop-history/AdminView";
import { computeMetrics } from "@/modules/habits/components/types";
import type { Habit } from "@/modules/habits/components/types";
import { z } from "zod";
import {
  VehicleSchema,
  HealthProfileSchema,
  RecurringExpenseSchema,
  BillSchema,
  WhiteboardNoteSchema,
} from "@/lib/schemas";
import type { EmiLoan } from "@/modules/emi-tracker/types";
import { calculateQuickStats } from "@/modules/emi-tracker/lib/emi-utils";
import {
  milestones,
  ScheduleSchema,
  scheduleProjection,
  state,
} from "@/lib/insurance/model";
import { buildWarrantySummary } from "@/lib/warranty/coverage";
import {
  PRIORITY_RANK,
  type WishlistPriority,
  type WishlistStatus,
} from "@/modules/wishlist/types";
import { isActiveStatus } from "@/modules/wishlist/helpers";

// --- Types for local use ---
type VehiclePayload = z.infer<typeof VehicleSchema>;
type HealthProfilePayload = z.infer<typeof HealthProfileSchema>;
type RecurringExpensePayload = z.infer<typeof RecurringExpenseSchema>;
type BillPayload = z.infer<typeof BillSchema>;
type WhiteboardNotePayload = z.infer<typeof WhiteboardNoteSchema>;
type BingeSummaryPayload = {
  title: string;
  status?: string;
  rating?: number;
  current_season?: number;
  current_episode?: number;
};

function roundTo(n: number, decimals: number) {
  const f = Math.pow(10, decimals);
  return Math.round(n * f) / f;
}

export async function GET(request: Request): Promise<Response> {
  try {
    const { searchParams } = new URL(request.url);
    const module_type = searchParams.get("module_type");

    if (!module_type && !searchParams.has("batch")) {
      return ApiError("module_type is required", 400);
    }

    const cookieStore = await cookies();
    const token = cookieStore.get("lifeos_token")?.value;
    const isAdmin = token ? !!(await verifyToken(token)) : false;

    if (!isAdmin) {
      return ApiError("Unauthorized", 401);
    }

    const batch = searchParams.getAll("batch");
    if (batch.length) {
      if (
        batch.length > 40 ||
        batch.some(
          (query) =>
            query.length > 1024 || new URLSearchParams(query).has("batch"),
        )
      ) {
        return ApiError("Invalid summary batch", 400);
      }
      let dbPromise: ReturnType<typeof getDb> | null = null;
      const getSharedDb = () => (dbPromise ??= getDb());
      const results = await Promise.all(
        batch.map(async (query) => {
          const response = await handleSummaryQuery(
            new URLSearchParams(query),
            getSharedDb,
          );
          return { status: response.status, body: await response.json() };
        }),
      );
      return ApiSuccess(results);
    }

    return handleSummaryQuery(searchParams, getDb);
  } catch (error) {
    console.error("GET /api/widgets/summary failed:", error);
    return ApiError("Failed to fetch widget summary", 500);
  }
}

async function handleSummaryQuery(
  searchParams: URLSearchParams,
  resolveDb: typeof getDb,
): Promise<Response> {
  try {
    const module_type = searchParams.get("module_type");
    if (!module_type) return ApiError("module_type is required", 400);

    const db = await resolveDb();
    const localDay = () => {
      const requested = searchParams.get("zone") || "UTC";
      return calendar(
        requested === "UTC" || validateIanaTimezone(requested)
          ? requested
          : "UTC",
      )(new Date());
    };
    const contentColl = db.collection<ContentDocument>("content");

    if (module_type === "trip") {
      const filter = { module_type, "payload.end": { $gte: localDay() } };
      const [count, first] = await Promise.all([
        contentColl.countDocuments(filter),
        contentColl.findOne(filter, {
          sort: { "payload.start": 1 },
          projection: {
            "payload.title": 1,
            "payload.start": 1,
            "payload.end": 1,
          },
        }),
      ]);
      return ApiSuccess({ count, first: first?.payload ?? null });
    }

    if (module_type === "calendar_event") {
      const today = localDay();
      const [count, first] = await Promise.all([
        contentColl.countDocuments({
          module_type,
          "payload.date": { $lte: today },
          "payload.end_date": { $gte: today },
        }),
        contentColl.findOne(
          { module_type, "payload.end_date": { $gte: today } },
          {
            sort: { "payload.date": 1, "payload.start": 1 },
            projection: {
              "payload.title": 1,
              "payload.date": 1,
              "payload.start": 1,
              "payload.end_date": 1,
            },
          },
        ),
      ]);
      return ApiSuccess({ count, first: first?.payload ?? null });
    }

    if (module_type === "place") {
      const [counts] = await contentColl
        .aggregate([
          { $match: { module_type } },
          {
            $group: {
              _id: null,
              explore: {
                $sum: { $cond: [{ $eq: ["$payload.visits", []] }, 1, 0] },
              },
              favourites: { $sum: { $cond: ["$payload.favourite", 1, 0] } },
              total: { $sum: 1 },
            },
          },
        ])
        .toArray();
      const { total = 0, explore = 0, favourites = 0 } = counts ?? {};
      return ApiSuccess({ explore, visited: total - explore, favourites });
    }

    if (module_type === "reminder") {
      const active = { module_type, "payload.completed_at": null };
      const [count, first] = await Promise.all([
        contentColl.countDocuments(active),
        contentColl.findOne(active, {
          sort: { "payload.due_at": 1 },
          projection: { "payload.title": 1, "payload.due_at": 1 },
        }),
      ]);
      return ApiSuccess({ count, first: first?.payload ?? null });
    }

    if (module_type === FITNESS_WORKOUT) {
      const date = searchParams.get("date") ?? localFitnessDate();
      if (!FitnessWorkoutSchema.shape.date.safeParse(date).success) {
        return ApiError("Use a valid calendar date.", 400);
      }
      const { start, end } = fitnessWeek(date);
      const [count, latest] = await Promise.all([
        contentColl.countDocuments({
          module_type: FITNESS_WORKOUT,
          "payload.date": { $gte: start, $lte: end },
        }),
        contentColl.findOne(
          { module_type: FITNESS_WORKOUT },
          {
            sort: { "payload.date": -1, _id: -1 },
            projection: { "payload.title": 1, "payload.date": 1 },
          },
        ),
      ]);
      return ApiSuccess({ count, latest: latest?.payload ?? null });
    }

    if (module_type === "expense_space") {
      const activeSpaces = (await contentColl
        .find(
          { module_type: "expense_space", "payload.status": "active" },
          {
            projection: {
              _id: 0,
              "payload.space_key": 1,
              "payload.currency": 1,
              "payload.budget": 1,
            },
          },
        )
        .toArray()) as Array<{
        payload: {
          space_key: string;
          currency: string;
          budget?: { amount: number; cadence: "total" | "monthly" };
        };
      }>;

      if (activeSpaces.length === 0) {
        return ApiSuccess({
          active_spaces: 0,
          entries_this_month: 0,
          spaces_with_budgets: 0,
          currencies_in_use: 0,
        });
      }

      const now = new Date();
      const year = now.getUTCFullYear();
      const month = now.getUTCMonth();
      const monthStart = `${year}-${String(month + 1).padStart(2, "0")}-01`;
      const monthEnd = new Date(Date.UTC(year, month + 1, 0))
        .toISOString()
        .slice(0, 10);
      const entriesThisMonth = await contentColl.countDocuments({
        module_type: "expense_space_entry",
        "payload.space_key": {
          $in: activeSpaces.map((space) => space.payload.space_key),
        },
        "payload.date": { $gte: monthStart, $lte: monthEnd },
      });

      return ApiSuccess({
        active_spaces: activeSpaces.length,
        entries_this_month: entriesThisMonth,
        spaces_with_budgets: activeSpaces.filter(
          (space) => space.payload.budget !== undefined,
        ).length,
        currencies_in_use: new Set(
          activeSpaces.map((space) => space.payload.currency),
        ).size,
      });
    }

    if (module_type === "wishlist_list") {
      const [listDocs, itemDocs] = await Promise.all([
        contentColl
          .find(
            { module_type: "wishlist_list" },
            {
              projection: {
                "payload.title": 1,
                "payload.is_archived": 1,
              },
            },
          )
          .toArray() as Promise<
          ContentDocument<{ title?: string; is_archived?: boolean }>[]
        >,
        contentColl
          .find(
            { module_type: "wishlist_item" },
            {
              projection: {
                created_at: 1,
                "payload.list_id": 1,
                "payload.title": 1,
                "payload.status": 1,
                "payload.priority": 1,
                "payload.price": 1,
                "payload.currency": 1,
              },
            },
          )
          .toArray() as Promise<
          ContentDocument<{
            list_id?: string;
            title: string;
            status?: WishlistStatus;
            priority?: WishlistPriority;
            price?: number;
            currency?: string;
          }>[]
        >,
      ]);

      const listTitles = new Map<string, string>();
      let listCount = 0;
      for (const list of listDocs) {
        listTitles.set(String(list._id), list.payload.title || "Untitled");
        if (!list.payload.is_archived) {
          listCount += 1;
        }
      }

      let activeCount = 0;
      let mustHaveCount = 0;
      let purchasedCount = 0;
      let topCandidate: {
        title: string;
        price?: number;
        currency?: string;
        priority: WishlistPriority;
        listTitle?: string;
        createdAt: number;
      } | null = null;

      for (const item of itemDocs) {
        const status: WishlistStatus = item.payload.status ?? "wanted";
        const priority: WishlistPriority = item.payload.priority ?? "medium";

        if (status === "purchased") {
          purchasedCount += 1;
          continue;
        }
        if (!isActiveStatus(status)) continue;

        activeCount += 1;
        if (priority === "must_have" || priority === "high") {
          mustHaveCount += 1;
        }

        const createdAt = Date.parse(item.created_at || "") || 0;
        if (
          !topCandidate ||
          PRIORITY_RANK[priority] < PRIORITY_RANK[topCandidate.priority] ||
          (PRIORITY_RANK[priority] === PRIORITY_RANK[topCandidate.priority] &&
            createdAt > topCandidate.createdAt)
        ) {
          topCandidate = {
            title: item.payload.title,
            price: item.payload.price,
            currency: item.payload.currency,
            priority,
            listTitle: item.payload.list_id
              ? listTitles.get(item.payload.list_id)
              : undefined,
            createdAt,
          };
        }
      }

      return ApiSuccess({
        listCount,
        activeCount,
        mustHaveCount,
        purchasedCount,
        topPriority: topCandidate
          ? {
              title: topCandidate.title,
              price: topCandidate.price ?? null,
              currency: topCandidate.currency ?? "USD",
              priority: topCandidate.priority,
              listTitle: topCandidate.listTitle ?? null,
            }
          : null,
      });
    }

    if (module_type === "insurance_policy") {
      const rows = await contentColl
        .find({ module_type }, { projection: scheduleProjection })
        .toArray();
      const today = localDay();
      let active = 0;
      let next: { kind: string; date: string } | null = null;
      for (const row of rows) {
        const p = ScheduleSchema.parse(row.payload);
        if (state(p, today) === "Active") active++;
        const event = milestones(p, today)[0];
        if (event && (!next || event.date < next.date))
          next = { kind: event.kind, date: event.date };
      }
      return ApiSuccess({ active, next, overdue: !!next && next.date < today });
    }
    if (module_type === "warranty_item") {
      const warrantyItems = (await contentColl
        .find(
          { module_type: "warranty_item" },
          {
            projection: {
              "payload.name": 1,
              "payload.ownership_status": 1,
              "payload.archived": 1,
              "payload.coverages.id": 1,
              "payload.coverages.label": 1,
              "payload.coverages.start_date": 1,
              "payload.coverages.end_date": 1,
              "payload.coverages.archived": 1,
              "payload.coverages.reminder_enabled": 1,
            },
          },
        )
        .toArray()) as ContentDocument<any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
      return ApiSuccess(
        buildWarrantySummary(
          warrantyItems.map((item) => ({
            _id: String(item._id),
            payload: item.payload,
          })),
          localDay(),
        ),
      );
    }

    if (module_type === "analytics") {
      const now = new Date();
      const start = new Date(now);
      start.setUTCHours(0, 0, 0, 0);
      const metrics = db.collection("metrics");
      const count = (offset: number) =>
        metrics.countDocuments({
          timestamp: {
            $gte: new Date(start.getTime() - offset).toISOString(),
            $lt: new Date(now.getTime() - offset).toISOString(),
          },
        });
      const [todayCount, yesterdayCount] = await Promise.all([
        count(0),
        count(86400000),
      ]);
      return ApiSuccess({ todayCount, yesterdayCount });
    }
    if (module_type === "expense" || module_type === "briefing") {
      const zone = searchParams.get("zone") || "UTC";
      if (!validateIanaTimezone(zone)) return ApiError("Invalid timezone", 400);
      const now = new Date(),
        today = calendar(zone)(now);
      const isMonth = module_type === "expense" && !searchParams.has("from");
      const startDay = Number(searchParams.get("startDay") || "1");
      if (!Number.isInteger(startDay) || startDay < 1 || startDay > 28)
        return ApiError("Invalid month start", 400);
      const month = billingRange(
        today,
        startDay,
        searchParams.get("last") === "1",
      );
      const from = searchParams.get("from") ?? month.from;
      const to = searchParams.get("to") ?? (isMonth ? month.to : today);
      if (
        !z.iso.date().safeParse(from).success ||
        !z.iso.date().safeParse(to).success ||
        from < "1901-01-01" ||
        from > to ||
        to > today ||
        distance(from, to) > 365
      )
        return ApiError("Invalid reporting period", 400);
      const range = period({ from, to }, isMonth);
      if (module_type === "briefing") {
        return ApiSuccess(
          await getBriefing(
            db,
            new Set(searchParams.get("modules")?.split(",")),
            range,
            zone,
            now,
          ),
        );
      }
      const preferred = searchParams.get("currency") || "USD";
      if (!/^[A-Z]{3}$/.test(preferred))
        return ApiError("Invalid currency", 400);
      const rows = await contentColl
        .find<{
          payload: {
            type?: string;
            amount: number;
            date: string;
            currency?: string;
            category: string;
          };
        }>(
          {
            module_type,
            "payload.date": {
              $gte: shift(range.previous.from, -1),
              $lt: shift(to, 2),
            },
            "payload.type": { $ne: "income" },
          },
          {
            projection: {
              "payload.date": 1,
              "payload.amount": 1,
              "payload.category": 1,
              "payload.currency": 1,
              "payload.type": 1,
            },
          },
        )
        .toArray();
      return ApiSuccess({ ...spending(rows, range, zone, preferred), isMonth });
    }

    if (module_type === "journal_entry") {
      const [total, today] = await Promise.all([
        contentColl.countDocuments({ module_type }),
        contentColl.countDocuments({ module_type, "payload.date": localDay() }),
      ]);
      return ApiSuccess({ total, today });
    }

    if (module_type === "note") {
      const active = { module_type, "payload.trashed": false };
      const [total, selected] = await Promise.all([
        contentColl.countDocuments(active),
        contentColl
          .find<{ payload: { name: string } }>(
            { ...active, "payload.dashboard": true },
            { projection: { "payload.name": 1 } },
          )
          .sort({ "payload.pinned": -1, updated_at: -1 })
          .limit(2)
          .toArray(),
      ]);
      return ApiSuccess({
        total,
        selected: selected.map((note) => note.payload.name),
      });
    }

    if (module_type === "whiteboard_note") {
      const docs = (await contentColl
        .find(
          { module_type },
          {
            projection: {
              is_public: 1,
              updated_at: 1,
              "payload.name": 1,
              "payload.is_favorite": 1,
            },
          },
        )
        .toArray()) as ContentDocument<WhiteboardNotePayload>[];

      let favorites = 0;
      let publicCount = 0;
      let latest: ContentDocument<WhiteboardNotePayload> | null = null;

      for (const doc of docs) {
        if (doc.is_public) publicCount++;
        if (doc.payload.is_favorite) favorites++;

        if (!latest) {
          latest = doc;
        } else {
          const currentIsFav = latest.payload.is_favorite;
          const docIsFav = doc.payload.is_favorite;

          if (docIsFav && !currentIsFav) {
            latest = doc;
          } else if (docIsFav === currentIsFav) {
            if (new Date(doc.updated_at) > new Date(latest.updated_at)) {
              latest = doc;
            }
          }
        }
      }

      return ApiSuccess({
        total: docs.length,
        favorites,
        publicCount,
        latest: latest
          ? {
              id: String(latest._id),
              name: latest.payload.name,
              is_favorite: latest.payload.is_favorite,
              updated_at: latest.updated_at,
            }
          : null,
      });
    }

    if (module_type === "binge_item") {
      const bingeDocs = (await contentColl
        .find(
          { module_type },
          {
            projection: {
              "payload.title": 1,
              "payload.status": 1,
              "payload.rating": 1,
              "payload.current_season": 1,
              "payload.current_episode": 1,
            },
          },
        )
        .sort({ created_at: -1 })
        .toArray()) as ContentDocument<BingeSummaryPayload>[];

      const bingeSummary = bingeDocs.reduce(
        (acc, item) => {
          if (item.payload.status === "watching") {
            acc.watchingCount += 1;
            if (!acc.latestWatching) {
              acc.latestWatching = item.payload;
            }
          }

          const rating = item.payload.rating;
          if (typeof rating === "number") {
            acc.ratedSum += rating;
            acc.ratedCount += 1;
          }

          return acc;
        },
        {
          watchingCount: 0,
          latestWatching: null as BingeSummaryPayload | null,
          ratedSum: 0,
          ratedCount: 0,
        },
      );

      const { watchingCount, latestWatching, ratedSum, ratedCount } =
        bingeSummary;
      const avgRating = ratedCount > 0 ? ratedSum / ratedCount : 0;
      const latest = latestWatching;

      return ApiSuccess({
        total: bingeDocs.length,
        watchingCount,
        avgRating: Number.isFinite(avgRating) ? avgRating : 0,
        latest: latest
          ? {
              title: latest.title,
              current_season: latest.current_season,
              current_episode: latest.current_episode,
            }
          : null,
      });
    }

    const PROJECTIONS: Record<string, Record<string, number>> = {
      idea: {
        "payload.title": 1,
        "payload.priority": 1,
        "payload.status": 1,
        "payload.promoted_to_portfolio": 1,
        created_at: 1,
        updated_at: 1,
      },
      person: {
        "payload.name": 1,
        "payload.birthday": 1,
        "payload.relationship": 1,
        "payload.notifications.enabled": 1,
        "payload.notifications.rules.event": 1,
        "payload.notifications.rules.offsets_days": 1,
        "payload.notifications.rules.cadence_days": 1,
        "payload.notifications.disabled_events": 1,
        "payload.last_contacted": 1,
        "payload.interactions.date": 1,
        "payload.is_favorite": 1,
      },
      health_profile: {
        "payload.name": 1,
        "payload.type": 1,
        "payload.medications.status": 1,
        "payload.medications.refill_date": 1,
        "payload.vaccinations.next_due": 1,
        "payload.vaccinations.reminder_enabled": 1,
        "payload.vaccinations.reminder_offsets_days": 1,
        "payload.medications.end_date": 1,
        "payload.conditions.status": 1,
        "payload.visits.date": 1,
        "payload.visits.type": 1,
      },
      emi_loan: { "payload.documents": 0, "payload.payments.receipt_url": 0 },
      deck: {
        "payload.visibility": 1,
        "payload.topic": 1,
        "payload.title": 1,
        "payload.format": 1,
        created_at: 1,
      },
      todo: {
        "payload.completed": 1,
        "payload.title": 1,
        "payload.completed_at": 1,
        created_at: 1,
        updated_at: 1,
      },
      shopping_list: {
        "payload.is_completed": 1,
        "payload.items.purchased": 1,
      },
      habit: {
        "payload.target_count": 1,
        "payload.completions.date": 1,
        "payload.completions.count": 1,
      },
      reading_item: {
        "payload.type": 1,
        "payload.is_read": 1,
        "payload.priority": 1,
        "payload.title": 1,
      },
      rain_entry: { "payload.date": 1, "payload.rainfall_amount": 1 },
      blog_post: {
        is_public: 1,
        "payload.status": 1,
        "payload.published_at": 1,
        "payload.estimated_reading_time": 1,
        "payload.content": 1,
        "payload.title": 1,
        created_at: 1,
      },
      compass_task: { "payload.status": 1, "payload.priority": 1 },
      maintenance_task: {
        "payload.status": 1,
        "payload.next_due": 1,
        "payload.reminder_enabled": 1,
        "payload.history.completed_at": 1,
      },
      recurring_expense: {
        "payload.is_active": 1,
        "payload.cost": 1,
        "payload.billing_cycle": 1,
        "payload.currency": 1,
        "payload.next_renewal_date": 1,
        "payload.enable_reminders": 1,
        "payload.notifications.enabled": 1,
        "payload.name": 1,
      },
      book: {
        "payload.status": 1,
        "payload.rating": 1,
        "payload.total_pages": 1,
        "payload.current_page": 1,
        "payload.title": 1,
        "payload.author": 1,
        created_at: 1,
      },
      ai_usage: {
        "payload.date": 1,
        "payload.cost": 1,
        "payload.input_tokens": 1,
        "payload.output_tokens": 1,
        "payload.provider": 1,
      },
      vehicle: {
        "payload.insurance_expiry": 1,
        "payload.pollution_certificate_expiry": 1,
        "payload.next_service_due": 1,
        "payload.odometer_reading": 1,
        "payload.next_service_odometer": 1,
        "payload.documents.expiry_date": 1,
        "payload.documents.type": 1,
        "payload.service_records.date": 1,
        "payload.service_records.description": 1,
        "payload.fuel_logs.date": 1,
        "payload.fuel_logs.cost": 1,
        "payload.fuel_logs.currency": 1,
      },
    };

    if (module_type === "bill") {
      // Attachment metadata only — never project the base64 `data` blobs.
      const [billDocs, folderCount] = await Promise.all([
        contentColl
          .find(
            { module_type },
            {
              projection: {
                "payload.name": 1,
                "payload.bill_date": 1,
                "payload.amount": 1,
                "payload.currency": 1,
                "payload.attachments.id": 1,
                "payload.attachments.filename": 1,
                "payload.attachments.size": 1,
                "payload.attachments.content_type": 1,
                "payload.attachments.uploaded_at": 1,
                created_at: 1,
                updated_at: 1,
              },
            },
          )
          .toArray() as Promise<ContentDocument<BillPayload>[]>,
        contentColl.countDocuments({
          module_type: "bill_folder",
        }),
      ]);

      let totalAttachments = 0;
      let recentBill: ContentDocument<BillPayload> | null = null;

      for (const s of billDocs) {
        const payload = s.payload;
        totalAttachments += payload.attachments?.length || 0;

        if (!recentBill) {
          recentBill = s;
        } else if (
          new Date(s.created_at).getTime() >
          new Date(recentBill.created_at).getTime()
        ) {
          recentBill = s;
        }
      }

      return ApiSuccess({
        total: billDocs.length,
        folderCount,
        totalAttachments,
        recentBill,
      });
    }

    if (module_type === LENDING_TYPE) {
      const records = await db
        .collection<ContentDocument<LendingLoan>>("content")
        .find(
          { module_type },
          {
            projection: {
              "payload.principal": 1,
              "payload.repayments.amount": 1,
            },
          },
        )
        .toArray();
      const balances = records.map(({ payload }) => outstanding(payload));
      return ApiSuccess({
        totalOutstanding: balances.reduce(
          (total, balance) => total + balance,
          0,
        ),
        openCount: balances.filter((balance) => balance > 0).length,
      });
    }

    const query: Record<string, unknown> = { module_type };

    const docs = (await contentColl
      .find(query, { projection: PROJECTIONS[module_type] || {} })
      .toArray()) as ContentDocument<any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any

    let summary: Record<string, unknown> = {};
    const nowRef = Date.now();

    switch (module_type) {
      case "deck": {
        const publicDecks = docs.filter(
          (i) => i.payload.visibility === "public",
        ).length;
        const uniqueTopics = new Set(
          docs.map((i) => i.payload.topic).filter(Boolean),
        ).size;
        const latestDoc =
          docs.length > 0
            ? docs.reduce((a, b) =>
                new Date(b.created_at).getTime() >
                new Date(a.created_at).getTime()
                  ? b
                  : a,
              )
            : null;

        summary = {
          total: docs.length,
          publicDecks,
          uniqueTopics,
          latest: latestDoc
            ? {
                payload: {
                  title: latestDoc.payload.title,
                  format: latestDoc.payload.format,
                },
                created_at: latestDoc.created_at,
              }
            : null,
        };
        break;
      }

      case "vehicle": {
        let alertCount = 0;
        let latestService: VehiclePayload["service_records"][number] | null =
          null;
        const fuelTotals = new Map<string, number>();
        const today = localDay();
        const month = today.slice(0, 7);
        for (const v of docs) {
          const p = v.payload;
          alertCount += vehicleDates(p, today).filter(
            (item) => !item.date || distance(today, item.date) <= 30,
          ).length;
          for (const sr of p.service_records || []) {
            if (!latestService || sr.date > latestService.date)
              latestService = sr;
          }

          for (const fl of p.fuel_logs || []) {
            const date = dueDay(fl.date);
            if (!date || date > today || !date.startsWith(month)) continue;
            const currency = fl.currency || "INR";
            fuelTotals.set(currency, (fuelTotals.get(currency) ?? 0) + fl.cost);
          }
        }

        summary = {
          total: docs.length,
          alertCount,
          latestService,
          fuelCostThisMonth:
            fuelTotals.size === 1 ? fuelTotals.values().next().value : 0,
          fuelByCurrency: Object.fromEntries(fuelTotals),
        };
        break;
      }

      case "health_profile": {
        let alertCount = 0;
        let latestVisit: HealthProfilePayload["visits"][number] | null = null;
        let activeMedCount = 0;
        let activeConditionCount = 0;
        let upcomingVacCount = 0;

        const today = localDay();
        const profiles: Array<{
          name: string;
          type: string;
          alertCount: number;
        }> = [];

        for (const p of docs) {
          const payload = p.payload;
          const alerts = healthDates(payload, today).filter((e) => e.attention);
          const profileAlerts = alerts.length;
          alertCount += profileAlerts;
          upcomingVacCount += alerts.filter(
            (e) => e.tab === "vaccinations",
          ).length;
          for (const med of payload.medications || [])
            if (med.status === "active") activeMedCount++;
          for (const cond of payload.conditions || []) {
            if (cond.status === "active") activeConditionCount++;
          }
          for (const v of payload.visits || []) {
            if (
              dueDay(v.date) &&
              v.date.slice(0, 10) <= today &&
              (!latestVisit || v.date > latestVisit.date)
            )
              latestVisit = v;
          }

          profiles.push({
            name: payload.name,
            type: payload.type || "self",
            alertCount: profileAlerts,
          });
        }

        summary = {
          total: docs.length,
          alertCount,
          latestVisit,
          activeMedCount,
          activeConditionCount,
          upcomingVacCount,
          profiles,
        };
        break;
      }

      case "idea": {
        const typedIdeas = docs as unknown as IdeaRecord[];
        const metrics = getIdeaMetrics(typedIdeas);
        const spotlight = getIdeaSpotlight(typedIdeas);

        summary = {
          total: metrics.total,
          promoted: metrics.promoted,
          exploring: metrics.exploring,
          reviewCount: metrics.reviewCount,
          spotlightTitle: spotlight?.payload.title,
          spotlightStatus: spotlight?.payload.status,
        };
        break;
      }

      case "todo": {
        const activeTodos = docs
          .filter((t) => !t.payload.completed)
          .sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime(),
          );
        const recentlyDone = docs
          .filter((t) => t.payload.completed)
          .sort(
            (a, b) =>
              new Date(b.payload?.completed_at || b.updated_at).getTime() -
              new Date(a.payload?.completed_at || a.updated_at).getTime(),
          );

        summary = {
          activeCount: activeTodos.length,
          doneCount: recentlyDone.length,
          topActive: activeTodos
            .slice(0, 2)
            .map((t) => ({ _id: t._id, title: t.payload.title })),
        };
        break;
      }

      case "compass_task": {
        let inProgressCount = 0;
        let criticalCount = 0;
        let reviewCount = 0;

        for (const task of docs) {
          const { status, priority } = task.payload;

          if (status !== "done" && priority === "p1") criticalCount++;
          if (status === "in_progress") {
            inProgressCount++;
          } else if (status === "review") {
            reviewCount++;
          }
        }

        summary = {
          total: docs.length,
          inProgressCount,
          criticalCount,
          reviewCount,
        };
        break;
      }

      case "maintenance_task": {
        const today = localDay();
        const thirtyDaysFromNow = shift(today, 30);
        const monthStart = new Date();
        monthStart.setUTCDate(1);
        monthStart.setUTCHours(0, 0, 0, 0);

        let overdue = 0;
        let upcoming = 0;
        let completedThisMonth = 0;

        for (const doc of docs) {
          const payload = doc.payload;
          const status = payload.status;
          const open =
            status !== "completed" &&
            status !== "skipped" &&
            payload.reminder_enabled !== false;
          const next = dueDay(payload.next_due);
          if (open && next) {
            if (next < today) overdue++;
            else if (next <= thirtyDaysFromNow) upcoming++;
          }

          for (const entry of payload.history || []) {
            const completedAt = entry.completed_at
              ? new Date(entry.completed_at).getTime()
              : null;
            if (
              completedAt !== null &&
              Number.isFinite(completedAt) &&
              completedAt >= monthStart.getTime()
            ) {
              completedThisMonth++;
            }
          }
        }

        summary = {
          total: docs.length,
          overdue,
          upcoming,
          completedThisMonth,
        };
        break;
      }

      case "recurring_expense": {
        const act = docs.filter(
          (s) => s.payload.is_active,
        ) as ContentDocument<RecurringExpensePayload>[];

        const byCurrency = new Map<string, number>();
        for (const { payload } of act) {
          const code = payload.currency || "USD";
          byCurrency.set(
            code,
            (byCurrency.get(code) || 0) +
              monthlyEquivalent(payload.cost, payload.billing_cycle),
          );
        }
        const monthly = Array.from(byCurrency, ([currency, amount]) => ({
          currency,
          amount: roundTo(amount, 2),
        }));

        const reminderNow = Date.parse(localDay());
        let overdueCount = 0;
        let dueSoonCount = 0;
        let nextRenewal: { name: string; next_renewal_date: string } | null =
          null;

        for (const s of act) {
          const payload = s.payload;
          const diffDays = renewalReminderDays(payload, reminderNow);
          if (diffDays === null) continue;

          if (diffDays < 0) overdueCount++;
          if (diffDays >= 0 && diffDays <= 7) dueSoonCount++;

          if (diffDays >= 0) {
            if (
              !nextRenewal ||
              new Date(payload.next_renewal_date) <
                new Date(nextRenewal.next_renewal_date)
            ) {
              nextRenewal = {
                name: payload.name,
                next_renewal_date: payload.next_renewal_date,
              };
            }
          }
        }

        const daysUntilNext = nextRenewal
          ? daysUntil(nextRenewal.next_renewal_date, reminderNow)
          : null;

        summary = {
          activeCount: act.length,
          monthly,
          totalBurn: monthly.length > 1 ? null : (monthly[0]?.amount ?? 0),
          overdueCount,
          dueSoonCount,
          nextRenewal,
          daysUntilNext,
        };
        break;
      }

      case "crop_history": {
        const systemColl = db.collection<SystemConfig>("system");
        const config = await systemColl.findOne({
          _id: "global",
        });
        const settings = (config?.cropHistorySettings || {
          crops: [],
          sources: [],
        }) as CropSettings;
        summary = getCropHistorySummary(
          docs as unknown as CropRecord[],
          settings,
        ) as unknown as Record<string, unknown>;
        break;
      }

      case "emi_loan": {
        const today = localDay();
        const nowAsDate = new Date(today + "T00:00:00.000Z");
        const decimals = parseInt(searchParams.get("decimals") || "2", 10);
        const stats = calculateQuickStats(
          docs as unknown as EmiLoan[],
          nowAsDate,
          decimals,
        );

        let nearest: { title: string; due: string } | null = null;
        for (const loan of docs as unknown as EmiLoan[]) {
          const row = nextInstallment(loan, today, decimals);
          if (row && (!nearest || row.due_date < nearest.due))
            nearest = { title: loan.payload.title, due: row.due_date };
        }
        summary = {
          activeCount: stats.activeCount,
          outstandingByCurrency: stats.outstandingByCurrency,
          nearest,
        };
        break;
      }

      case "rain_entry": {
        const sevenDaysAgo = new Date(nowRef - 7 * 24 * 60 * 60 * 1000);
        const thirtyDaysAgo = new Date(nowRef - 30 * 24 * 60 * 60 * 1000);
        const rainyDays = new Set<string>();
        let last7Mm = 0,
          last30Mm = 0,
          totalMm = 0;
        let latestEntryDate: string | null = null;
        for (const entry of docs) {
          const date = new Date(entry.payload.date);
          const amtMm = entry.payload.rainfall_amount;
          totalMm += amtMm;
          if (date >= sevenDaysAgo) last7Mm += amtMm;
          if (date >= thirtyDaysAgo) last30Mm += amtMm;
          rainyDays.add(date.toISOString().slice(0, 10));
          if (
            !latestEntryDate ||
            date.getTime() > new Date(latestEntryDate).getTime()
          ) {
            latestEntryDate = entry.payload.date;
          }
        }
        summary = {
          last7Mm: roundTo(last7Mm, 2),
          last30Mm: roundTo(last30Mm, 2),
          totalMm: roundTo(totalMm, 2),
          rainyDays: rainyDays.size,
          latestEntryDate,
        };
        break;
      }

      case "shopping_list": {
        const open = docs.filter((d) => !d.payload.is_completed);
        const remaining = open.reduce(
          (n, d) =>
            n +
            (d.payload.items ?? []).filter(
              (item: { purchased?: boolean }) => !item.purchased,
            ).length,
          0,
        );
        summary = { total: docs.length, openCount: open.length, remaining };
        break;
      }
      case "habit": {
        summary = computeMetrics(
          docs as unknown as Habit[],
          localDay(),
        ) as unknown as Record<string, unknown>;
        break;
      }

      case "reading_item": {
        let unreadCount = 0;
        let readCount = 0;
        let highPriorityCount = 0;
        const typeSet = new Set<string>();
        let topPriority: { title: string } | null = null;

        for (const item of docs) {
          const payload = item.payload;
          if (payload.type) typeSet.add(payload.type);

          if (payload.is_read) {
            readCount++;
            continue;
          }

          unreadCount++;
          if (payload.priority === "high") {
            highPriorityCount++;
            if (!topPriority) {
              topPriority = { title: payload.title };
            }
          }
        }

        summary = {
          unreadCount,
          readCount,
          highPriorityCount,
          typeCount: typeSet.size,
          topPriority,
        };
        break;
      }

      case "blog_post": {
        const publishedPosts = docs.filter(
          (doc) => doc.is_public === true && doc.payload.status === "published",
        );
        const latestPublishedPost =
          publishedPosts
            .slice()
            .sort(
              (a, b) =>
                new Date(
                  b.payload.published_at || b.created_at || 0,
                ).getTime() -
                new Date(a.payload.published_at || a.created_at || 0).getTime(),
            )[0] || null;

        const getReadTime = (content: string) => {
          const words = content.trim().split(/\s+/).filter(Boolean).length;
          if (words === 0) return 1;
          return Math.max(1, Math.ceil(words / 200));
        };

        summary = {
          total: docs.length,
          published: publishedPosts.length,
          drafts: docs.filter((doc) => doc.payload.status === "draft").length,
          archived: docs.filter((doc) => doc.payload.status === "archived")
            .length,
          totalReadMinutes: publishedPosts.reduce(
            (sum, doc) =>
              sum +
              (doc.payload.estimated_reading_time ||
                getReadTime(doc.payload.content || "")),
            0,
          ),
          latestPublishedPost: latestPublishedPost
            ? {
                title: latestPublishedPost.payload.title,
                readingTime:
                  latestPublishedPost.payload.estimated_reading_time ||
                  getReadTime(latestPublishedPost.payload.content || ""),
              }
            : null,
        };
        break;
      }

      case "book": {
        const readingBooks = docs
          .filter((doc) => doc.payload.status === "reading")
          .sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime(),
          );
        const current = readingBooks[0] || null;
        const completedBooks = docs.filter(
          (doc) => doc.payload.status === "completed",
        );
        const ratedBooks = docs.filter((doc) => !!doc.payload.rating);
        const pagesRead = completedBooks.reduce(
          (sum, doc) => sum + (doc.payload.total_pages || 0),
          0,
        );
        const avgRating =
          ratedBooks.reduce((sum, doc) => sum + (doc.payload.rating || 0), 0) /
          Math.max(1, ratedBooks.length);
        const progress = current?.payload.total_pages
          ? Math.round(
              ((current.payload.current_page || 0) /
                current.payload.total_pages) *
                100,
            )
          : 0;

        summary = {
          total: docs.length,
          completedCount: completedBooks.length,
          avgRating,
          pagesRead,
          current: current
            ? {
                title: current.payload.title,
                author: current.payload.author,
                progress,
              }
            : null,
        };
        break;
      }

      case "person": {
        const settings = await loadPeopleSettings(db);
        const today = localDay();
        const dueContacts: { id: string; name: string; daysSince: number }[] =
          [];
        const people = docs.map((doc) => {
          const payload = doc.payload as PersonPayload;
          const dates = contactDates(payload, today, settings);
          if (dates.contact && dates.contact <= today && dates.last)
            dueContacts.push({
              id: String(doc._id),
              name: payload.name,
              daysSince: distance(dates.last, today),
            });
          return toPersonDocument({
            ...doc,
            _id: doc._id!,
            payload: {
              ...payload,
              birthday: dates.birthday ? payload.birthday : undefined,
            },
          });
        });
        summary = {
          ...getPeopleSummary(people, new Date(today + "T12:00:00")),
          staleCount: dueContacts.length,
          stalestPerson:
            dueContacts.sort((a, b) => b.daysSince - a.daysSince)[0] ?? null,
        };
        break;
      }

      case "ai_usage": {
        const now = new Date(nowRef);
        const thisMonth = now.getMonth();
        const thisYear = now.getFullYear();
        const lastMonthDate = new Date(thisYear, thisMonth - 1, 1);
        const lastMonth = lastMonthDate.getMonth();
        const lastYear = lastMonthDate.getFullYear();

        let totalThisMonth = 0;
        let totalLastMonth = 0;
        let totalTokens = 0;
        let thisMonthLength = 0;
        const providerCounts: Record<string, number> = {};

        for (const d of docs) {
          const p = d.payload;
          const dDate = new Date(p.date);
          const dMonth = dDate.getMonth();
          const dYear = dDate.getFullYear();
          const requestCount = p.num_requests || 1;

          if (dMonth === thisMonth && dYear === thisYear) {
            totalThisMonth += p.cost || 0;
            totalTokens += (p.input_tokens || 0) + (p.output_tokens || 0);
            thisMonthLength += requestCount;
            if (p.provider) {
              providerCounts[p.provider] =
                (providerCounts[p.provider] || 0) + requestCount;
            }
          } else if (dMonth === lastMonth && dYear === lastYear) {
            totalLastMonth += p.cost || 0;
          }
        }

        const trend =
          totalLastMonth > 0
            ? ((totalThisMonth - totalLastMonth) / totalLastMonth) * 100
            : 0;
        const topProvider =
          Object.entries(providerCounts).sort((a, b) => b[1] - a[1])[0] || null;

        summary = {
          totalCount: docs.length,
          totalThisMonth,
          trend,
          topProvider,
          totalTokens,
          thisMonthLength,
        };
        break;
      }

      case "portfolio_profile": {
        summary = (docs[0]?.payload || {}) as Record<string, unknown>;
        break;
      }

      default:
        summary = { total: docs.length };
        break;
    }

    return ApiSuccess(summary);
  } catch (error) {
    console.error("GET /api/widgets/summary failed:", error);
    return ApiError("Failed to fetch widget summary", 500);
  }
}
