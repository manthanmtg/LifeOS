import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { GET, POST } from "../route";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));

const bobId = new ObjectId();
const secondBobId = new ObjectId();
const malformedId = new ObjectId();
const loans = { findOne: vi.fn(), find: vi.fn(), insertOne: vi.fn() };
const people = { findOne: vi.fn(), find: vi.fn() };

function cursor(docs: unknown[]) {
  return { sort: () => ({ toArray: async () => docs }) };
}

describe("Lending borrower selection", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const collections = [loans, people];
    vi.mocked(getDb).mockResolvedValue({
      collection: () => collections.shift(),
    } as unknown as Awaited<ReturnType<typeof getDb>>);
  });

  it("omits malformed contacts and distinguishes borrowers with the same name", async () => {
    loans.find.mockReturnValue(cursor([]));
    people.find.mockReturnValue(
      cursor([
        { _id: bobId, payload: { name: "Bob", email: "one@example.com" } },
        { _id: secondBobId, payload: { name: "Bob", phone: "12345" } },
        { _id: malformedId, payload: {} },
      ]),
    );

    const response = await GET(new Request("http://localhost/api/lending"));
    const { data } = await response.json();
    expect(data.borrowers).toEqual([
      { _id: bobId.toString(), name: "Bob", label: "Bob · one@example.com" },
      { _id: secondBobId.toString(), name: "Bob", label: "Bob · 12345" },
    ]);
  });

  it("refuses to create a loan for a malformed contact in an older backup", async () => {
    loans.findOne.mockResolvedValue(null);
    people.findOne.mockResolvedValue({ _id: malformedId, payload: {} });
    const response = await POST(
      new Request("http://localhost/api/lending", {
        method: "POST",
        body: JSON.stringify({
          id: new ObjectId().toString(),
          borrower_id: malformedId.toString(),
          principal: 10000,
          lent_on: "2026-01-01",
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(loans.insertOne).not.toHaveBeenCalled();
  });
});
