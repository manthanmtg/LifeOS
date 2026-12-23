// @vitest-environment node
import { it, expect, vi } from "vitest";
import { defaults, nextBackup, scheduleSchema } from "../schedule";
import { prepareRestore } from "../prepare";
import {
  sendTelegramDocument,
  TELEGRAM_DOCUMENT_LIMIT,
} from "@/lib/notifications/adapters/telegram";

it("schedules in local time and skips the slot already claimed", () => {
  const schedule = { ...defaults, timezone: "Asia/Kolkata" };
  expect(
    nextBackup(schedule, new Date("2026-12-26T20:29Z")).toISOString(),
  ).toBe("2026-12-26T20:30:00.000Z");
  expect(
    nextBackup(schedule, new Date("2026-12-26T20:30Z")).toISOString(),
  ).toBe("2027-01-02T20:30:00.000Z");
});
it("clamps monthly dates and handles a missing wall time", () => {
  expect(
    nextBackup(
      { ...defaults, frequency: "monthly", day: 31 },
      new Date("2028-02-01"),
    ).toISOString(),
  ).toBe("2028-02-29T02:00:00.000Z");
  expect(
    nextBackup(
      { ...defaults, frequency: "daily", timezone: "America/New_York" },
      new Date("2026-03-08T06:00Z"),
    ).toISOString(),
  ).toBe("2026-03-08T07:00:00.000Z");
});
it("rejects invalid schedules, oversized collections and duplicate system IDs", () => {
  for (const patch of [
    { time: "24:00" },
    { timezone: "bad/zone" },
    { weekday: 7 },
    { day: 0 },
    { chat_id: "unexpected" },
  ])
    expect(scheduleSchema.safeParse({ ...defaults, ...patch }).success).toBe(
      false,
    );
  expect(
    prepareRestore({ data: { metrics: Array(50001).fill({}) } }),
  ).toMatchObject({ status: 400 });
  expect(prepareRestore({ data: { system: [{}, {}] } })).toMatchObject({
    status: 400,
  });
});
it("blocks oversized Telegram uploads before calling fetch", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("unexpected"));
  try {
    await expect(
      sendTelegramDocument(
        { chatId: "1", botToken: "test" },
        { size: TELEGRAM_DOCUMENT_LIMIT + 1 } as Blob,
        "test.gz",
        "",
        true,
      ),
    ).rejects.toMatchObject({ code: "file_too_large" });
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    fetch.mockRestore();
  }
});
