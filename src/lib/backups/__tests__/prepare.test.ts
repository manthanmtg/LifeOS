// @vitest-environment node
import { expect, it } from "vitest";
import { SchemaRegistry } from "@/lib/schemas";
import { prepareRestore } from "../prepare";

const loan = {
  title: "Legacy",
  principal: 1000,
  tenure_months: 12,
  annual_interest_rate: 5,
  monthly_emi: 90,
  start_date: "2024-01-01T00:00:00.000Z",
  processing_fee_percent: 250,
};
const warranty = {
  warranty_key: "11111111-1111-4111-8111-111111111111",
  filename: "doc.txt",
  content_type: "text/plain",
  data: "YWJj",
  size: 3,
  kind: "manual",
};
const legacy = [
  { module_type: "emi_loan", payload: loan },
  {
    module_type: "idea",
    payload: { title: "Long idea", description: "a".repeat(1100) },
  },
  { module_type: "vehicle", payload: { name: "Car", year: 203 } },
];
function restore(module_type: string, payload: unknown) {
  return prepareRestore({
    version: "1.0",
    data: { content: [{ module_type, payload }] },
  });
}

it.each(legacy)(
  "preserves historical $module_type values without relaxing normal writes",
  ({ module_type, payload }) => {
    expect(SchemaRegistry[module_type].safeParse(payload).success).toBe(false);
    expect(restore(module_type, payload)).toMatchObject({
      contentDocs: [{ module_type, payload }],
    });
  },
);

it("omits BSON nulls for absent warranty fields and retains attachment data", () => {
  const payload = {
    ...warranty,
    coverage_id: null,
    service_id: null,
    notes: null,
  };
  const result = restore("warranty_document", payload);
  if (result instanceof Response)
    throw new Error("Unexpected validation failure");
  expect(result.contentDocs?.[0].payload).toEqual(warranty);
  expect(payload.notes).toBeNull();
});

it.each([
  ["emi_loan", { ...loan, processing_fee_percent: -1 }],
  ["emi_loan", { ...loan, principal: 0 }],
  ["idea", { title: "", description: "a".repeat(1100) }],
  ["vehicle", { name: "Car", year: 200.5 }],
  ["vehicle", { name: "Car", year: 9999 }],
  ["warranty_document", { ...warranty, data: null }],
  ["warranty_document", { ...warranty, service_id: "bad", coverage_id: null }],
  [
    "warranty_document",
    {
      ...warranty,
      service_id: warranty.warranty_key,
      coverage_id: warranty.warranty_key,
      notes: null,
    },
  ],
] as const)(
  "still rejects unrelated invalid fields for %s",
  (type, payload) => {
    expect(restore(type, payload)).toMatchObject({ status: 400 });
  },
);
