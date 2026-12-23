import { z } from "zod";
import {
  categories,
  currencies,
  PolicySchema,
  stages,
} from "@/lib/insurance/model";
import { licExamples } from "@/lib/insurance/terms";
import { sourceCatalog } from "@/lib/notifications/catalog";
import type { CliActionDescriptor, CliFilterDescriptor } from "./types";

const statuses = [
  "Active",
  "Upcoming",
  "Expired",
  "Matured",
  "Archived",
] as const;
const phases = ["Paying", "Waiting", "Income", ...statuses.slice(1)] as const;
export const insuranceFilters: CliFilterDescriptor[] = [
  {
    name: "phase",
    type: "enum",
    values: [...phases],
    description: "Life policy phase on the selected day",
  },
  {
    name: "search",
    type: "string",
    description: "Policy name, number, insurer, holder, insured or nominee",
  },
  {
    name: "category",
    type: "enum",
    values: [...categories],
    description: "Policy category",
  },
  {
    name: "status",
    type: "enum",
    values: [...statuses],
    description: "Policy status on the selected day",
  },
  {
    name: "currency",
    type: "enum",
    values: [...currencies],
    description: "Policy currency",
  },
  {
    name: "notify",
    type: "enum",
    values: ["true", "false"],
    description: "Reminders opted in",
  },
  {
    name: "asOf",
    type: "date",
    description: "Calendar date for policy status (YYYY-MM-DD)",
  },
];
const scope = {
  currency: z.enum(currencies).optional(),
  asOf: z.iso.date().optional(),
};
export const listInput = z.strictObject({
  ...scope,
  phase: z.enum(phases).optional(),
  search: z.string().optional(),
  category: z.enum(categories).optional(),
  status: z.enum(statuses).optional(),
  notify: z.enum(["true", "false"]).optional(),
});
const page = {
  limit: z.int().min(1).max(100).optional(),
  cursor: z.string().min(1).optional(),
};
const range = { from: z.iso.date().optional(), to: z.iso.date().optional() };
const index = z
  .int()
  .nonnegative()
  .describe(
    "Zero-based index from the policy or report, paired with its version",
  );
const payment = PolicySchema.shape.payments.unwrap().element.strict();
const claim = PolicySchema.shape.claims.unwrap().element.strict();
const indexed = z.strictObject({ index });
const empty = z.strictObject({});
export const insuranceInputs = {
  timeline: z.strictObject({ asOf: scope.asOf }),
  summary: z.strictObject(scope),
  schedule: z.strictObject({
    ...scope,
    ...page,
    ...range,
    kind: z
      .enum([
        "Premium",
        "Maturity",
        "Expiry",
        "Follow-up",
        "Waiting",
        "Income",
        "Money-back",
      ])
      .optional(),
  }),
  payments: z.strictObject({ ...page, ...range, currency: scope.currency }),
  claims: z.strictObject({
    ...page,
    ...range,
    currency: scope.currency,
    status: z.enum([...stages, "Open", "Closed"]).optional(),
  }),
  nominees: z.strictObject({ ...page, search: z.string().optional() }),
  destinations: z.strictObject({
    event: z.enum(sourceCatalog.insurance_policy.events).default("premium"),
  }),
  "record-payment": payment.partial(),
  "update-payment": payment.partial().extend({ index }),
  "delete-payment": indexed,
  "add-claim": claim.partial({ date: true, status: true }),
  "update-claim": claim.partial().extend({ index }),
  "delete-claim": indexed,
  "set-nominees": z.strictObject({
    nominees: PolicySchema.shape.nominees.unwrap(),
  }),
  archive: empty,
  restore: empty,
};
type Action = keyof typeof insuranceInputs;
function action(
  name: Action,
  title: string,
  flags: string,
  mode: "read" | "write",
  tableColumns?: string[],
): CliActionDescriptor {
  const write = mode === "write";
  const target = write ? " <ID> --version <VERSION>" : "";
  const destructive = name.startsWith("delete-");
  return {
    name,
    verb: "run",
    mode,
    method: "POST",
    state: "available",
    outputKind: tableColumns ? "list" : write ? "record" : "value",
    tableColumns,
    ...(write ? { requiresId: true, requiresVersion: true } : {}),
    ...(destructive ? { requiresConfirmation: true } : {}),
    inputSchema: z.toJSONSchema(insuranceInputs[name], { io: "input" }),
    examples: [
      {
        title,
        command: `lifeos run insurance ${name}${target} ${flags}`.trim(),
      },
    ],
  };
}
export const insuranceActions = [
  {
    ...action(
      "timeline",
      "Review the paying term, waiting years and projected benefits",
      "<ID>",
      "read",
    ),
    requiresId: true,
  },
  action(
    "summary",
    "Coverage, recurring premiums and claim totals by currency",
    "",
    "read",
  ),
  action(
    "schedule",
    "Key dates, including overdue payments and claim follow-ups",
    "--kind Premium",
    "read",
    ["date", "kind", "policy", "currency", "amount", "overdue", "id"],
  ),
  action("payments", "Latest payments first", "", "read", [
    "paid",
    "policy",
    "due",
    "amount",
    "currency",
    "reference",
    "index",
    "id",
  ]),
  action("claims", "Open claims first", "--status Open", "read", [
    "policy",
    "title",
    "status",
    "amount",
    "received",
    "currency",
    "followUp",
    "index",
    "id",
  ]),
  action("nominees", "Nominee directory", "", "read", [
    "name",
    "relation",
    "share",
    "policy",
    "id",
  ]),
  action(
    "destinations",
    "Check permitted reminder channels",
    "--event claim_follow_up",
    "read",
  ),
  action(
    "record-payment",
    "Log the next premium using the scheduled amount",
    "--reference receipt-42",
    "write",
  ),
  action(
    "update-payment",
    "Correct a payment",
    "--index 0 --amount 1250",
    "write",
  ),
  action("delete-payment", "Remove a payment", "--index 0 --yes", "write"),
  action(
    "add-claim",
    "Log a submitted claim",
    '--title "Repair" --amount 800',
    "write",
  ),
  action(
    "update-claim",
    "Record a settlement",
    "--index 0 --status Settled --received 800",
    "write",
  ),
  action("delete-claim", "Remove a claim", "--index 0 --yes", "write"),
  action(
    "set-nominees",
    "Replace the full allocation, or clear with an empty array",
    "--input nominees.json",
    "write",
  ),
  action(
    "archive",
    "Pause reminders and remove from active totals",
    "",
    "write",
  ),
  action("restore", "Restore an archived policy", "", "write"),
];

export const insuranceWriteFields = {
  ...PolicySchema.shape,
  licPlan: z
    .enum(licExamples.map((example) => example.id))
    .optional()
    .describe(
      "Optional LIC timing example. Do not combine with explicit term fields.",
    ),
};
