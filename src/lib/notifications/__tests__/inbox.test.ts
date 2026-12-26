// @vitest-environment node
import { ObjectId, type Db } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  NOTIFICATION_DELIVERY_TTL_DAYS,
  type NotificationCandidate,
} from "../contracts";
import { keyForChannel } from "../delivery-key";

const mocks = vi.hoisted(() => ({
  currentReminderTitle: vi.fn(),
}));

vi.mock("../sources/reminders", () => ({
  currentReminderTitle: mocks.currentReminderTitle,
}));

import { actOnNotice, inboxPage, recordInbox } from "../inbox";

const now = new Date("2026-12-26T10:00:15.000Z");
const dueDate = new Date("2026-12-26T09:50:00.000Z");
const reminderId = new ObjectId("64f0f0f0f0f0f0f0f0f0f0a1");

function makeDb() {
  const cursor = {
    sort: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    toArray: vi.fn().mockResolvedValue([]),
  };
  const inbox = {
    bulkWrite: vi.fn().mockResolvedValue({ upsertedCount: 0 }),
    countDocuments: vi.fn().mockResolvedValue(0),
    find: vi.fn(() => cursor),
    findOne: vi.fn().mockResolvedValue(null),
    updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 }),
    updateMany: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
  };
  const contentCursor = {
    toArray: vi.fn().mockResolvedValue([]),
  };
  const content = {
    find: vi.fn(() => contentCursor),
    findOne: vi.fn().mockResolvedValue(null),
    updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 }),
  };
  const db = {
    collection: vi.fn((name: string) => {
      if (name === "notification_inbox") return inbox;
      if (name === "content") return content;
      throw new Error(`Unexpected collection: ${name}`);
    }),
  } as unknown as Db;

  return { db, inbox, cursor, content, contentCursor };
}

function makeCandidate(
  overrides: Partial<NotificationCandidate> = {},
): NotificationCandidate {
  return {
    source: {
      module_type: "recurring_expense",
      document_id: "64f0f0f0f0f0f0f0f0f0f0b2",
      event: "renewal",
      event_date: "2026-12-27",
    },
    scheduled_date: "2026-12-26",
    offset_days: 1,
    message: {
      title: "Domain renews tomorrow",
      body: "INR 999",
    },
    ...overrides,
  };
}

function makeReminderDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: reminderId,
    module_type: "reminder",
    updated_at: "2026-12-26T09:00:00.000Z",
    payload: {
      title: "Take medicine",
      notes: "",
      due_at: dueDate.toISOString(),
      original_due_at: null,
      repeat: "none",
      flagged: false,
      completed_at: null,
      notify: true,
      alert_offsets_minutes: [0],
      ...overrides,
    },
  };
}

describe("notifications/inbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("recordInbox", () => {
    it("returns 0 without touching the database for empty candidates", async () => {
      const { db } = makeDb();
      expect(await recordInbox(db, [], now)).toBe(0);
      expect(db.collection).not.toHaveBeenCalled();
    });

    it("upserts non-reminder notices with dedupe id, local href, and TTL expiry", async () => {
      const { db, inbox } = makeDb();
      inbox.bulkWrite.mockResolvedValue({ upsertedCount: 1 });
      const candidate = makeCandidate();

      const inserted = await recordInbox(db, [candidate], now);

      expect(inserted).toBe(1);
      expect(mocks.currentReminderTitle).not.toHaveBeenCalled();
      expect(inbox.bulkWrite).toHaveBeenCalledWith(
        [
          {
            updateOne: {
              filter: { _id: keyForChannel(candidate, "inbox") },
              update: {
                $setOnInsert: {
                  _id: keyForChannel(candidate, "inbox"),
                  source: candidate.source,
                  title: "Domain renews tomorrow",
                  body: "INR 999",
                  href: "/admin/recurring-expenses",
                  read: false,
                  created_at: now.toISOString(),
                  visible_at: now.toISOString(),
                  expires: new Date(
                    now.getTime() + NOTIFICATION_DELIVERY_TTL_DAYS * 86400000,
                  ),
                },
              },
              upsert: true,
            },
          },
        ],
        { ordered: false },
      );
    });

    it("skips stale reminder candidates and avoids bulkWrite when none remain", async () => {
      const { db, inbox } = makeDb();
      mocks.currentReminderTitle.mockResolvedValue(undefined);
      const reminder = makeCandidate({
        source: {
          module_type: "reminder",
          document_id: String(reminderId),
          event: `due_${dueDate.getTime()}`,
          event_date: "2026-12-26",
        },
        offset_days: 0,
      });

      expect(await recordInbox(db, [reminder], now)).toBe(0);
      expect(mocks.currentReminderTitle).toHaveBeenCalledWith(
        db,
        reminder.source,
        now,
      );
      expect(inbox.bulkWrite).not.toHaveBeenCalled();
    });

    it("records live reminders and keeps safe /admin/ message URLs", async () => {
      const { db, inbox } = makeDb();
      inbox.bulkWrite.mockResolvedValue({ upsertedCount: 1 });
      mocks.currentReminderTitle.mockResolvedValue("Take medicine");
      const href = `/admin/reminders?reminder=${String(reminderId)}`;
      const reminder = makeCandidate({
        source: {
          module_type: "reminder",
          document_id: String(reminderId),
          event: `due_${dueDate.getTime()}`,
          event_date: "2026-12-26",
        },
        offset_days: 0,
        message: {
          title: "Take medicine",
          body: "Reminder · Dec 26",
          url: href,
        },
      });

      expect(await recordInbox(db, [reminder], now)).toBe(1);
      const ops = inbox.bulkWrite.mock.calls[0][0];
      expect(ops[0].updateOne.update.$setOnInsert.href).toBe(href);
    });
  });

  describe("inboxPage", () => {
    it("returns only unread count when view is count", async () => {
      const { db, inbox } = makeDb();
      inbox.countDocuments.mockResolvedValue(4);

      const page = await inboxPage(db, now, "count");

      expect(page).toEqual({ items: [], unread: 4 });
      expect(inbox.find).not.toHaveBeenCalled();
    });

    it("applies unread filter, cursor pagination, and emits next cursor when more than 20 rows exist", async () => {
      const { db, inbox, cursor } = makeDb();
      inbox.countDocuments.mockResolvedValue(21);
      const rows = Array.from({ length: 21 }, (_, idx) => ({
        _id: `notice-${String(idx).padStart(2, "0")}`,
        source: {
          module_type: "recurring_expense",
          document_id: `doc-${idx}`,
          event: "renewal",
          event_date: "2026-12-26",
        },
        title: `Notice ${idx}`,
        body: "Body",
        href: "/admin/recurring-expenses",
        created_at: "2026-12-26T09:00:00.000Z",
        visible_at: `2026-12-26T09:${String(59 - idx).padStart(2, "0")}:00.000Z`,
        read: false,
      }));
      cursor.toArray.mockResolvedValue(rows);

      const page = await inboxPage(
        db,
        now,
        "unread",
        "2026-12-26T10:00:00.000Z|notice-prev",
      );

      expect(inbox.find).toHaveBeenCalledWith(
        expect.objectContaining({
          read: false,
          dismissed: { $ne: true },
          $or: [
            { visible_at: { $lt: "2026-12-26T10:00:00.000Z" } },
            {
              visible_at: "2026-12-26T10:00:00.000Z",
              _id: { $lt: "notice-prev" },
            },
          ],
        }),
      );
      expect(page.unread).toBe(21);
      expect(page.items).toHaveLength(20);
      expect(page.next).toBe(`${rows[19].visible_at}|${rows[19]._id}`);
    });

    it("marks reminder notices resolved when the live reminder is missing or rescheduled", async () => {
      const { db, cursor, contentCursor } = makeDb();
      const liveId = new ObjectId("64f0f0f0f0f0f0f0f0f0f0c1");
      const movedId = new ObjectId("64f0f0f0f0f0f0f0f0f0f0c2");
      const missingId = new ObjectId("64f0f0f0f0f0f0f0f0f0f0c3");
      const dueMs = dueDate.getTime();

      cursor.toArray.mockResolvedValue([
        {
          _id: "r-live",
          source: {
            module_type: "reminder",
            document_id: String(liveId),
            event: `due_${dueMs}`,
            event_date: "2026-12-26",
          },
          title: "Live",
          body: "",
          href: "/admin/reminders",
          created_at: now.toISOString(),
          visible_at: now.toISOString(),
          read: false,
        },
        {
          _id: "r-moved",
          source: {
            module_type: "reminder",
            document_id: String(movedId),
            event: `due_${dueMs}_123`,
            event_date: "2026-12-26",
          },
          title: "Moved",
          body: "",
          href: "/admin/reminders",
          created_at: now.toISOString(),
          visible_at: now.toISOString(),
          read: false,
        },
        {
          _id: "r-missing",
          source: {
            module_type: "reminder",
            document_id: String(missingId),
            event: `due_${dueMs}`,
            event_date: "2026-12-26",
          },
          title: "Missing",
          body: "",
          href: "/admin/reminders",
          created_at: now.toISOString(),
          visible_at: now.toISOString(),
          read: false,
        },
      ]);
      contentCursor.toArray.mockResolvedValue([
        { _id: liveId, payload: { due_at: dueDate.toISOString() } },
        {
          _id: movedId,
          payload: { due_at: new Date(dueMs + 3600000).toISOString() },
        },
      ]);

      const page = await inboxPage(db, now, "all");

      expect(page.items.map((item) => [item.id, item.resolved])).toEqual([
        ["r-live", false],
        ["r-moved", true],
        ["r-missing", true],
      ]);
    });

    it("skips content lookup for already-resolved or invalid-ObjectId reminders", async () => {
      const { db, cursor, content } = makeDb();
      cursor.toArray.mockResolvedValue([
        {
          _id: "already",
          source: {
            module_type: "reminder",
            document_id: String(reminderId),
            event: `due_${dueDate.getTime()}`,
            event_date: "2026-12-26",
          },
          title: "Already resolved",
          body: "",
          href: "/admin/reminders",
          created_at: now.toISOString(),
          visible_at: now.toISOString(),
          read: true,
          resolved: true,
        },
        {
          _id: "bad-id",
          source: {
            module_type: "reminder",
            document_id: "not-an-object-id",
            event: `due_${dueDate.getTime()}`,
            event_date: "2026-12-26",
          },
          title: "Bad id",
          body: "",
          href: "/admin/reminders",
          created_at: now.toISOString(),
          visible_at: now.toISOString(),
          read: false,
        },
      ]);

      const page = await inboxPage(db, now, "all");

      expect(page.items).toHaveLength(2);
      expect(content.find).not.toHaveBeenCalled();
    });
  });

  describe("actOnNotice", () => {
    it("marks all visible unread notices read for read_all", async () => {
      const { db, inbox } = makeDb();

      expect(await actOnNotice(db, now, "read_all", "", "UTC")).toBe(true);
      expect(inbox.updateMany).toHaveBeenCalledWith(
        {
          dismissed: { $ne: true },
          visible_at: { $lte: now.toISOString() },
          expires: { $gt: now },
          read: false,
        },
        { $set: { read: true } },
      );
    });

    it("returns false when the notice is not found", async () => {
      const { db, inbox } = makeDb();
      inbox.findOne.mockResolvedValue(null);

      expect(await actOnNotice(db, now, "read", "missing", "UTC")).toBe(false);
      expect(inbox.updateOne).not.toHaveBeenCalled();
    });

    it("handles read, unread, dismiss, and non-reminder snooze actions", async () => {
      const { db, inbox } = makeDb();
      inbox.findOne.mockResolvedValue({
        _id: "n1",
        source: {
          module_type: "recurring_expense",
          document_id: "doc-1",
          event: "renewal",
          event_date: "2026-12-26",
        },
      });

      expect(await actOnNotice(db, now, "read", "n1", "UTC")).toBe(true);
      expect(await actOnNotice(db, now, "unread", "n1", "UTC")).toBe(true);
      expect(await actOnNotice(db, now, "dismiss", "n1", "UTC")).toBe(true);
      expect(await actOnNotice(db, now, "snooze", "n1", "UTC")).toBe(true);

      expect(inbox.updateOne).toHaveBeenNthCalledWith(
        1,
        { _id: "n1" },
        { $set: { read: true } },
      );
      expect(inbox.updateOne).toHaveBeenNthCalledWith(
        2,
        { _id: "n1" },
        { $set: { read: false } },
      );
      expect(inbox.updateOne).toHaveBeenNthCalledWith(
        3,
        { _id: "n1" },
        { $set: { dismissed: true, read: true } },
      );
      expect(inbox.updateOne).toHaveBeenNthCalledWith(
        4,
        { _id: "n1" },
        // inMinutes rounds 10:00:15 up to 10:01:00 and adds 10 minutes.
        { $set: { visible_at: "2026-12-26T10:11:00.000Z", read: false } },
      );
    });

    it("completes a live reminder and resolves all notices for that occurrence", async () => {
      const { db, inbox, content } = makeDb();
      const dueMs = dueDate.getTime();
      inbox.findOne.mockResolvedValue({
        _id: "r1",
        resolved: false,
        source: {
          module_type: "reminder",
          document_id: String(reminderId),
          event: `due_${dueMs}`,
          event_date: "2026-12-26",
        },
      });
      content.findOne.mockResolvedValue(makeReminderDoc());

      expect(await actOnNotice(db, now, "complete", "r1", "UTC")).toBe(true);

      expect(content.updateOne).toHaveBeenCalledWith(
        {
          _id: reminderId,
          module_type: "reminder",
          "payload.notify": true,
          "payload.completed_at": null,
          "payload.due_at": dueDate.toISOString(),
          updated_at: "2026-12-26T09:00:00.000Z",
        },
        {
          $set: {
            payload: expect.objectContaining({
              completed_at: now.toISOString(),
            }),
            updated_at: now.toISOString(),
          },
        },
      );
      expect(inbox.updateMany).toHaveBeenCalledWith(
        {
          "source.module_type": "reminder",
          "source.document_id": String(reminderId),
          "source.event": { $regex: `^due_${dueMs}(_|$)` },
        },
        { $set: { read: true, resolved: true } },
      );
    });

    it("snoozes a live reminder by 10 minutes from now and resolves old notices", async () => {
      const { db, inbox, content } = makeDb();
      const dueMs = dueDate.getTime();
      inbox.findOne.mockResolvedValue({
        _id: "r1",
        resolved: false,
        source: {
          module_type: "reminder",
          document_id: String(reminderId),
          event: `due_${dueMs}`,
          event_date: "2026-12-26",
        },
      });
      content.findOne.mockResolvedValue(makeReminderDoc());

      expect(await actOnNotice(db, now, "snooze", "r1", "UTC")).toBe(true);

      expect(content.updateOne).toHaveBeenCalledWith(
        expect.objectContaining({ _id: reminderId }),
        {
          $set: {
            payload: expect.objectContaining({
              original_due_at: dueDate.toISOString(),
              due_at: "2026-12-26T10:11:00.000Z",
            }),
            updated_at: now.toISOString(),
          },
        },
      );
      expect(inbox.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          "source.document_id": String(reminderId),
        }),
        { $set: { read: true, resolved: true } },
      );
    });

    it("returns false for complete on resolved notices, non-reminders, or concurrent reminder edits", async () => {
      const { db, inbox, content } = makeDb();
      const dueMs = dueDate.getTime();

      inbox.findOne.mockResolvedValueOnce({
        _id: "r-resolved",
        resolved: true,
        source: {
          module_type: "reminder",
          document_id: String(reminderId),
          event: `due_${dueMs}`,
          event_date: "2026-12-26",
        },
      });
      expect(await actOnNotice(db, now, "complete", "r-resolved", "UTC")).toBe(
        false,
      );

      inbox.findOne.mockResolvedValueOnce({
        _id: "non-reminder",
        source: {
          module_type: "recurring_expense",
          document_id: "doc-1",
          event: "renewal",
          event_date: "2026-12-26",
        },
      });
      expect(
        await actOnNotice(db, now, "complete", "non-reminder", "UTC"),
      ).toBe(false);

      inbox.findOne.mockResolvedValueOnce({
        _id: "r-conflict",
        resolved: false,
        source: {
          module_type: "reminder",
          document_id: String(reminderId),
          event: `due_${dueMs}`,
          event_date: "2026-12-26",
        },
      });
      content.findOne.mockResolvedValueOnce(makeReminderDoc());
      content.updateOne.mockResolvedValueOnce({ matchedCount: 0 });
      expect(await actOnNotice(db, now, "complete", "r-conflict", "UTC")).toBe(
        false,
      );
      expect(inbox.updateMany).not.toHaveBeenCalled();
    });
  });
});
