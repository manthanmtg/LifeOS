import { beforeEach, expect, it, vi } from "vitest";
import { GET, PATCH } from "../route";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import { actOnNotice, inboxPage } from "@/lib/notifications/inbox";
import { getDb } from "@/lib/mongodb";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/notifications/api-auth", () => ({
  requireNotificationAdmin: vi.fn(),
}));
vi.mock("@/lib/notifications/inbox", () => ({
  actOnNotice: vi.fn(),
  inboxPage: vi.fn(),
}));
vi.mock("@/lib/metrics/server", () => ({ recordMutation: vi.fn() }));

const url = "http://localhost/api/notifications/inbox";
const id = "a".repeat(64);
const patch = (body: unknown) =>
  PATCH(new Request(url, { method: "PATCH", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireNotificationAdmin).mockResolvedValue(true);
});

it("requires authentication before reading or mutating notices", async () => {
  vi.mocked(requireNotificationAdmin).mockResolvedValue(false);
  expect((await GET(new Request(url))).status).toBe(401);
  expect((await patch({ action: "read_all" })).status).toBe(401);
  expect(getDb).not.toHaveBeenCalled();
});
it("rejects invalid cursors, actions and time zones before querying", async () => {
  expect((await GET(new Request(url + "?cursor=bad"))).status).toBe(400);
  for (const body of [
    { action: "snooze" },
    { action: "complete", id, zone: "Moon/Base" },
    { action: "read", id: { $ne: "" } },
  ]) {
    expect((await patch(body)).status).toBe(400);
  }
  expect(getDb).not.toHaveBeenCalled();
});
it("passes the device timezone and reports stale actions as conflicts", async () => {
  vi.mocked(actOnNotice).mockResolvedValue(false);
  expect(
    (await patch({ action: "complete", id, zone: "Asia/Kolkata" })).status,
  ).toBe(409);
  expect(actOnNotice).toHaveBeenCalledWith(
    undefined,
    expect.any(Date),
    "complete",
    id,
    "Asia/Kolkata",
  );
});
it("returns unread counts and accepts mark all as read without an ID", async () => {
  vi.mocked(inboxPage).mockResolvedValue({ items: [], unread: 5 });
  const result = await GET(new Request(url + "?view=count"));
  expect((await result.json()).data).toEqual({ items: [], unread: 5 });
  vi.mocked(actOnNotice).mockResolvedValue(true);
  expect((await patch({ action: "read_all" })).status).toBe(200);
});
