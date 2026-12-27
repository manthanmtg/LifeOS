/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GET } from "../route";
import { getDb } from "@/lib/mongodb";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { MockCollection } from "@/lib/cli/__tests__/mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  verifyToken: vi.fn(),
}));

vi.mock("@/modules/ideas/insights", () => ({
  getIdeaMetrics: vi.fn(() => ({
    total: 10,
    promoted: 2,
    exploring: 3,
    reviewCount: 1,
  })),
  getIdeaSpotlight: vi.fn(() => ({
    payload: { title: "Test Idea", status: "exploring" },
  })),
}));

vi.mock("@/modules/people/insights", () => ({
  getPeopleSummary: vi.fn(() => ({ total: 5 })),
  toPersonDocument: vi.fn((doc) => doc),
}));

function createRequest(url: string) {
  return new Request(url, {
    method: "GET",
  });
}

describe("GET /api/widgets/summary", () => {
  let mockCollection: any;
  let mockDb: any;
  let mockFind: any;
  let mockSort: any;
  let mockCountDocuments: any;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-23T12:00:00.000Z"));
    vi.clearAllMocks();
    mockFind = vi.fn().mockReturnThis();
    mockSort = vi.fn().mockReturnThis();
    mockCountDocuments = vi.fn().mockResolvedValue(0);
    mockCollection = vi.fn().mockReturnValue({
      find: mockFind,
      sort: mockSort,
      countDocuments: mockCountDocuments,
      toArray: vi.fn().mockResolvedValue([]),
    });
    mockDb = { collection: mockCollection };
    vi.mocked(getDb).mockResolvedValue(mockDb as any);

    // Default mock for cookies and auth
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn().mockReturnValue({ value: "valid-token" }),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue({ userId: "admin" } as any);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("limits the Trips widget to current and future trips and projects no private booking fields", async () => {
    const first = { title: "Kyoto", start: "2026-04-21", end: "2026-04-26" };
    const findOne = vi.fn().mockResolvedValue({ payload: first });
    mockCollection().findOne = findOne;
    mockCountDocuments.mockResolvedValue(2);
    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=trip&zone=Pacific/Auckland",
      ),
    );
    const filter = {
      module_type: "trip",
      "payload.end": { $gte: "2026-04-24" },
    };
    expect(mockCountDocuments).toHaveBeenCalledWith(filter);
    expect(findOne).toHaveBeenCalledWith(filter, {
      sort: { "payload.start": 1 },
      projection: { "payload.start": 1, "payload.end": 1, "payload.title": 1 },
    });
    expect((await response.json()).data).toEqual({ count: 2, first });
  });
  it("returns only counts for Places and handles an empty library", async () => {
    const toArray = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: 7, explore: 3, favourites: 2 }]);
    const aggregate = vi.fn(() => ({ toArray }));
    mockCollection().aggregate = aggregate;
    const summary = async () =>
      (
        await (
          await GET(
            createRequest(
              "http://localhost/api/widgets/summary?module_type=place",
            ),
          )
        ).json()
      ).data;
    expect(await summary()).toEqual({ explore: 0, visited: 0, favourites: 0 });
    expect(await summary()).toEqual({ explore: 3, visited: 4, favourites: 2 });
    expect(aggregate).toHaveBeenCalledWith([
      { $match: { module_type: "place" } },
      expect.objectContaining({ $group: expect.any(Object) }),
    ]);
    expect(mockFind).not.toHaveBeenCalled();
  });

  it("summarizes insurance deadlines without exposing policy details", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          name: "Private plan",
          number: "Private number",
          firstDue: "2026-04-01",
          frequency: "Monthly",
          payments: [{ due: "2026-04-01" }],
          claims: [{ status: "Submitted", followUp: "2026-04-22" }],
        },
      },
      { payload: { archived: true, firstDue: "2026-03-01" } },
      { payload: { expiry: "2026-02-28" } },
    ]);
    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=insurance_policy",
      ),
    );
    expect((await response.json()).data).toEqual({
      active: 1,
      next: { kind: "Follow-up", date: "2026-04-22" },
      overdue: true,
    });
  });

  it("counts overlapping calendar events in the viewer’s time zone", async () => {
    const first = {
      title: "Trip",
      date: "2026-04-23",
      end_date: "2026-04-25",
      start: null,
    };
    const findOne = vi.fn().mockResolvedValue({ payload: first });
    mockCollection().findOne = findOne;
    mockCountDocuments.mockResolvedValue(1);
    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=calendar_event&zone=Pacific/Auckland",
      ),
    );
    expect(mockCountDocuments).toHaveBeenCalledWith({
      module_type: "calendar_event",
      "payload.date": { $lte: "2026-04-24" },
      "payload.end_date": { $gte: "2026-04-24" },
    });
    expect((await response.json()).data).toEqual({ count: 1, first });
  });

  it("separates vehicle currencies and limits fuel spending to the current month through today", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          odometer_reading: 100,
          next_service_odometer: 100,
          fuel_logs: [
            { date: "2026-03-31", cost: 350, currency: "INR" },
            { date: "2026-04-01", cost: 300, currency: "INR" },
            { date: "2026-04-23T00:00:00.000Z", cost: 20, currency: "USD" },
            { date: "2026-04-24", cost: 30, currency: "USD" },
          ],
        },
      },
    ]);
    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=vehicle&zone=Asia%2FKolkata",
      ),
    );
    expect((await response.json()).data).toMatchObject({
      alertCount: 1,
      fuelByCurrency: { INR: 300, USD: 20 },
    });
  });

  it("counts only pending reminders and projects the earliest title and due time", async () => {
    const first = { title: "Check in", due_at: "2026-12-23T00:00:00.000Z" };
    const findOne = vi.fn().mockResolvedValue({ payload: first });
    mockCollection().findOne = findOne;
    mockCountDocuments.mockResolvedValue(3);
    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=reminder",
      ),
    );
    expect((await response.json()).data).toEqual({ count: 3, first });
    const active = { module_type: "reminder", "payload.completed_at": null };
    expect(mockCountDocuments).toHaveBeenCalledWith(active);
    expect(findOne).toHaveBeenCalledWith(active, {
      sort: { "payload.due_at": 1 },
      projection: { "payload.title": 1, "payload.due_at": 1 },
    });
  });

  it("returns 400 if module_type is missing", async () => {
    const request = createRequest("http://localhost/api/widgets/summary");
    const response = await GET(request);

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("module_type is required");
  });

  it("batches authenticated requests and retains individual validation errors", async () => {
    const params = new URLSearchParams();
    params.append("batch", "module_type=todo");
    params.append("batch", "module_type=compass_task");
    params.append("batch", "");
    const response = await GET(
      createRequest(`http://localhost/api/widgets/summary?${params}`),
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.data.map((item: { status: number }) => item.status)).toEqual([
      200, 200, 400,
    ]);
    expect(cookies).toHaveBeenCalledTimes(1);
    expect(verifyToken).toHaveBeenCalledTimes(1);
    expect(getDb).toHaveBeenCalledTimes(1);
  });

  it("requires authentication for batches and rejects nested batches", async () => {
    vi.mocked(cookies).mockResolvedValueOnce({
      get: vi.fn().mockReturnValue(undefined),
    } as any);
    const url = "http://localhost/api/widgets/summary?batch=module_type%3Dtodo";
    expect((await GET(createRequest(url))).status).toBe(401);
    expect(
      (
        await GET(
          createRequest("http://localhost/api/widgets/summary?batch=batch%3Dx"),
        )
      ).status,
    ).toBe(400);
  });

  it("returns 401 if unauthorized", async () => {
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn().mockReturnValue(undefined),
    } as any);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=todo",
    );
    const response = await GET(request);

    expect(response.status).toBe(401);
  });

  it("validates reporting windows before reading content", async () => {
    for (const params of [
      "from=2026-02-31",
      "zone=NotReal",
      "from=2024-01-01",
      "to=2027-01-01",
    ]) {
      const r = await GET(
        createRequest(
          "http://localhost/api/widgets/summary?module_type=briefing&" + params,
        ),
      );
      expect(r.status).toBe(400);
    }
    expect(mockFind).not.toHaveBeenCalled();
  });
  it("filters Binge to Watching before selecting recent items for Continue", async () => {
    const statuses = [
      "completed",
      "dropped",
      "to_watch",
      "completed",
      "completed",
      "watching",
    ];
    mockCollection.mockReturnValue(
      new MockCollection([
        ...statuses.map((status, i) => ({
          _id: String(i),
          module_type: "binge_item",
          payload: { title: "Show " + i, status },
          updated_at: new Date(Date.now() - i * 1000).toISOString(),
        })),
        {
          _id: "deck",
          module_type: "deck",
          payload: { title: "Slides" },
          updated_at: "2026-04-22T00:00:00.000Z",
        },
      ]),
    );

    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=briefing&modules=binge,slides",
      ),
    );
    expect(response.status).toBe(200);
    expect((await response.json()).data.recent).toEqual([
      expect.objectContaining({ module: "binge", title: "Show 5" }),
      expect.objectContaining({ module: "slides", title: "Slides" }),
    ]);
  });

  it("keeps muted recurring costs in totals but omits their renewal alerts", async () => {
    const payload = {
      is_active: true,
      billing_cycle: "monthly",
      enable_reminders: false,
      cost: 500,
    };
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          ...payload,
          name: "Earlier",
          currency: "USD",
          next_renewal_date: "2026-04-01",
        },
      },
      {
        payload: {
          ...payload,
          name: "Muted tomorrow",
          currency: "INR",
          enable_reminders: true,
          notifications: { enabled: false, rules: [] },
          next_renewal_date: "2026-04-24",
        },
      },
      {
        payload: {
          ...payload,
          name: "Next",
          currency: "INR",
          notifications: { enabled: true, rules: [] },
          next_renewal_date: "2026-04-25",
        },
      },
    ]);
    const r = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=recurring_expense",
      ),
    );
    expect((await r.json()).data).toMatchObject({
      activeCount: 3,
      overdueCount: 0,
      dueSoonCount: 1,
      daysUntilNext: 2,
      nextRenewal: { name: "Next" },
      totalBurn: null,
      monthly: [
        { currency: "USD", amount: 500 },
        { currency: "INR", amount: 1000 },
      ],
    });
  });
  it("compares elapsed UTC time rather than a full prior day", async () => {
    await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=analytics",
      ),
    );
    expect(mockCountDocuments).toHaveBeenCalledWith({
      timestamp: {
        $gte: "2026-04-22T00:00:00.000Z",
        $lt: "2026-04-22T12:00:00.000Z",
      },
    });
  });

  it("returns summary for todo module", async () => {
    const mockTodos = [
      {
        _id: "1",
        payload: { title: "Todo 1", completed: false },
        created_at: new Date().toISOString(),
      },
      {
        _id: "2",
        payload: {
          title: "Todo 2",
          completed: true,
          completed_at: new Date().toISOString(),
        },
      },
    ];
    mockCollection().toArray.mockResolvedValue(mockTodos);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=todo",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.activeCount).toBe(1);
    expect(data.doneCount).toBe(1);
    expect(data.topActive).toHaveLength(1);
    expect(data.topActive[0].title).toBe("Todo 1");
  });

  it("returns summary for compass_task module", async () => {
    mockCollection().toArray.mockResolvedValue([
      { payload: { status: "in_progress", priority: "p1" } },
      { payload: { status: "in_progress", priority: "p2" } },
      { payload: { status: "review", priority: "p1" } },
      { payload: { status: "done", priority: "p1" } },
    ]);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=compass_task",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toEqual({
      total: 4,
      inProgressCount: 2,
      criticalCount: 2,
      reviewCount: 1,
    });
  });

  it("matches health alerts across the local date boundary without exposing medical details", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          name: "Test",
          type: "family",
          vaccinations: [
            { next_due: "2026-04-22", reminder_enabled: false },
            { next_due: "2026-05-24", name: "Private vaccine" },
          ],
          medications: [
            {
              status: "active",
              refill_date: "2026-04-24",
              name: "Private drug",
            },
            { status: "completed", refill_date: "2026-04-23" },
          ],
          visits: [
            { date: "2026-05-01", type: "follow_up" },
            { date: "2026-04-01", type: "checkup" },
          ],
        },
      },
    ]);
    const url =
      "http://localhost/api/widgets/summary?module_type=health_profile&zone=";
    const local = await (
      await GET(createRequest(url + "Pacific%2FAuckland"))
    ).json();
    expect(local.data).toMatchObject({
      alertCount: 2,
      upcomingVacCount: 1,
      latestVisit: { type: "checkup" },
      profiles: [{ name: "Test", alertCount: 2 }],
    });
    expect(JSON.stringify(local.data)).not.toContain("Private");
    const utc = await (await GET(createRequest(url + "UTC"))).json();
    expect(utc.data.alertCount).toBe(1);
  });
  it("excludes muted maintenance and treats today as upcoming rather than overdue", async () => {
    mockCollection().toArray.mockResolvedValue([
      { payload: { next_due: "2026-04-23" } },
      { payload: { next_due: "2026-04-21", reminder_enabled: false } },
      { payload: { next_due: "2026-04-24", reminder_enabled: false } },
    ]);
    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=maintenance_task",
      ),
    );
    expect((await response.json()).data).toMatchObject({
      overdue: 0,
      upcoming: 1,
      total: 3,
    });
  });
  it("excludes checked items and completed shopping lists", async () => {
    mockCollection().toArray.mockResolvedValue([
      { payload: { items: [{ purchased: true }, { purchased: false }] } },
      { payload: { is_completed: true, items: [{ purchased: false }] } },
    ]);
    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=shopping_list",
      ),
    );
    expect((await response.json()).data).toEqual({
      total: 2,
      openCount: 1,
      remaining: 1,
    });
  });
  it("returns summary for maintenance_task module", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          status: "pending",
          next_due: "2026-04-10T00:00:00.000Z",
          history: [{ completed_at: "2026-04-02T10:00:00.000Z" }],
        },
      },
      {
        payload: {
          status: "in_progress",
          next_due: "2026-05-05T00:00:00.000Z",
          history: [{ completed_at: "2026-03-20T10:00:00.000Z" }],
        },
      },
      {
        payload: {
          status: "completed",
          next_due: "2026-04-01T00:00:00.000Z",
          history: [{ completed_at: "2026-04-15T10:00:00.000Z" }],
        },
      },
    ]);
    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=maintenance_task",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.total).toBe(3);
    expect(data.overdue).toBe(1);
    expect(data.upcoming).toBe(1);
    expect(data.completedThisMonth).toBe(2);
    expect(mockFind).toHaveBeenCalledWith(
      { module_type: "maintenance_task" },
      {
        projection: {
          "payload.status": 1,
          "payload.next_due": 1,
          "payload.reminder_enabled": 1,
          "payload.history.completed_at": 1,
        },
      },
    );
  });

  it("excludes schedule-complete loans from the EMI widget summary", async () => {
    const loanPayload = {
      category: "Personal",
      currency: "INR",
      principal: 1200,
      tenure_months: 3,
      interest_type: "fixed",
      annual_interest_rate: 0,
      monthly_emi: 400,
      processing_fee_financed: false,
      start_date: "2026-01-01T00:00:00.000Z",
      due_day_of_month: 5,
      recast_strategy: "keep_tenure_adjust_emi",
      rate_adjustments: [],
      payments: [],
      documents: [],
      status: "active",
    };
    mockCollection().toArray.mockResolvedValue([
      {
        _id: "paid-off",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        payload: {
          ...loanPayload,
          title: "Paid Off Loan",
          first_due_date: "2026-01-05T00:00:00.000Z",
        },
      },
      {
        _id: "active",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        payload: {
          ...loanPayload,
          title: "Active Loan",
          first_due_date: "2026-05-05T00:00:00.000Z",
        },
      },
    ]);

    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=emi_loan&decimals=2&currency=INR",
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: {
        activeCount: 1,
        outstandingByCurrency: [{ currency: "INR", amount: 1200 }],
        nearest: { title: "Active Loan", due: "2026-05-05T12:00:00.000Z" },
      },
    });
  });

  it("returns a compact active-space summary for expense_space", async () => {
    mockCollection().toArray.mockResolvedValueOnce([
      {
        payload: {
          space_key: "space-usd",
          status: "active",
          currency: "USD",
          budget: { amount: 5000, cadence: "total" },
        },
      },
      {
        payload: {
          space_key: "space-inr",
          status: "active",
          currency: "INR",
        },
      },
    ]);
    mockCountDocuments.mockResolvedValueOnce(18);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=expense_space",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: {
        active_spaces: 2,
        entries_this_month: 18,
        spaces_with_budgets: 1,
        currencies_in_use: 2,
      },
    });
    expect(mockFind).toHaveBeenCalledWith(
      { module_type: "expense_space", "payload.status": "active" },
      {
        projection: {
          _id: 0,
          "payload.space_key": 1,
          "payload.currency": 1,
          "payload.budget": 1,
        },
      },
    );
    expect(mockCountDocuments).toHaveBeenCalledWith({
      module_type: "expense_space_entry",
      "payload.space_key": { $in: ["space-usd", "space-inr"] },
      "payload.date": { $gte: "2026-04-01", $lte: "2026-04-30" },
    });
  });

  it("does not query entries when the expense_space summary is empty", async () => {
    mockCollection().toArray.mockResolvedValueOnce([]);

    const response = await GET(
      createRequest(
        "http://localhost/api/widgets/summary?module_type=expense_space",
      ),
    );

    await expect(response.json()).resolves.toEqual({
      success: true,
      data: {
        active_spaces: 0,
        entries_this_month: 0,
        spaces_with_budgets: 0,
        currencies_in_use: 0,
      },
    });
    expect(mockCountDocuments).not.toHaveBeenCalled();
  });

  it("returns summary for rain_entry module", async () => {
    const mockEntries = [
      { payload: { date: new Date().toISOString(), rainfall_amount: 10 } },
      { payload: { date: new Date().toISOString(), rainfall_amount: 5 } },
    ];
    mockCollection().toArray.mockResolvedValue(mockEntries);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=rain_entry",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.totalMm).toBe(15);
    expect(data.rainyDays).toBe(1);
  });

  it("returns summary for habit module", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          name: "Read",
          frequency: "daily",
          target_count: 1,
          color: "#10b981",
          completions: [
            { date: "2026-04-22", count: 1 },
            { date: "2026-04-23", count: 1 },
          ],
        },
      },
      {
        payload: {
          name: "Exercise",
          frequency: "daily",
          target_count: 1,
          color: "#3b82f6",
          completions: [{ date: "2026-04-21", count: 1 }],
        },
      },
    ]);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=habit",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toMatchObject({
      totalHabits: 2,
      completedToday: 1,
      bestCurrentStreak: 2,
      weeklyCompletionRate: 21,
      weeklyTrend: 100,
    });
    expect(data.last7Days).toEqual([0, 0, 0, 0, 50, 50, 50]);
  });

  it("returns compact summary for reading_item module", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          title: "Priority article",
          type: "article",
          priority: "high",
          is_read: false,
        },
      },
      {
        payload: {
          title: "Queued paper",
          type: "paper",
          priority: "medium",
          is_read: false,
        },
      },
      {
        payload: {
          title: "Finished video",
          type: "video",
          priority: "low",
          is_read: true,
        },
      },
    ]);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=reading_item",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toEqual({
      unreadCount: 2,
      readCount: 1,
      highPriorityCount: 1,
      typeCount: 3,
      topPriority: { title: "Priority article" },
    });
  });

  it("returns compact summary for binge_item module", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          title: "Severance",
          status: "watching",
          rating: 5,
          current_season: 2,
          current_episode: 3,
        },
      },
      {
        payload: {
          title: "Planet Earth",
          status: "completed",
          rating: 4,
        },
      },
      {
        payload: {
          title: "Queued Film",
          status: "to_watch",
        },
      },
    ]);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=binge_item",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toEqual({
      total: 3,
      watchingCount: 1,
      avgRating: 4.5,
      latest: {
        title: "Severance",
        current_season: 2,
        current_episode: 3,
      },
    });
    expect(mockFind).toHaveBeenCalledWith(
      { module_type: "binge_item" },
      {
        projection: {
          "payload.title": 1,
          "payload.status": 1,
          "payload.rating": 1,
          "payload.current_season": 1,
          "payload.current_episode": 1,
        },
      },
    );
    expect(mockSort).toHaveBeenCalledWith({ created_at: -1 });
  });

  it("returns summary for bill module", async () => {
    const mockBills = [
      {
        payload: { attachments: [{}, {}] },
        created_at: new Date().toISOString(),
      },
    ];

    let resolveBills!: (value: typeof mockBills) => void;
    mockCollection().toArray.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveBills = resolve;
        }),
    );
    mockCountDocuments.mockImplementationOnce(async () => {
      // Folder count should start before the bills query finishes.
      resolveBills(mockBills);
      return 1;
    });

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=bill",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.total).toBe(1);
    expect(data.folderCount).toBe(1);
    expect(data.totalAttachments).toBe(2);
    expect(mockCountDocuments).toHaveBeenCalledWith({
      module_type: "bill_folder",
    });
    expect(mockFind).toHaveBeenCalledWith(
      { module_type: "bill" },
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
    );
  });

  it("returns summary for book module", async () => {
    const mockBooks = [
      {
        created_at: "2026-01-01T00:00:00.000Z",
        payload: {
          title: "Current Book",
          author: "Ada",
          status: "reading",
          current_page: 50,
          total_pages: 200,
        },
      },
      {
        created_at: "2025-01-01T00:00:00.000Z",
        payload: {
          title: "Done Book",
          author: "Grace",
          status: "completed",
          total_pages: 300,
          rating: 4,
        },
      },
      {
        created_at: "2025-02-01T00:00:00.000Z",
        payload: {
          title: "Rated Book",
          author: "Linus",
          status: "completed",
          total_pages: 250,
          rating: 5,
        },
      },
    ];
    mockCollection().toArray.mockResolvedValue(mockBooks);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=book",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.total).toBe(3);
    expect(data.completedCount).toBe(2);
    expect(data.pagesRead).toBe(550);
    expect(data.avgRating).toBe(4.5);
    expect(data.current).toEqual({
      title: "Current Book",
      author: "Ada",
      progress: 25,
    });
  });

  it("returns request-weighted summary for ai_usage module", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          provider: "openai",
          input_tokens: 100,
          output_tokens: 50,
          num_requests: 4,
          cost: 1.5,
          date: "2026-04-12T00:00:00.000Z",
        },
      },
      {
        payload: {
          provider: "anthropic",
          input_tokens: 200,
          output_tokens: 25,
          num_requests: 2,
          cost: 0.5,
          date: "2026-04-20T00:00:00.000Z",
        },
      },
      {
        payload: {
          provider: "anthropic",
          input_tokens: 50,
          output_tokens: 10,
          num_requests: 7,
          cost: 4,
          date: "2026-03-18T00:00:00.000Z",
        },
      },
    ]);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=ai_usage",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toEqual({
      totalCount: 3,
      totalThisMonth: 2,
      trend: -50,
      topProvider: ["openai", 4],
      totalTokens: 375,
      thisMonthLength: 6,
    });
  });

  it("excludes income entries from the expense widget totals", async () => {
    mockCollection().toArray.mockResolvedValue([
      {
        payload: {
          amount: 50,
          category: "Food",
          date: "2026-04-10T00:00:00.000Z",
          type: "expense",
        },
      },
      {
        payload: {
          amount: 500,
          category: "Salary",
          date: "2026-04-05T00:00:00.000Z",
          type: "income",
        },
      },
      {
        payload: {
          amount: 100,
          category: "Food",
          date: "2026-03-10T00:00:00.000Z",
          type: "expense",
        },
      },
    ]);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=expense",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    // Only the 50 expense counts toward "spent this month" — the 500
    // income entry is not spending.
    expect(mockFind).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        projection: expect.objectContaining({
          "payload.type": 1,
          "payload.currency": 1,
        }),
      }),
    );
    expect(data.totalThisMonth).toBe(50);
    expect(data.topCategory).toEqual(["Food", 50]);
  });

  it("returns basic summary for unknown module type", async () => {
    mockCollection().toArray.mockResolvedValue([{ _id: "1" }, { _id: "2" }]);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=unknown",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.total).toBe(2);
  });

  it("returns summary for deck module and includes public content", async () => {
    const mockDecks = [
      {
        created_at: "2026-05-10T10:00:00.000Z",
        is_public: true,
        payload: {
          title: "Public Deck",
          visibility: "public",
          format: "pdf",
          topic: "Tech",
        },
      },
      {
        created_at: "2026-05-11T10:00:00.000Z",
        is_public: false,
        payload: {
          title: "Private Deck",
          visibility: "private",
          format: "html",
          topic: "Personal",
        },
      },
    ];
    mockCollection().toArray.mockResolvedValue(mockDecks);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=deck",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.total).toBe(2);
    expect(data.publicDecks).toBe(1);
    expect(data.latest.payload.title).toBe("Private Deck");
    expect(mockFind).toHaveBeenCalledWith(
      { module_type: "deck" },
      expect.any(Object),
    );
  });

  it("returns summary for blog_post module and includes public content", async () => {
    const mockPosts = [
      {
        created_at: "2026-05-10T10:00:00.000Z",
        is_public: true,
        payload: {
          title: "Public Post",
          status: "published",
          content: "Hello world",
        },
      },
      {
        created_at: "2026-05-11T10:00:00.000Z",
        is_public: false,
        payload: {
          title: "Draft Post",
          status: "draft",
          content: "Coming soon",
        },
      },
    ];
    mockCollection().toArray.mockResolvedValue(mockPosts);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=blog_post",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.total).toBe(2);
    expect(data.published).toBe(1);
    expect(mockFind).toHaveBeenCalledWith(
      { module_type: "blog_post" },
      expect.any(Object),
    );
  });

  it("returns compact summary for wishlist_list module", async () => {
    mockCollection()
      .toArray.mockResolvedValueOnce([
        { _id: "l1", payload: { title: "Desk Setup", is_archived: false } },
        { _id: "l2", payload: { title: "Old", is_archived: true } },
      ])
      .mockResolvedValueOnce([
        {
          created_at: "2026-12-01T00:00:00.000Z",
          payload: {
            list_id: "l1",
            title: "Split Keyboard",
            status: "wanted",
            priority: "must_have",
            price: 280,
            currency: "USD",
          },
        },
        {
          created_at: "2026-12-02T00:00:00.000Z",
          payload: {
            list_id: "l1",
            title: "Desk Mat",
            status: "purchased",
            priority: "low",
            price: 35,
            currency: "USD",
          },
        },
      ]);

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=wishlist_list",
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toEqual({
      listCount: 1,
      activeCount: 1,
      mustHaveCount: 1,
      purchasedCount: 1,
      topPriority: {
        title: "Split Keyboard",
        price: 280,
        currency: "USD",
        priority: "must_have",
        listTitle: "Desk Setup",
      },
    });
  });

  it("returns 500 if database fails", async () => {
    vi.mocked(getDb).mockRejectedValue(new Error("DB Connection failed"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const request = createRequest(
      "http://localhost/api/widgets/summary?module_type=todo",
    );
    const response = await GET(request);

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error).toBe("Failed to fetch widget summary");
    consoleSpy.mockRestore();
  });
});
