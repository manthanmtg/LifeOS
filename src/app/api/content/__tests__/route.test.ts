/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../route";
import { getDb } from "@/lib/mongodb";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  verifyToken: vi.fn(),
}));

function createJsonRequest(body: unknown) {
  return new Request("http://localhost/api/content", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/content route", () => {
  let mockCollection: any;
  let mockDb: any;
  let mockFindChain: any;
  let mockInsertOne: any;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-23T12:00:00.000Z"));
    vi.clearAllMocks();

    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn().mockReturnValue(undefined),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue(null);

    mockFindChain = {
      sort: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([]),
    };
    mockInsertOne = vi.fn().mockResolvedValue({ insertedId: "content-id" });
    mockCollection = {
      find: vi.fn().mockReturnValue(mockFindChain),
      insertOne: mockInsertOne,
    };
    mockDb = {
      collection: vi.fn().mockReturnValue(mockCollection),
    };
    vi.mocked(getDb).mockResolvedValue(mockDb as any);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("restricts trip lists and prevents publishing private bookings", async () => {
    expect(
      (await GET(new Request("http://localhost/api/content?module_type=trip")))
        .status,
    ).toBe(401);
    const payload = {
      title: "Trip",
      destination: "Goa",
      cover: "coast",
      start: "2026-12-23",
      end: "2026-12-24",
      companions: "",
      notes: "",
      budget: 0,
      currency: "INR",
      entries: [],
    };
    expect(
      (
        await POST(
          createJsonRequest({ module_type: "trip", payload, is_public: true }),
        )
      ).status,
    ).toBe(400);
    expect(mockInsertOne).not.toHaveBeenCalled();
    const response = await POST(
      createJsonRequest({ module_type: "trip", payload }),
    );
    expect(response.status).toBe(201);
    expect((await response.json()).data).toMatchObject({
      is_public: false,
      version: expect.any(String),
    });
  });
  it("restricts calendar reads and writes to private events", async () => {
    const module_type = "calendar_event";
    const payload = {
      title: "Trip",
      date: "2026-07-03",
      end_date: "2026-07-04",
      start: null,
      end: null,
    };
    expect(
      (
        await GET(
          new Request(
            "http://localhost/api/content?module_type=calendar_event",
          ),
        )
      ).status,
    ).toBe(401);
    expect(
      (await POST(createJsonRequest({ module_type, payload, is_public: true })))
        .status,
    ).toBe(400);
    expect(mockInsertOne).not.toHaveBeenCalled();
    expect(
      (await POST(createJsonRequest({ module_type, payload }))).status,
    ).toBe(201);
    expect(mockInsertOne).toHaveBeenCalledWith(
      expect.objectContaining({ is_public: false, module_type }),
    );
  });

  it("keeps places private and returns a version for edits", async () => {
    const module_type = "place";
    const payload = { name: "Hilltop", category: "nature" };
    expect(
      (await GET(new Request("http://localhost/api/content?module_type=place")))
        .status,
    ).toBe(401);
    expect(
      (await POST(createJsonRequest({ module_type, payload, is_public: true })))
        .status,
    ).toBe(400);
    expect(mockInsertOne).not.toHaveBeenCalled();
    const response = await POST(createJsonRequest({ module_type, payload }));
    expect(response.status).toBe(201);
    expect((await response.json()).data).toMatchObject({
      is_public: false,
      version: expect.any(String),
      payload: { visits: [] },
    });
  });

  it("checks paid and submitted dates against the server clock in the viewer's zone", async () => {
    const make = (date: string, zone: string) => {
      const req = createJsonRequest({
        module_type: "insurance_policy",
        payload: {
          name: "Family",
          insurer: "Example",
          category: "Life",
          payments: [{ due: "2026-05-01", paid: date, amount: 250 }],
        },
      });
      req.headers.set("X-LifeOS-Timezone", zone);
      return POST(req);
    };
    // The test clock is April 23 at noon UTC. An advance payment is valid
    // from April 24 in Auckland, while UTC callers are still on April 23.
    expect((await make("2026-04-24", "UTC")).status).toBe(400);
    expect((await make("2026-04-24", "bad-zone")).status).toBe(400);
    expect((await make("2026-04-24", "Pacific/Auckland")).status).toBe(201);
    const futureClaim = await POST(
      createJsonRequest({
        module_type: "insurance_policy",
        payload: {
          name: "Medical",
          insurer: "Example",
          category: "Health",
          claims: [
            {
              title: "Claim",
              date: "2026-04-26",
              amount: 100,
              status: "Submitted",
            },
          ],
        },
      }),
    );
    expect(futureClaim.status).toBe(400);
    expect(mockInsertOne).toHaveBeenCalledTimes(1);
  });

  it("keeps policies private and returns the initial edit version", async () => {
    const module_type = "insurance_policy";
    const payload = { name: "Plan", insurer: "Provider", category: "Life" };
    expect(
      (
        await GET(
          new Request(
            "http://localhost/api/content?module_type=insurance_policy",
          ),
        )
      ).status,
    ).toBe(401);
    expect(
      (await POST(createJsonRequest({ module_type, payload, is_public: true })))
        .status,
    ).toBe(400);
    expect(mockInsertOne).not.toHaveBeenCalled();
    const res = await POST(createJsonRequest({ module_type, payload }));
    expect(res.status).toBe(201);
    expect((await res.json()).data).toMatchObject({
      is_public: false,
      version: expect.any(String),
      payload: { notify: false },
    });
  });

  it("keeps the journal private and only sends photo presence in the timeline", async () => {
    const module_type = "journal_entry";
    const payload = { date: "2026-12-23", body: "Quiet afternoon" };
    const req = new Request(
      "http://localhost/api/content?module_type=journal_entry&view=timeline",
    );
    expect((await GET(req)).status).toBe(401);
    expect(
      (await POST(createJsonRequest({ module_type, payload, is_public: true })))
        .status,
    ).toBe(400);
    expect(mockInsertOne).not.toHaveBeenCalled();
    expect(
      (await POST(createJsonRequest({ module_type, payload }))).status,
    ).toBe(201);
    expect(mockInsertOne).toHaveBeenCalledWith(
      expect.objectContaining({ module_type, is_public: false }),
    );
    vi.mocked(cookies).mockResolvedValue({
      get: () => ({ value: "session" }),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" });
    expect((await GET(req)).status).toBe(200);
    const projection = mockCollection.find.mock.calls[0][1].projection;
    expect(projection.hasPhoto).toBeTruthy();
    expect(projection["payload.photo"]).toBeUndefined();
    expect(mockFindChain.sort).toHaveBeenCalledWith({
      "payload.date": -1,
      created_at: -1,
    });
  });

  it("protects reminder reads and rejects public reminders", async () => {
    const response = await GET(
      new Request("http://localhost/api/content?module_type=reminder"),
    );
    expect(response.status).toBe(401);
    const payload = { title: "Check in", due_at: "2026-12-20T09:00:00.000Z" };
    expect(
      (
        await POST(
          createJsonRequest({
            module_type: "reminder",
            payload,
            is_public: true,
          }),
        )
      ).status,
    ).toBe(400);
    expect(mockInsertOne).not.toHaveBeenCalled();
    expect(
      (await POST(createJsonRequest({ module_type: "reminder", payload })))
        .status,
    ).toBe(201);
    expect(mockInsertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        is_public: false,
        payload: expect.objectContaining({ notify: false }),
      }),
    );
  });

  it("keeps notes private and requires dedicated writes", async () => {
    const response = await GET(
      new Request("http://localhost/api/content?module_type=note"),
    );
    expect(response.status).toBe(401);
    expect(
      (
        await POST(
          createJsonRequest({
            module_type: "note",
            payload: { name: "Secret" },
            is_public: true,
          }),
        )
      ).status,
    ).toBe(400);
    expect(mockInsertOne).not.toHaveBeenCalled();
  });

  describe("GET", () => {
    it("excludes inline photos only for authenticated compact Health reads", async () => {
      const url = "http://localhost/api/content?module_type=health_profile";
      const compact = url + "&view=compact";
      expect((await GET(new Request(compact))).status).toBe(401);
      expect(mockCollection.find).not.toHaveBeenCalled();
      vi.mocked(cookies).mockResolvedValue({
        get: () => ({ value: "session" }),
      } as any);
      vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" });
      expect((await GET(new Request(compact))).status).toBe(200);
      expect(mockCollection.find).toHaveBeenCalledWith(
        { module_type: "health_profile" },
        { projection: { "payload.profile_pic.data": 0 } },
      );
      await GET(new Request(url));
      expect(mockCollection.find).toHaveBeenLastCalledWith({
        module_type: "health_profile",
      });
    });
    it("only sends bounded geometry for the whiteboard library and keeps anonymous reads public", async () => {
      mockFindChain.toArray.mockResolvedValueOnce([
        {
          _id: "test",
          preview: [
            {
              type: "line",
              points: Array(2000).fill([1, 2]),
              customData: "omitted",
              text: "x".repeat(500),
            },
          ],
        },
      ]);
      const url = "http://localhost/api/content?module_type=whiteboard_note";
      const { data } = await (
        await GET(new Request(url + "&view=library"))
      ).json();
      const [query, opts] = mockCollection.find.mock.calls[0];
      expect(query).toMatchObject({
        module_type: "whiteboard_note",
        is_public: true,
      });
      expect(opts.projection.preview.$slice[1]).toBe(96);
      expect(opts.projection).not.toHaveProperty("payload.files");
      expect(opts.projection).not.toHaveProperty("payload.elements");
      expect(data[0].preview[0].points).toHaveLength(101);
      expect(data[0].preview[0].text).toHaveLength(120);
      expect(data[0].preview[0]).not.toHaveProperty("customData");
      await GET(new Request(url));
      expect(mockCollection.find).toHaveBeenLastCalledWith(
        expect.objectContaining({
          module_type: "whiteboard_note",
          is_public: true,
        }),
      );
    });
    it("omits inline files only for deck library requests without changing public access", async () => {
      await GET(
        new Request(
          "http://localhost/api/content?module_type=deck&view=library",
        ),
      );
      expect(mockCollection.find).toHaveBeenCalledWith(
        expect.objectContaining({ module_type: "deck", is_public: true }),
        { projection: { "payload.deck_url": 0 } },
      );
      mockCollection.find.mockClear();
      await GET(new Request("http://localhost/api/content?module_type=deck"));
      expect(mockCollection.find).toHaveBeenCalledWith(
        expect.objectContaining({ module_type: "deck", is_public: true }),
      );
    });
    it("includes a record version for admin crop edits", async () => {
      vi.mocked(cookies).mockResolvedValue({
        get: () => ({ value: "admin" }),
      } as any);
      vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" });
      mockFindChain.toArray.mockResolvedValue([
        {
          module_type: "crop_history",
          is_public: false,
          payload: { crop_id: "coffee" },
          created_at: "2026-01-01",
          updated_at: "2026-01-02",
        },
      ]);
      const response = await GET(
        new Request("http://localhost/api/content?module_type=crop_history"),
      );
      expect((await response.json()).data[0].version).toMatch(/^v1-/);
    });
    it("blocks explicit anonymous crop history", async () => {
      expect(
        (
          await GET(
            new Request(
              "http://localhost/api/content?module_type=crop_history",
            ),
          )
        ).status,
      ).toBe(401);
    });
    it("excludes Fitness records from direct and unfiltered public reads", async () => {
      const direct = await GET(
        new Request(
          "http://localhost/api/content?module_type=fitness_bca&is_public=true",
        ),
      );
      expect(direct.status).toBe(401);
      expect(mockCollection.find).not.toHaveBeenCalled();
      await GET(new Request("http://localhost/api/content"));
      expect(mockCollection.find).toHaveBeenCalledWith({
        is_public: true,
        $or: [
          { module_type: { $ne: "blog_post" } },
          { "payload.status": "published" },
        ],
        module_type: {
          $nin: expect.arrayContaining([
            "calendar_event",
            "journal_entry",
            "place",
            "trip",
            "reminder",
            "crop_history",
            "note",
            "insurance_policy",
            "fitness_workout",
            "fitness_weigh_in",
            "fitness_bca",
          ]),
        },
      });
    });

    it("forces public-only content for unauthenticated requests", async () => {
      const request = new Request(
        "http://localhost/api/content?module_type=blog_post&is_public=false",
      );

      const response = await GET(request);

      expect(response.status).toBe(200);
      expect(mockDb.collection).toHaveBeenCalledWith("content");
      expect(mockCollection.find).toHaveBeenCalledWith({
        module_type: "blog_post",
        is_public: true,
        $or: [
          { module_type: { $ne: "blog_post" } },
          { "payload.status": "published" },
        ],
      });
      expect(mockFindChain.sort).toHaveBeenCalledWith({ created_at: -1 });
    });

    it("lets authenticated admins filter private content", async () => {
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: "valid-token" }),
      } as any);
      vi.mocked(verifyToken).mockResolvedValue({ userId: "admin" } as any);

      const request = new Request(
        "http://localhost/api/content?module_type=blog_post&is_public=false",
      );

      await GET(request);

      expect(verifyToken).toHaveBeenCalledWith("valid-token");
      expect(mockCollection.find).toHaveBeenCalledWith({
        module_type: "blog_post",
        is_public: false,
      });
    });

    it("returns a 500 response when fetching content fails", async () => {
      vi.mocked(getDb).mockRejectedValue(new Error("db unavailable"));
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      const response = await GET(new Request("http://localhost/api/content"));

      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toMatchObject({
        success: false,
        error: "Failed to fetch content",
      });
      expect(consoleSpy).toHaveBeenCalled();
    });
  });

  describe("POST", () => {
    it("rejects a public Fitness record and stores a private scan once", async () => {
      const record = {
        module_type: "fitness_bca",
        payload: { date: "2024-07-25", weight_kg: 76.2 },
      };
      expect(
        (await POST(createJsonRequest({ ...record, is_public: true }))).status,
      ).toBe(400);
      expect(mockInsertOne).not.toHaveBeenCalled();
      expect((await POST(createJsonRequest(record))).status).toBe(201);
      expect(mockInsertOne).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          ...record,
          is_public: false,
        }),
      );
    });

    it("creates validated content with timestamps and default private visibility", async () => {
      const request = createJsonRequest({
        module_type: "blog_post",
        payload: {
          title: "A useful post",
          slug: "a-useful-post",
          content: "Body",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(201);
      expect(mockInsertOne).toHaveBeenCalledWith({
        module_type: "blog_post",
        is_public: false,
        created_at: "2026-04-23T12:00:00.000Z",
        updated_at: "2026-04-23T12:00:00.000Z",
        payload: {
          title: "A useful post",
          slug: "a-useful-post",
          content: "Body",
          status: "draft",
          tags: [],
        },
      });
      await expect(response.json()).resolves.toMatchObject({
        success: true,
        data: {
          _id: "content-id",
          insertedId: "content-id",
          is_public: false,
        },
      });
    });

    it("preserves explicit public visibility for valid content", async () => {
      const request = createJsonRequest({
        module_type: "blog_post",
        is_public: true,
        payload: {
          title: "Published post",
          slug: "published-post",
          content: "Body",
          status: "published",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(201);
      expect(mockInsertOne.mock.calls[0][0].is_public).toBe(true);
      expect(mockInsertOne.mock.calls[0][0].payload.status).toBe("published");
    });

    it("rejects non-boolean public visibility before touching the database", async () => {
      const response = await POST(
        createJsonRequest({
          module_type: "blog_post",
          is_public: "true",
          payload: {
            title: "Published post",
            slug: "published-post",
            content: "Body",
          },
        }),
      );

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        success: false,
        error: "is_public must be a boolean",
      });
      expect(mockInsertOne).not.toHaveBeenCalled();
    });

    it("rejects missing module type before touching the database", async () => {
      const response = await POST(
        createJsonRequest({ payload: { title: "Missing module" } }),
      );

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        success: false,
        error: "module_type is required",
      });
      expect(mockInsertOne).not.toHaveBeenCalled();
    });

    it("rejects unknown module types before touching the database", async () => {
      const response = await POST(
        createJsonRequest({ module_type: "unknown", payload: {} }),
      );

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        success: false,
        error: "Unknown module_type",
      });
      expect(mockInsertOne).not.toHaveBeenCalled();
    });

    it.each(["expense_space", "expense_space_entry"])(
      "rejects domain-managed %s creation through generic content",
      async (moduleType) => {
        const response = await POST(
          createJsonRequest({ module_type: moduleType, payload: {} }),
        );

        expect(response.status).toBe(400);
        await expect(response.json()).resolves.toMatchObject({
          success: false,
          error: expect.stringMatching(/dedicated expense-spaces API/i),
        });
        expect(mockInsertOne).not.toHaveBeenCalled();
      },
    );

    it("returns validation errors for invalid payloads", async () => {
      const response = await POST(
        createJsonRequest({
          module_type: "blog_post",
          payload: {
            title: "No",
            slug: "Not URL Friendly",
            content: "",
          },
        }),
      );

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.success).toBe(false);
      expect(body.details).toMatchObject({
        title: { _errors: expect.any(Array) },
        slug: { _errors: expect.any(Array) },
        content: { _errors: expect.any(Array) },
      });
      expect(mockInsertOne).not.toHaveBeenCalled();
    });
  });
});
