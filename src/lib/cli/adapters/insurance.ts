import {
  documentHandlers,
  removePolicyFiles,
} from "@/lib/insurance/document-store";
import { z } from "zod";
import { calendar } from "@/lib/dashboard/period";
import {
  annualCost,
  timeline,
  milestones,
  nextDue,
  openClaim,
  PolicySchema,
  state,
  type Policy,
} from "@/lib/insurance/model";
import { licExamples } from "@/lib/insurance/terms";
import { moduleDestinations } from "@/lib/notifications/destinations";
import type { SystemConfig } from "@/lib/types";
import { CliErrors, zodDetails } from "../errors";
import {
  insuranceInputs as inputs,
  insuranceFilters,
  insuranceWriteFields,
  listInput,
} from "../insurance-actions";
import {
  decodeCursor,
  encodeCursor,
  filterFingerprint,
  parseLimit,
  projectRecord,
  recordVersion,
  subdocumentVersion,
  versionFormatValid,
  type ContentRecord,
} from "../version";
import {
  casUpdateRecord,
  createContentAdapter,
  loadTypedRecord,
  matchesSearchFields,
  paginateFilteredRecords,
  parseDeclaredFilters,
  type ContentActionContext as Context,
} from "./content";

const contentType = "insurance_policy";
const policy = PolicySchema.strict();
function validate<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success)
    throw CliErrors.validationFailed(
      "Invalid insurance input.",
      zodDetails(result.error),
    );
  return result.data;
}
function workspace(ctx: Context) {
  return ctx.db.collection<SystemConfig>("system").findOne({ _id: "global" });
}
async function today(ctx: Context) {
  const system = await workspace(ctx);
  return calendar(system?.notificationSettings?.timezone ?? "UTC")(new Date());
}
async function records(ctx: Context) {
  return ctx.id
    ? [await loadTypedRecord(ctx.db, contentType, ctx.id)]
    : ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: contentType })
        .toArray();
}
function checkDates(p: Policy, day: string) {
  if (
    p.payments.some((v) => v.paid > day) ||
    p.claims.some((c) => c.date > day)
  )
    throw CliErrors.invalidInput(
      "Payment and claim submission dates cannot be in the future.",
    );
}

// Validate the patch but merge only supplied keys. Zod defaults belong to new entries.
function change<T extends Record<string, unknown>>(
  schema: z.ZodType<T>,
  edit: (p: Policy, input: T, day: string) => unknown,
) {
  return async (ctx: Context) => {
    const version = ctx.body?.version;
    if (!versionFormatValid(version))
      throw CliErrors.invalidInput("Supply the observed policy version.");
    const record = await loadTypedRecord(ctx.db, contentType, ctx.id);
    if (recordVersion(record) !== version)
      throw CliErrors.conflict(
        "Policy changed. Reload the policy and check entry indexes before retrying.",
      );
    const raw = ctx.body?.input ?? {};
    validate(schema, raw);
    const p = record.payload as Policy;
    const day = await today(ctx);
    const updated = validate(policy, edit(p, raw as T, day));
    if (
      updated.currency !== p.currency &&
      (p.payments.length || p.claims.length)
    )
      throw CliErrors.invalidInput(
        "Currency is locked while payments or claims exist.",
      );
    checkDates(updated, day);
    return {
      data: await casUpdateRecord(ctx.db, record, version, {
        payload: updated,
        is_public: false,
      }),
    };
  };
}
function replaceEntry<T>(
  entries: T[],
  input: { index: number },
  remove = false,
) {
  const { index, ...fields } = input;
  if (index >= entries.length)
    throw CliErrors.invalidInput(
      "Entry index is out of range. List the entries again.",
    );
  if (remove) return entries.filter((_, i) => i !== index);
  if (!Object.keys(fields).length)
    throw CliErrors.invalidInput("Supply at least one field to change.");
  return entries.map((v, i) => (i === index ? { ...v, ...fields } : v));
}
const cents = (value: number) => Math.round(value * 100);
const total = (values: number[]) =>
  values.reduce((sum, n) => sum + cents(n), 0) / 100;
async function summary(ctx: Context) {
  const input = validate(inputs.summary, ctx.body?.input ?? {});
  const day = input.asOf ?? (await today(ctx));
  const policies = (await records(ctx))
    .map((r) => r.payload as Policy)
    .filter((p) => !input.currency || p.currency === input.currency);
  const currencies = [...new Set(policies.map((p) => p.currency))]
    .sort()
    .map((currency) => {
      const group = policies.filter((p) => p.currency === currency);
      const active = group.filter((p) => state(p, day) === "Active");
      const claims = group.flatMap((p) => p.claims);
      return {
        currency,
        active: active.length,
        cover: total(active.map((p) => p.cover)),
        annualPremium: total(active.map((p) => annualCost(p, day))),
        paid: total(group.flatMap((p) => p.payments.map((v) => v.amount))),
        claimed: total(claims.map((c) => c.amount)),
        received: total(claims.map((c) => c.received)),
      };
    });
  return {
    data: {
      asOf: day,
      policies: policies.length,
      active: policies.filter((p) => state(p, day) === "Active").length,
      openClaims: policies.flatMap((p) => p.claims).filter(openClaim).length,
      overdue: policies
        .flatMap((p) => milestones(p, day))
        .filter((e) => e.date < day).length,
      currencies,
    },
  };
}

type Report = "schedule" | "claims" | "payments" | "nominees";
type Row = {
  id: string;
  version: string;
  index?: number;
  kind?: string;
  [key: string]: unknown;
};
function report(name: Report) {
  return async (ctx: Context) => {
    const {
      limit = 50,
      cursor,
      ...filter
    } = validate<z.output<(typeof inputs)[Report]>>(
      inputs[name],
      ctx.body?.input ?? {},
    );
    const from = "from" in filter ? filter.from : undefined;
    const to = "to" in filter ? filter.to : undefined;
    if (from && to && from > to)
      throw CliErrors.invalidInput(
        "The end date cannot precede the start date.",
      );
    const within = (date: string) =>
      (!from || date >= from) && (!to || date <= to);
    const day =
      "asOf" in filter && filter.asOf
        ? filter.asOf
        : name === "schedule"
          ? await today(ctx)
          : "";
    const resource = "insurance." + name;
    const fingerprint = subdocumentVersion({ filter, id: ctx.id, day });
    const after = cursor ? decodeCursor(cursor, resource, fingerprint).k : null;
    const rows: { key: string; row: Row }[] = [];
    for (const record of await records(ctx)) {
      const p = record.payload as Policy;
      if (
        "currency" in filter &&
        filter.currency &&
        p.currency !== filter.currency
      )
        continue;
      const base = {
        id: String(record._id),
        version: recordVersion(record),
        policy: p.name,
        currency: p.currency,
      };
      if (name === "schedule") {
        for (const e of milestones(p, day)) {
          if (
            !within(e.date) ||
            ("kind" in filter && filter.kind && filter.kind !== e.kind)
          )
            continue;
          const claim = e.index === undefined ? undefined : p.claims[e.index];
          rows.push({
            key: e.date,
            row: {
              ...base,
              ...e,
              overdue: e.date < day,
              amount:
                e.kind === "Premium"
                  ? p.premium
                  : e.kind === "Maturity"
                    ? p.benefit
                    : e.kind === "Income" || e.kind === "Money-back"
                      ? p.payoutAmount
                      : claim?.amount,
              title: claim?.title,
            },
          });
        }
      } else if (name === "payments") {
        p.payments.forEach((v, index) => {
          if (within(v.paid))
            rows.push({ key: v.paid, row: { ...base, index, ...v } });
        });
      } else if (name === "claims") {
        p.claims.forEach((c, index) => {
          const status = "status" in filter ? filter.status : undefined;
          const open = openClaim(c);
          if (
            !within(c.date) ||
            (status &&
              status !== c.status &&
              status !== (open ? "Open" : "Closed"))
          )
            return;
          rows.push({
            key: Number(open) + c.date,
            row: { ...base, index, ...c, open },
          });
        });
      } else {
        p.nominees.forEach((n, index) => {
          if (
            matchesSearchFields(
              [n.name, n.relation, p.name],
              "search" in filter ? filter.search : undefined,
            )
          )
            rows.push({ key: n.name, row: { ...base, index, ...n } });
        });
      }
    }
    const order = name === "payments" || name === "claims" ? -1 : 1;
    rows.sort(
      (a, b) =>
        order * a.key.localeCompare(b.key) || a.row.id.localeCompare(b.row.id),
    );
    // Bind a cursor to the last nested entry and its observed policy version.
    const key = ({ row: { id, version, index, kind } }: { row: Row }) =>
      subdocumentVersion([id, version, index, kind]).slice(3, 27);
    const start = after ? rows.findIndex((r) => key(r) === after) + 1 : 0;
    if (after && !start)
      throw CliErrors.invalidInput(
        "The report changed. Restart without a cursor.",
      );
    const page = rows.slice(start, start + limit);
    return {
      data: page.map((r) => r.row),
      nextCursor:
        start + limit < rows.length
          ? encodeCursor({
              v: 1,
              r: resource,
              k: key(page[page.length - 1]),
              f: fingerprint,
            })
          : null,
    };
  };
}

function expandExample(
  input: Record<string, unknown>,
): Record<string, unknown> {
  const { licPlan, ...fields } = input;
  if (licPlan === undefined) return fields;
  const example = licExamples.find((x) => x.id === licPlan);
  if (!example)
    throw CliErrors.invalidInput(
      "Unknown LIC example. Run lifeos describe insurance create.",
    );
  if (
    ["termType", "payingYears", "waitingYears", "payoutEvery"].some(
      (key) => key in fields,
    )
  )
    throw CliErrors.invalidInput(
      "Choose an LIC example or enter custom terms.",
    );
  const { termType, payingYears, waitingYears, payoutEvery } = example;
  return { ...fields, termType, payingYears, waitingYears, payoutEvery };
}
export function createInsuranceAdapter() {
  const crud = createContentAdapter({ resource: "insurance", contentType });
  return {
    ...crud,
    ...documentHandlers(),
    async delete(ctx: Context) {
      const record = await loadTypedRecord(ctx.db, contentType, ctx.id);
      if (recordVersion(record) !== ctx.body?.version)
        throw CliErrors.conflict("Reload the policy before deleting.");
      const result = await crud.delete(ctx);
      await removePolicyFiles(ctx.db, record.payload);
      return result;
    },
    async create(ctx: Context) {
      const input = expandExample(ctx.body?.input ?? {});
      if (
        input.termType &&
        input.termType !== "Manual" &&
        ["maturity", "payUntil", "firstDue"].some((key) => input[key])
      )
        throw CliErrors.invalidInput(
          "Use manual dates or a year-based schedule.",
        );
      if ("documents" in input || "documentCategories" in input)
        throw CliErrors.invalidInput("Use the insurance document actions.");
      const p = validate(policy, input);
      if (p.claims.length || p.payments.length) checkDates(p, await today(ctx));
      return crud.create({ ...ctx, body: { input: p } });
    },
    update: change(z.strictObject(insuranceWriteFields).partial(), (p, raw) => {
      const patch = expandExample(raw);
      if (!Object.keys(patch).length)
        throw CliErrors.invalidInput("Provide at least one field to update.");
      if (patch.termType === "Manual")
        return {
          ...p,
          payingYears: 0,
          waitingYears: 0,
          priorPayments: 0,
          payoutAmount: 0,
          payoutEvery: 0,
          ...patch,
        };
      const mode = patch.termType ?? p.termType;
      if (
        mode &&
        mode !== "Manual" &&
        ["maturity", "payUntil", "firstDue"].some((key) => key in patch)
      )
        throw CliErrors.invalidInput(
          "Change paying years, waiting years or prior instalments to adjust calculated dates.",
        );
      return { ...p, ...patch };
    }),
    async list(ctx: Context) {
      const filters = parseDeclaredFilters(
        ctx.query,
        insuranceFilters.map((f) => f.name),
      );
      const f = validate(listInput, filters);
      const day = f.asOf ?? (await today(ctx));
      const fingerprint = filterFingerprint({ ...filters, asOf: day });
      const anchor = ctx.query.get("cursor");
      const cursor = anchor
        ? decodeCursor(anchor, "insurance", fingerprint)
        : undefined;
      const limit = parseLimit(ctx.query.get("limit"));
      const items = (await records(ctx)).filter((record) => {
        const p = record.payload as Policy;
        return (
          (!f.phase || timeline(p, day)?.phase === f.phase) &&
          (!f.category || f.category === p.category) &&
          (!f.currency || f.currency === p.currency) &&
          (!f.status || f.status === state(p, day)) &&
          (!f.notify || f.notify === String(p.notify)) &&
          matchesSearchFields(
            [
              p.name,
              p.insurer,
              p.number,
              p.holder,
              p.insured,
              ...p.nominees.map((n) => n.name),
            ],
            f.search,
          )
        );
      });
      return paginateFilteredRecords(items, {
        resource: "insurance",
        limit,
        cursor,
        fingerprint,
        project(record) {
          const p = record.payload as Policy;
          return {
            ...projectRecord(record),
            status: state(p, day),
            phase: timeline(p, day)?.phase ?? null,
            nextDue: nextDue(p),
            annualPremium: annualCost(p, day),
          };
        },
      });
    },
    async timeline(ctx: Context) {
      const { asOf } = validate(inputs.timeline, ctx.body?.input ?? {});
      const record = await loadTypedRecord(ctx.db, contentType, ctx.id);
      const p = record.payload as Policy;
      const day = asOf ?? (await today(ctx));
      const plan = timeline(p, day);
      if (!plan)
        throw CliErrors.invalidInput(
          "Choose a year-based life policy with termType Maturity or Income.",
        );
      return {
        data: {
          id: String(record._id),
          version: recordVersion(record),
          policy: p.name,
          asOf: day,
          start: p.start,
          frequency: p.frequency,
          premium: p.premium,
          payoutEvery: p.payoutEvery,
          ...plan,
        },
      };
    },
    summary,
    schedule: report("schedule"),
    payments: report("payments"),
    claims: report("claims"),
    nominees: report("nominees"),
    async destinations(ctx: Context) {
      const { event } = validate(inputs.destinations, ctx.body?.input ?? {});
      const system = await workspace(ctx);
      if (!system) throw CliErrors.conflict("Workspace not initialized.");
      return {
        data: {
          event,
          ...(await moduleDestinations(ctx.db, system, contentType, event)),
        },
      };
    },
    archive: change(inputs.archive, (p) => ({ ...p, archived: true })),
    restore: change(inputs.restore, (p) => ({ ...p, archived: false })),
    "set-nominees": change(inputs["set-nominees"], (p, { nominees }) => ({
      ...p,
      nominees,
    })),
    "record-payment": change(inputs["record-payment"], (p, input, day) => {
      const due = input.due ?? nextDue(p);
      if (!due)
        throw CliErrors.invalidInput(
          "No scheduled premium. Provide a due date.",
        );
      return {
        ...p,
        payments: [
          ...p.payments,
          { due, paid: day, amount: p.premium, ...input },
        ],
      };
    }),
    "update-payment": change(inputs["update-payment"], (p, input) => ({
      ...p,
      payments: replaceEntry(p.payments, input),
    })),
    "delete-payment": change(inputs["delete-payment"], (p, input) => ({
      ...p,
      payments: replaceEntry(p.payments, input, true),
    })),
    "add-claim": change(inputs["add-claim"], (p, input, day) => ({
      ...p,
      claims: [...p.claims, { date: day, status: "Submitted", ...input }],
    })),
    "update-claim": change(inputs["update-claim"], (p, input) => ({
      ...p,
      claims: replaceEntry(p.claims, input),
    })),
    "delete-claim": change(inputs["delete-claim"], (p, input) => ({
      ...p,
      claims: replaceEntry(p.claims, input, true),
    })),
  };
}
