import { withModuleAnalytics } from "@/lib/metrics/server";
import { isDeepStrictEqual } from "node:util";
import { MongoServerError, ObjectId } from "mongodb";
import { z } from "zod";
import { ApiError, ApiNotFound, ApiSuccess } from "@/lib/api-response";
import { getDb } from "@/lib/mongodb";
import type { ContentDocument } from "@/lib/types";
import {
  BorrowerIdSchema,
  BorrowerNameSchema,
  type Borrower,
  LENDING_TYPE,
  LoanInputSchema,
  type LendingLoan,
} from "@/modules/lending/model";

const contactDetail = z
  .string()
  .trim()
  .min(1)
  .max(320)
  .optional()
  .catch(undefined);
const ContactSchema = z.object({
  name: BorrowerNameSchema,
  email: contactDetail,
  phone: contactDetail,
  company: contactDetail,
});

function borrowerOptions(docs: ContentDocument[]): Borrower[] {
  const names = new Map<string, number>();
  const contacts = docs.flatMap(({ _id, payload }) => {
    const parsed = ContactSchema.safeParse(payload);
    if (!parsed.success || !_id) return [];
    const key = parsed.data.name.toLowerCase();
    names.set(key, (names.get(key) ?? 0) + 1);
    return [{ _id: _id.toHexString(), ...parsed.data }];
  });

  const labels = new Map<string, number>();
  const options = contacts.map(({ _id, name, email, phone, company }) => {
    const details = [email, phone, company].filter(Boolean).join(" · ");
    const label =
      names.get(name.toLowerCase()) === 1
        ? name
        : `${name} · ${details || _id.slice(-8)}`;
    const key = label.toLowerCase();
    labels.set(key, (labels.get(key) ?? 0) + 1);
    return { _id, name, label };
  });

  return options.map((option) =>
    labels.get(option.label.toLowerCase()) === 1
      ? option
      : { ...option, label: `${option.label} · ${option._id.slice(-8)}` },
  );
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const personId = params.get("person");
  const person =
    personId === null ? null : BorrowerIdSchema.safeParse(personId);
  if (person && !person.success) return ApiError("Invalid borrower ID.", 400);

  try {
    const db = await getDb();
    const loans = db.collection<ContentDocument<LendingLoan>>("content");
    const people = db.collection<ContentDocument>("content");
    const [records, borrowers] = await Promise.all([
      params.get("borrowersOnly") === "1"
        ? []
        : loans
            .find({
              module_type: LENDING_TYPE,
              ...(person && { "payload.borrower_id": person.data }),
            })
            .sort({ "payload.lent_on": -1, created_at: -1 })
            .toArray(),
      person
        ? []
        : people
            .find(
              { module_type: "person" },
              {
                projection: {
                  "payload.name": 1,
                  "payload.email": 1,
                  "payload.phone": 1,
                  "payload.company": 1,
                },
              },
            )
            .sort({ "payload.name": 1 })
            .toArray(),
    ]);
    return ApiSuccess({
      loans: records.map(({ _id, payload }) => ({ _id, payload })),
      borrowers: borrowerOptions(borrowers),
    });
  } catch (error) {
    console.error("GET /api/lending failed:", error);
    return ApiError("Unable to load lending records.");
  }
}

async function handlePost(request: Request) {
  const input = LoanInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) {
    return ApiError(input.error.issues[0].message, 400);
  }

  const { id, ...fields } = input.data;
  const _id = new ObjectId(id);

  try {
    const db = await getDb();
    const loans = db.collection<ContentDocument<LendingLoan>>("content");
    const filter = { _id, module_type: LENDING_TYPE };

    function existingResponse(existing: ContentDocument<LendingLoan> | null) {
      const saved =
        existing && LoanInputSchema.safeParse({ ...existing.payload, id });
      if (
        !existing ||
        !saved?.success ||
        !isDeepStrictEqual(saved.data, input.data)
      ) {
        return ApiError(
          "This loan was already recorded with different details.",
          409,
        );
      }
      return ApiSuccess({ _id, payload: existing.payload });
    }

    const existing = await loans.findOne(filter);
    if (existing) return existingResponse(existing);

    const borrower = await db
      .collection<ContentDocument>("content")
      .findOne(
        { _id: new ObjectId(fields.borrower_id), module_type: "person" },
        { projection: { "payload.name": 1 } },
      );
    if (!borrower) return ApiNotFound("This borrower is no longer in People.");

    const contact = ContactSchema.safeParse(borrower.payload);
    if (!contact.success)
      return ApiError("Add a valid name to this contact in People first.", 400);

    const payload: LendingLoan = {
      ...fields,
      borrower_name: contact.data.name,
      repayments: [],
    };
    const now = new Date().toISOString();

    try {
      await loans.insertOne({
        _id,
        module_type: LENDING_TYPE,
        is_public: false,
        created_at: now,
        updated_at: now,
        payload,
      });
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000)
        throw error;
      return existingResponse(await loans.findOne(filter));
    }

    return ApiSuccess({ _id, payload }, 201);
  } catch (error) {
    console.error("POST /api/lending failed:", error);
    return ApiError("Unable to record this loan.");
  }
}

export const POST = withModuleAnalytics("lending", "create", handlePost);
