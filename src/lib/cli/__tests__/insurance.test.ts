// @vitest-environment node
import { uploadPartBytes as part, maxBytes } from "@/lib/insurance/documents";
import { validateInsuranceBackup } from "@/lib/insurance/backup";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { createInsuranceAdapter } from "../adapters/insurance";
import { MockCollection, mockDb } from "./mongo-mock";

const api = createInsuranceAdapter();
const policy = {
  name: "Family",
  insurer: "Example",
  category: "Health",
  firstDue: "2024-01-31",
  premium: 100.25,
  frequency: "Monthly",
  cover: 50000,
  expiry: "2026-12-31",
  maturity: "2027-01-01",
  notify: true,
};
const asOf = "2024-03-15";
function setup() {
  const db = mockDb({
    system: new MockCollection([{ _id: "global" }]),
  }) as unknown as Db;
  return (
    input: Record<string, unknown> = {},
    record?: { id: string; version: string },
    query = "",
  ) => ({
    db,
    query: new URLSearchParams(query),
    id: record?.id,
    body: { input, version: record?.version },
  });
}
describe("insurance CLI", () => {
  it("tracks payment history, preserving the schedule anchor and existing fields", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    const b = (
      await api["record-payment"](
        ctx({ paid: "2024-01-30", reference: "first" }, a),
      )
    ).data;
    await expect(
      api["record-payment"](ctx({ due: "2024-01-31" }, b)),
    ).rejects.toThrow();
    await expect(api.update(ctx({ currency: "USD" }, b))).rejects.toThrow(
      /locked/,
    );
    const c = (await api["record-payment"](ctx({ paid: "2024-02-27" }, b)))
      .data;
    expect((await api.payments(ctx({}, c))).data).toMatchObject([
      { index: 1, due: "2024-02-29", amount: 100.25 },
      { index: 0, reference: "first" },
    ]);
    const d = (await api["update-payment"](ctx({ index: 0, amount: 90 }, c)))
      .data;
    expect((await api.payments(ctx({ to: "2024-01-30" }))).data).toMatchObject([
      { index: 0, amount: 90, reference: "first" },
    ]);
    expect(
      (await api.schedule(ctx({ asOf, kind: "Premium" }))).data,
    ).toMatchObject([{ date: "2024-03-31", overdue: false }]);
    await expect(api["delete-payment"](ctx({ index: 0 }, c))).rejects.toThrow(
      /changed/,
    );
    await api["delete-payment"](ctx({ index: 0 }, d));
    expect(
      (await api.schedule(ctx({ asOf, kind: "Premium" }))).data,
    ).toMatchObject([{ date: "2024-01-31", overdue: true }]);
  });
  it("tracks claim stages, follow-ups, partial receipts and removal without resetting other fields", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    const b = (
      await api["add-claim"](
        ctx(
          {
            date: "2024-01-02",
            title: "Exam",
            amount: 800,
            received: 10,
            followUp: "2024-02-01",
            notes: "Keep",
          },
          a,
        ),
      )
    ).data;
    const c = (
      await api["update-claim"](ctx({ index: 0, status: "In review" }, b))
    ).data;
    expect((await api.claims(ctx({ status: "Open" }))).data).toMatchObject([
      {
        notes: "Keep",
        received: 10,
        status: "In review",
        version: c.version,
        index: 0,
      },
    ]);
    expect(
      (await api.schedule(ctx({ asOf, kind: "Follow-up" }))).data,
    ).toMatchObject([{ title: "Exam", date: "2024-02-01", overdue: true }]);
    await expect(
      api["update-claim"](ctx({ index: 0, received: 801 }, c)),
    ).rejects.toThrow();
    await expect(api["update-claim"](ctx({ index: 0 }, c))).rejects.toThrow();
    const d = (
      await api["update-claim"](
        ctx({ index: 0, received: 750, status: "Settled" }, c),
      )
    ).data;
    expect((await api.claims(ctx({ status: "Open" }))).data).toEqual([]);
    expect((await api.schedule(ctx({ asOf, kind: "Follow-up" }))).data).toEqual(
      [],
    );
    expect((await api.summary(ctx({ asOf }))).data.currencies[0]).toMatchObject(
      { claimed: 800, received: 750 },
    );
    await api["delete-claim"](ctx({ index: 0 }, d));
    expect((await api.claims(ctx())).data).toEqual([]);
  });
  it("validates allocations, searches nominees and keeps archived policies out of active totals and dates", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    await api.create(
      ctx({ ...policy, currency: "USD", category: "Life", cover: 500 }),
    );
    await expect(
      api["set-nominees"](ctx({ nominees: [{ name: "Jo", share: 90 }] }, a)),
    ).rejects.toThrow();
    const b = (
      await api["set-nominees"](
        ctx(
          {
            nominees: [
              { name: "Jo", share: 60 },
              { name: "Sam", share: 40 },
            ],
          },
          a,
        ),
      )
    ).data;
    expect((await api.nominees(ctx({ search: "JO" }))).data).toMatchObject([
      { name: "Jo", share: 60 },
    ]);
    expect(
      (
        await api.list(
          ctx(
            {},
            undefined,
            "search=jo&status=Active&category=Health&notify=true&currency=INR&asOf=" +
              asOf,
          ),
        )
      ).data,
    ).toMatchObject([{ id: a.id, status: "Active", annualPremium: 1203 }]);
    const c = (await api.archive(ctx({}, b))).data;
    expect((await api.summary(ctx({ asOf }))).data).toMatchObject({
      policies: 2,
      active: 1,
      currencies: [
        { currency: "INR", cover: 0, annualPremium: 0 },
        { currency: "USD", cover: 500 },
      ],
    });
    expect((await api.schedule(ctx({ asOf }, c))).data).toEqual([]);
    const d = (await api.restore(ctx({}, c))).data;
    expect((await api.summary(ctx({ asOf }, d))).data).toMatchObject({
      active: 1,
      overdue: 1,
    });
    await api["set-nominees"](ctx({ nominees: [] }, d));
    expect((await api.nominees(ctx())).data).toEqual([]);
  });
  it("paginates by entry, binds cursors to filters, and rejects changed anchors", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    const first = await api.schedule(ctx({ asOf, limit: 1 }));
    expect(first.data[0].kind).toBe("Premium");
    const cursor = first.nextCursor;
    expect(cursor).toBeTruthy();
    const second = await api.schedule(ctx({ asOf, cursor }));
    expect(second.data.map((e) => e.kind)).toEqual(["Expiry", "Maturity"]);
    expect(second.nextCursor).toBeNull();
    await expect(
      api.schedule(ctx({ asOf, cursor, kind: "Expiry" })),
    ).rejects.toThrow();
    await api.archive(ctx({}, a));
    await expect(api.schedule(ctx({ asOf, cursor }))).rejects.toThrow();
  });
  it("rejects invalid filters, dates, missing schedules, bad indexes and unrecognized fields", async () => {
    const ctx = setup();
    const a = (await api.create(ctx({ ...policy, firstDue: "" }))).data;
    await expect(
      api.list(ctx({}, undefined, "category=Invalid")),
    ).rejects.toThrow();
    await expect(
      api.schedule(ctx({ from: "2026-05-13", to: "2026-01-01" })),
    ).rejects.toThrow();
    await expect(api["record-payment"](ctx({}, a))).rejects.toThrow(
      /scheduled/,
    );
    await expect(
      api["record-payment"](ctx({ due: asOf, paid: "2999-05-01" }, a)),
    ).rejects.toThrow(/future/);
    await expect(api["delete-claim"](ctx({ index: 0 }, a))).rejects.toThrow(
      /range/,
    );
    await expect(api.update(ctx({ is_public: true }, a))).rejects.toThrow();
    await expect(api.destinations(ctx({ event: "invalid" }))).rejects.toThrow();
    expect(
      (await api.destinations(ctx({ event: "maturity" }))).data,
    ).toMatchObject({ event: "maturity", channels: [] });
  });
});

it("creates from LIC terms, filters the waiting phase and recalculates after edits", async () => {
  const ctx = setup();
  const create = {
    name: "Labh",
    category: "Life",
    insurer: "LIC",
    start: "2015-01-31",
    premium: 12000,
    licPlan: "labh-16",
    priorPayments: 10,
  };
  const { data: a } = await api.create(ctx(create));
  expect(a.payload).toMatchObject({
    termType: "Maturity",
    payingYears: 10,
    waitingYears: 6,
    maturity: "2031-01-31",
    payUntil: "2024-01-31",
  });
  expect(a.payload).not.toHaveProperty("licPlan");
  const asOf = "2026-01-01";
  expect(
    (await api.list(ctx({}, undefined, "phase=Waiting&asOf=" + asOf))).data,
  ).toHaveLength(1);
  expect((await api.timeline(ctx({ asOf }, a))).data).toMatchObject({
    phase: "Waiting",
    remainingPayments: 0,
  });
  await expect(api["record-payment"](ctx({}, a))).rejects.toThrow();
  await expect(
    api.update(ctx({ maturity: "2050-01-01" }, a)),
  ).rejects.toThrow();
  const { data: b } = await api.update(ctx({ waitingYears: 7 }, a));
  expect(b.payload).toMatchObject({ maturity: "2032-01-31", premium: 12000 });
  const { data: c } = await api.update(
    ctx({ licPlan: "utsav-10", payoutAmount: 20000 }, b),
  );
  expect(
    (await api.schedule(ctx({ kind: "Income", asOf }, c))).data,
  ).toMatchObject([{ date: "2028-01-31", amount: 20000 }]);
  const { data: d } = await api.update(ctx({ termType: "Manual" }, c));
  await expect(api.timeline(ctx({}, d))).rejects.toThrow(/year-based/);
  await expect(
    api.create(ctx({ ...create, payingYears: 4 })),
  ).rejects.toThrow();
  await expect(
    api.create(ctx({ ...create, licPlan: "unknown" })),
  ).rejects.toThrow();
});

describe("private policy documents", () => {
  const file = {
    filename: "receipt.pdf",
    data: Buffer.from("%PDF-sample").toString("base64"),
  };
  it("migrates an old link and manages several files and links in a category", async () => {
    const ctx = setup();
    const policyRecord = (
      await api.create(
        ctx({ ...policy, document: "https://example.com/original" }),
      )
    ).data;
    expect((await api.documents(ctx({}, policyRecord))).data).toMatchObject([
      { kind: "link", id: "legacy" },
    ]);
    const a = (
      await api["create-category"](ctx({ name: "Income tax" }, policyRecord))
    ).data;
    await expect(
      api["create-category"](ctx({ name: "income TAX" }, a)),
    ).rejects.toThrow(/unique/);
    const b = (
      await api["upload-document"](
        ctx({ ...file, name: "April", category: "Income tax" }, a),
      )
    ).data;
    expect(JSON.stringify(b)).not.toContain(file.data);
    await expect(api["upload-document"](ctx(file, a))).rejects.toThrow(
      /changed/,
    );
    const c = (
      await api["add-link"](
        ctx(
          { name: "May", url: "https://example.org/2", category: "Income tax" },
          b,
        ),
      )
    ).data;
    const d = (
      await api["rename-category"](
        ctx({ category: "Income tax", name: "Tax" }, c),
      )
    ).data;
    const list = (await api.documents(ctx({ category: "Tax" }, d))).data;
    expect(list.map((d) => d.name)).toEqual(["April", "May"]);
    expect((await api["document-categories"](ctx({}, d))).data).toMatchObject([
      { permanent: true, count: 1 },
      { count: 0 },
      { count: 0 },
      { name: "Tax", count: 2 },
    ]);
    const documentId = list[0].id;
    expect(
      (await api["view-document"](ctx({ documentId }, d))).data.path,
    ).toContain(documentId);
    expect(
      (await api["download-document"](ctx({ documentId }, d))).data,
    ).toMatchObject({ ...file, contentType: "application/pdf" });
    const e = (
      await api["update-document"](
        ctx(
          {
            documentId: list[1].id,
            name: "Portal",
            category: "Renewal receipts",
            url: "https://example.com/3",
          },
          d,
        ),
      )
    ).data;
    const f = (await api["delete-category"](ctx({ category: "Tax" }, e))).data;
    expect(
      (await api.documents(ctx({ search: "RECEIPT.PDF" }, f))).data,
    ).toMatchObject([{ category: "Other", id: documentId }]);
    const g = (await api.update(ctx({ name: "Updated" }, f))).data;
    const h = (await api["delete-document"](ctx({ documentId }, g))).data;
    expect((await api.documents(ctx({}, h))).data).toMatchObject([
      { name: "Policy document" },
      { name: "Portal" },
    ]);
    expect(
      await ctx()
        .db.collection("content")
        .findOne({ module_type: "insurance_file" }),
    ).toBeNull();
  });
  it("checks ownership, reserved names, bytes and file associations on restore and delete", async () => {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    const b = (await api.create(ctx({ ...policy, name: "Second" }))).data;
    await expect(
      api["delete-category"](ctx({ category: "Other" }, a)),
    ).rejects.toThrow();
    await expect(
      api["create-category"](ctx({ name: " other " }, a)),
    ).rejects.toThrow();
    await expect(
      api["upload-document"](ctx({ ...file, data: "!!!!" }, a)),
    ).rejects.toThrow();
    await expect(
      api["add-link"](ctx({ name: "Bad", url: "http://example.com" }, a)),
    ).rejects.toThrow();
    await expect(
      api["upload-document"](ctx({ ...file, category: "Unknown" }, a)),
    ).rejects.toThrow();
    await expect(
      api["upload-document"](ctx({ ...file, filename: "../file" }, a)),
    ).rejects.toThrow();
    const c = (
      await api["upload-document"](
        ctx({ ...file, data: "dGVzdA==", content_type: "application/pdf" }, a),
      )
    ).data;
    const [doc] = (await api.documents(ctx({}, c))).data;
    expect(doc).toMatchObject({
      kind: "file",
      contentType: "application/octet-stream",
    });
    await expect(
      api["download-document"](ctx({ documentId: doc.id }, b)),
    ).rejects.toThrow();
    await expect(api.update(ctx({ documents: [doc] }, b))).rejects.toThrow();
    await expect(
      api.create(ctx({ ...policy, documents: [doc] })),
    ).rejects.toThrow();
    const rows = await ctx().db.collection("content").find({}).toArray();
    expect(validateInsuranceBackup(rows)).toBe(true);
    expect(
      validateInsuranceBackup(
        rows.filter((d) => d.module_type !== "insurance_file"),
      ),
    ).toBe(false);
    expect(validateInsuranceBackup([...rows, ...rows])).toBe(false);
    await api.delete(ctx({}, c));
    expect(
      await ctx()
        .db.collection("content")
        .findOne({ module_type: "insurance_file" }),
    ).toBeNull();
  });
});

describe("sequential insurance uploads", () => {
  const full = Buffer.alloc(part, 42).toString("base64");
  const total = 2 * part + 1;
  async function start() {
    const ctx = setup();
    const a = (await api.create(ctx(policy))).data;
    const upload = (
      offset: number,
      data: string,
      uploadId?: string,
      record = a,
      filename = "scan.pdf",
    ) =>
      api["upload-document"](
        ctx({ filename, data, chunk: { total, offset, uploadId } }, record),
      );
    const first = await upload(0, full);
    expect(first.status).toBe(202);
    expect(first.data).toMatchObject({ nextOffset: part, version: a.version });
    if (!("uploadId" in first.data)) throw new Error("Missing upload ID");
    const uploadId = first.data.uploadId;
    return {
      ctx,
      a,
      upload,
      uploadId,
      staging: ctx().db.collection("insurance_uploads"),
    };
  }
  it("keeps parts private, enforces order and metadata and commits exactly once", async () => {
    const { ctx, a, upload, uploadId, staging } = await start();
    const b = (await api.create(ctx({ ...policy, name: "Another policy" })))
      .data;
    const finish = () => upload(2 * part, "YQ==", uploadId);
    await expect(finish()).rejects.toThrow();
    await expect(upload(part, full, uploadId, b)).rejects.toThrow();
    await expect(
      upload(part, full, uploadId, a, "renamed.pdf"),
    ).rejects.toThrow();
    await expect(upload(part, "YQ==", uploadId)).rejects.toThrow();
    await expect(upload(part, full)).rejects.toThrow();
    expect((await upload(part, full, uploadId)).data).toMatchObject({
      uploadId,
      nextOffset: 2 * part,
    });
    await expect(upload(part, full, uploadId)).rejects.toThrow();
    await expect(upload(2 * part, "YR==", uploadId)).rejects.toThrow();
    expect((await api.documents(ctx({}, a))).data).toHaveLength(0);
    expect(
      await ctx()
        .db.collection("content")
        .findOne({ module_type: "insurance_file" }),
    ).toBeNull();
    const saved = (await finish()).data;
    expect(saved.version).not.toBe(a.version);
    await expect(finish()).rejects.toThrow();
    const docs = (await api.documents(ctx({}, saved))).data;
    expect(docs).toMatchObject([{ size: total, filename: "scan.pdf" }]);
    const file = await api["download-document"](
      ctx({ documentId: docs[0].id }, saved),
    );
    expect(file.data.data === full + full + "YQ==").toBe(true);
    expect(await staging.findOne({})).toBeNull();
  });
  it("rejects oversized totals, expired transfers and concurrent edits", async () => {
    const { ctx, a, upload, uploadId, staging } = await start();
    await expect(
      api["upload-document"](
        ctx(
          {
            filename: "scan.pdf",
            data: full,
            chunk: { total: maxBytes + 1, offset: 0 },
          },
          a,
        ),
      ),
    ).rejects.toThrow();
    await staging.updateOne({}, { $set: { expiresAt: new Date(0) } });
    await expect(upload(part, full, uploadId)).rejects.toThrow(/expired/);
    const second = (await upload(0, full)).data;
    if (!("uploadId" in second)) throw new Error("Missing upload ID");
    const edited = (await api.update(ctx({ name: "Edited" }, a))).data;
    await expect(upload(part, full, second.uploadId)).rejects.toThrow(
      /changed/,
    );
    await expect(upload(part, full, second.uploadId, edited)).rejects.toThrow(
      /expired/,
    );
    expect((await api.documents(ctx({}, edited))).data).toHaveLength(0);
  });
});

it("accepts a 10 MiB insurance file through download and restore and rejects one extra byte", async () => {
  const ctx = setup();
  const a = (await api.create(ctx(policy))).data;
  const size = 10 * 1024 * 1024;
  const upload = (data: string) =>
    api["upload-document"](ctx({ filename: "scan.pdf", data }, a));
  const oversized = Buffer.alloc(size + 1, 42).toString("base64");
  const data = Buffer.alloc(size, 42).toString("base64");
  expect(oversized.length).toBe(data.length);
  await expect(upload(oversized)).rejects.toThrow(/10 MiB/);
  const saved = (await upload(data)).data;
  const [doc] = (await api.documents(ctx({}, saved))).data;
  expect(doc).toMatchObject({ kind: "file", size });
  const download = await api["download-document"](
    ctx({ documentId: doc.id }, saved),
  );
  expect(download.data.data === data).toBe(true);
  const rows = await ctx().db.collection("content").find({}).toArray();
  expect(validateInsuranceBackup(rows)).toBe(true);
  const blob = rows.find((row) => row.module_type === "insurance_file");
  if (!blob) throw new Error("Missing document");
  blob.payload.data = oversized;
  expect(validateInsuranceBackup(rows)).toBe(false);
});
