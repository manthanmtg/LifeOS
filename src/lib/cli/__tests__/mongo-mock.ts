/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
/**
 * Minimal in-memory Mongo mock for CLI unit tests.
 *
 * Supports the operations the CLI library uses: find (with sort/limit),
 * findOne, insertOne, findOneAndUpdate, findOneAndDelete, updateOne and
 * createIndex. Matching supports exact equality (with ObjectId
 * normalization), $lt/$gte, $or and dotted paths.
 */

import { ObjectId } from "mongodb";

type Doc = Record<string, any>;

function cloneDoc<T>(value: T): T {
  if (value instanceof ObjectId) return new ObjectId(value.toHexString()) as T;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (Array.isArray(value)) return value.map((item) => cloneDoc(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, cloneDoc(v)]),
    ) as T;
  }
  return value;
}

function getPath(doc: Doc, path: string): any {
  return path.split(".").reduce<any>((value, key) => value?.[key], doc);
}

function setPath(doc: Doc, path: string, value: any): void {
  const keys = path.split(".");
  let current = doc;
  for (const key of keys.slice(0, -1)) {
    if (typeof current[key] !== "object" || current[key] === null) {
      current[key] = {};
    }
    current = current[key];
  }
  current[keys[keys.length - 1]] = cloneDoc(value);
}

/** Apply a `$set` document, expanding dotted keys into nested paths. */
function applySet(doc: Doc, update: { $set?: Doc }): void {
  for (const [key, value] of Object.entries(update.$set ?? {})) {
    setPath(doc, key, value);
  }
}

function normalize(value: any): any {
  if (value instanceof ObjectId) return value.toHexString();
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, normalize(v)]),
    );
  }
  return value;
}

function eq(a: any, b: any): boolean {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

export function matches(query: Doc, doc: Doc): boolean {
  for (const [key, condition] of Object.entries(query)) {
    if (key === "$or") {
      const ok = (condition as Doc[]).some((sub) => matches(sub, doc));
      if (!ok) return false;
      continue;
    }
    if (key === "$and") {
      const ok = (condition as Doc[]).every((sub) => matches(sub, doc));
      if (!ok) return false;
      continue;
    }
    const value = getPath(doc, key);
    if (
      condition !== null &&
      typeof condition === "object" &&
      !Array.isArray(condition) &&
      !(condition as any)._bsontype &&
      !Array.isArray(value)
    ) {
      const ops = condition as Record<string, any>;
      const isOperator = Object.keys(ops).some((k) => k.startsWith("$"));
      if (isOperator) {
        for (const [op, operand] of Object.entries(ops)) {
          if (op === "$lt" && !(normalize(value) < normalize(operand)))
            return false;
          if (op === "$lte" && !(normalize(value) <= normalize(operand)))
            return false;
          if (op === "$gt" && !(normalize(value) > normalize(operand)))
            return false;
          if (op === "$gte" && !(normalize(value) >= normalize(operand)))
            return false;
          if (op === "$ne" && eq(value, operand)) return false;
          if (op === "$in" && !(operand as any[]).some((v) => eq(value, v)))
            return false;
          if (op === "$exists") {
            const present = value !== undefined;
            if (present !== operand) return false;
          }
        }
        continue;
      }
    }
    if (!eq(value, condition)) return false;
  }
  return true;
}

export class MockCollection {
  docs: Doc[] = [];

  constructor(seed: Doc[] = []) {
    this.docs = [...seed];
  }

  private nextId(): ObjectId {
    return new ObjectId();
  }

  async insertOne(doc: Doc) {
    if (doc._id && this.docs.some((d) => eq(d._id, doc._id))) {
      const error = new Error("duplicate key");
      (error as any).code = 11000;
      throw error;
    }
    const stored = { _id: doc._id ?? this.nextId(), ...doc };
    this.docs.push(stored);
    return { insertedId: stored._id, acknowledged: true };
  }

  async findOne(query: Doc = {}): Promise<Doc | null> {
    return this.docs.find((doc) => matches(query, doc)) ?? null;
  }

  find(query: Doc = {}) {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const collection = this;
    let current = collection.docs.filter((doc) => matches(query, doc));
    const chain = {
      sort(spec: [string, 1 | -1][] | Record<string, 1 | -1> = [["_id", -1]]) {
        const sorted = [...current];
        // Mongo accepts both the array-of-pairs and object spec forms.
        const pairs: [string, 1 | -1][] = Array.isArray(spec)
          ? [...spec].reverse()
          : Object.entries(spec);
        for (const [field, direction] of pairs) {
          sorted.sort((a, b) => {
            const av = normalize(getPath(a, field));
            const bv = normalize(getPath(b, field));
            if (av === bv) return 0;
            return (av < bv ? -1 : 1) * direction;
          });
        }
        current = sorted;
        return chain;
      },
      limit(count: number) {
        current = current.slice(0, count);
        return chain;
      },
      async toArray(): Promise<Doc[]> {
        return current.map((doc) => cloneDoc(doc));
      },
    };
    return chain;
  }

  async findOneAndUpdate(
    query: Doc,
    update: { $set?: Doc },
  ): Promise<Doc | null> {
    const index = this.docs.findIndex((doc) => matches(query, doc));
    if (index === -1) return null;
    // Copy-on-write: callers holding a previously fetched document keep its
    // snapshot, matching real Mongo behavior.
    this.docs[index] = cloneDoc(this.docs[index]);
    applySet(this.docs[index], update);
    return cloneDoc(this.docs[index]);
  }

  async findOneAndDelete(query: Doc): Promise<Doc | null> {
    const index = this.docs.findIndex((doc) => matches(query, doc));
    if (index === -1) return null;
    const [removed] = this.docs.splice(index, 1);
    return removed;
  }

  async updateOne(
    query: Doc,
    update: { $set?: Doc },
    options: { upsert?: boolean } = {},
  ): Promise<{ matchedCount: number; modifiedCount: number }> {
    for (let i = 0; i < this.docs.length; i++) {
      if (matches(query, this.docs[i])) {
        // Copy-on-write keeps earlier fetched snapshots intact.
        this.docs[i] = cloneDoc(this.docs[i]);
        applySet(this.docs[i], update);
        return { matchedCount: 1, modifiedCount: 1 };
      }
    }
    if (options.upsert) {
      const seed = query._id !== undefined ? { _id: query._id } : {};
      await this.insertOne({ ...seed, ...(update.$set ?? {}) });
      return { matchedCount: 0, modifiedCount: 1 };
    }
    return { matchedCount: 0, modifiedCount: 0 };
  }

  async updateMany(
    query: Doc,
    update: { $set?: Doc },
  ): Promise<{ matchedCount: number; modifiedCount: number }> {
    let matched = 0;
    let modified = 0;
    for (let i = 0; i < this.docs.length; i++) {
      if (matches(query, this.docs[i])) {
        matched += 1;
        this.docs[i] = cloneDoc(this.docs[i]);
        applySet(this.docs[i], update);
        modified += 1;
      }
    }
    return { matchedCount: matched, modifiedCount: modified };
  }

  async insertMany(docs: Doc[]) {
    const insertedIds: Record<number, any> = {};
    for (let i = 0; i < docs.length; i++) {
      const res = await this.insertOne(docs[i]);
      insertedIds[i] = res.insertedId;
    }
    return { insertedCount: docs.length, insertedIds, acknowledged: true };
  }

  async deleteMany(query: Doc = {}) {
    const before = this.docs.length;
    this.docs = this.docs.filter((doc) => !matches(query, doc));
    return { deletedCount: before - this.docs.length, acknowledged: true };
  }

  async countDocuments(query: Doc = {}) {
    return this.docs.filter((doc) => matches(query, doc)).length;
  }

  async createIndex(): Promise<string> {
    return "mock-index";
  }
}

export function mockDb(collections: Record<string, MockCollection>) {
  return {
    collection(name: string) {
      if (!collections[name]) {
        collections[name] = new MockCollection();
      }
      return collections[name];
    },
  };
}
