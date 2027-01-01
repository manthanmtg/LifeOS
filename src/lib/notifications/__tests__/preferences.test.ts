import { describe, expect, it } from "vitest";

import { DEFAULT_RECURRING_NOTIFICATION_OFFSETS } from "../contracts";
import { normalizeNotificationOffsetsDays } from "../preferences";

describe("notification preference helpers", () => {
  it("returns sorted unique integer offsets in range", () => {
    expect(
      normalizeNotificationOffsetsDays([7, 1, 1, 0, 366, -1, 2.5, 3]),
    ).toEqual([0, 1, 3, 7]);
  });

  it("uses the provided fallback when offsets are missing", () => {
    expect(normalizeNotificationOffsetsDays(undefined, [2, 1])).toEqual([1, 2]);
  });

  it("falls back to the shared default when no valid offset remains", () => {
    expect(normalizeNotificationOffsetsDays(["soon"], [])).toEqual(
      DEFAULT_RECURRING_NOTIFICATION_OFFSETS,
    );
  });

  it("keeps both inclusive range boundaries", () => {
    expect(normalizeNotificationOffsetsDays([365, 0, 366, -1])).toEqual([
      0, 365,
    ]);
  });

  it("limits the sorted result to the ten earliest offsets", () => {
    expect(
      normalizeNotificationOffsetsDays([
        12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0,
      ]),
    ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("rejects numeric strings and non-finite numbers", () => {
    expect(normalizeNotificationOffsetsDays(["2", NaN, Infinity, 4])).toEqual([
      4,
    ]);
  });

  it("uses the shared default for an empty explicit list", () => {
    expect(normalizeNotificationOffsetsDays([], [2])).toEqual(
      DEFAULT_RECURRING_NOTIFICATION_OFFSETS,
    );
  });

  it("does not mutate the supplied offsets or fallback", () => {
    const offsets = [3, 1, 3];
    const fallback = [5, 2];
    normalizeNotificationOffsetsDays(offsets, fallback);
    normalizeNotificationOffsetsDays(null, fallback);
    expect(offsets).toEqual([3, 1, 3]);
    expect(fallback).toEqual([5, 2]);
  });
});
