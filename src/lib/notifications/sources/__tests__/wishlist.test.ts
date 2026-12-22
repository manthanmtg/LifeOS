import { describe, it, expect, vi } from "vitest";
import type { NotificationSourceContext } from "../../contracts";
import { wishlistNotificationSource as source } from "../wishlist";
function setup(instant: string) {
  const find = vi.fn(() => ({
    toArray: async () => [
      { _id: "123", payload: { title: "Lens", reminder_date: "2026-12-23" } },
    ],
  }));
  const context: NotificationSourceContext = {
    db: {
      collection: () => ({ find, countDocuments: async () => 1 }),
    } as never,
    now: new Date(instant),
    settings: {
      enabled: true,
      timezone: "Asia/Kolkata",
      deliveryHour: 9,
      catchUpHours: 36,
    },
    systemConfig: {
      _id: "global",
      site_title: "Life OS",
      active_theme: "one-dark",
      bio: "",
      moduleRegistry: {},
    },
  };
  return { context, find };
}
describe("wishlist reminders", () => {
  it("queries only wanted wishes in the local catch-up window and links the exact wish", async () => {
    const { context, find } = setup("2026-12-23T03:30:00Z");
    const { candidates } = await source.collectCandidates(context);
    expect(find).toHaveBeenCalledWith(
      {
        module_type: "wishlist_item",
        "payload.status": "wanted",
        "payload.reminder_date": { $gte: "2026-12-21", $lte: "2026-12-23" },
      },
      expect.anything(),
    );
    expect(candidates).toEqual([
      {
        source: {
          module_type: "wishlist_item",
          document_id: "123",
          event: "wish_reminder",
          event_date: "2026-12-23",
        },
        scheduled_date: "2026-12-23",
        offset_days: 0,
        message: {
          title: "Wishlist reminder",
          body: "Lens",
          url: "/admin/wishlist?wish=123",
        },
      },
    ]);
    expect(await source.getActivationSummary(context)).toMatchObject({
      explicit_count: 1,
      inherited_count: 0,
    });
  });
  it("skips reminders if Wishlist is disabled", async () => {
    const { context, find } = setup("2026-12-23T03:30:00Z");
    context.systemConfig.moduleRegistry.wishlist = {
      enabled: false,
      isPublic: false,
    };
    expect((await source.collectCandidates(context)).candidates).toEqual([]);
    expect(find).not.toHaveBeenCalled();
  });
  it.each(["2026-12-23T03:29:00Z", "2026-12-24T15:31:00Z"])(
    "skips outside the configured delivery window at %s",
    async (time) => {
      const { context } = setup(time);
      expect((await source.collectCandidates(context)).candidates).toEqual([]);
    },
  );
});
