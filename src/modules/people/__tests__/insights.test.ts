import { describe, expect, it } from "vitest";
import {
  filterPeople,
  getBirthdayDisplay,
  getBirthdayDetails,
  getPeopleCounts,
  getPeopleSummary,
} from "../insights";
import type { Person } from "../types";

const people: Person[] = [
  {
    _id: "1",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    payload: {
      name: "Alex Rivera",
      relationship: "friend",
      company: "Northwind",
      birthday: "1992-04-25",
      interests: ["climbing"],
      tags: ["gym"],
      social_links: [],
      interactions: [{ date: "2026-04-15", type: "message" }],
      last_contacted: "2026-04-15",
      is_favorite: true,
      documents: [],
    },
  },
  {
    _id: "2",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    payload: {
      name: "Morgan Lee",
      relationship: "colleague",
      company: "Orbit",
      birthday: "1990-07-20",
      interests: ["design"],
      tags: ["work"],
      social_links: [],
      interactions: [{ date: "2025-12-01", type: "email" }],
      last_contacted: "2025-12-01",
      is_favorite: false,
      documents: [],
    },
  },
  {
    _id: "3",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    payload: {
      name: "Jamie Stone",
      relationship: "family",
      birthday: "1988-04-20",
      interests: ["travel"],
      tags: ["family"],
      social_links: [],
      interactions: [],
      is_favorite: false,
      documents: [],
    },
  },
];

describe("people insights", () => {
  const now = new Date("2026-04-20T00:00:00.000Z");

  it("summarizes contact health and birthdays", () => {
    const summary = getPeopleSummary(people, now);

    expect(summary.total).toBe(3);
    expect(summary.favorites).toBe(1);
    expect(summary.staleCount).toBe(1);
    expect(summary.upcomingBirthdaysCount).toBe(2);
    expect(summary.nextBirthday?.name).toBe("Jamie Stone");
    expect(summary.recentlyContactedCount).toBe(1);
  });

  it("keeps unlogged and recent contacts out of catch up", () => {
    const contacts = [people[0], people[2]];
    expect(getPeopleSummary(contacts, now).stalestPerson).toBeNull();
    expect(
      filterPeople(
        people,
        { searchQuery: "", activeBucket: "stale", relationshipFilter: "all" },
        now,
      ),
    ).toEqual([people[1]]);
  });

  it("shows birthdays in date order even when a favorite comes later", () => {
    expect(
      filterPeople(
        people,
        {
          searchQuery: "",
          activeBucket: "upcoming",
          relationshipFilter: "all",
        },
        now,
      ),
    ).toEqual([people[2], people[0]]);
  });

  it("filters by upcoming birthdays and search text", () => {
    const result = filterPeople(
      people,
      {
        searchQuery: "gym",
        activeBucket: "upcoming",
        relationshipFilter: "all",
      },
      now,
    );

    expect(result).toHaveLength(1);
    expect(result[0].payload.name).toBe("Alex Rivera");
  });

  it("builds filter counts from the same summary rules", () => {
    expect(getPeopleCounts(people, now)).toEqual({
      all: 3,
      favorites: 1,
      stale: 1,
      upcoming: 2,
    });
  });

  it("calculates the next birthday window", () => {
    const details = getBirthdayDetails("1992-04-25", now);

    expect(details?.daysUntil).toBe(5);
    expect(details?.isUpcoming).toBe(true);
  });

  it("uses March 1 for February 29 birthdays in non-leap years", () => {
    const details = getBirthdayDetails(
      "2000-02-29",
      new Date("2025-02-28T00:00:00.000Z"),
    );

    expect(details?.nextBirthday).toBe(
      new Date("2025-03-01T00:00:00").toISOString(),
    );
    expect(details?.daysUntil).toBe(1);
  });

  it("formats birthday labels with the current age", () => {
    expect(getBirthdayDisplay("1992-04-25", now)).toEqual({
      formatted: "25 April",
      age: 33,
    });
  });
});
