import { describe, it, expect } from "vitest";
import {
  CompassTaskSchema,
  RainEntrySchema,
  ExpenseSchema,
  EmiLoanSchema,
  IdeaSchema,
  PersonSchema,
  DeckSchema,
  AiUsageSchema,
  MaintenanceTaskSchema,
  HealthProfileSchema,
  VehicleSchema,
  ShoppingListSchema,
  WhiteboardNoteSchema,
  BillSchema,
  BillFolderSchema,
  RecurringExpenseSchema,
  ReadingItemSchema,
  BlogPostSchema,
  BookSchema,
  BingeItemSchema,
  WishlistItemSchema,
  ExpenseSpaceSchema,
  ExpenseSpaceCreateInputSchema,
  ExpenseSpaceUpdateInputSchema,
  ExpenseSpaceEntrySchema,
  ExpenseSpaceEntryInputSchema,
  ExpenseSpaceDocumentSchema,
  PortfolioProfileSchema,
  MetricEventSchema,
  SchemaRegistry,
} from "../schemas";

describe("schemas", () => {
  describe("MetricEventSchema", () => {
    it("rejects control characters in paths while accepting normal paths", () => {
      expect(
        MetricEventSchema.safeParse({ path: "/blog/example" }).success,
      ).toBe(true);
      expect(
        MetricEventSchema.safeParse({ path: "/blog/\nexample" }).success,
      ).toBe(false);
      expect(
        MetricEventSchema.safeParse({ path: "/blog/\x7fexample" }).success,
      ).toBe(false);
    });
  });
  describe("CompassTaskSchema", () => {
    it("validates a valid task", () => {
      const task = {
        title: "Test Task",
        priority: "p1",
        status: "backlog",
      };
      const result = CompassTaskSchema.safeParse(task);
      expect(result.success).toBe(true);
    });

    it("fails on missing title", () => {
      const task = {
        priority: "p1",
        status: "backlog",
      };
      const result = CompassTaskSchema.safeParse(task);
      expect(result.success).toBe(false);
    });

    it("rejects overlong task text fields", () => {
      const task = {
        title: "x".repeat(201),
        status: "backlog",
        description: "x".repeat(2001),
        comments: [
          {
            text: "x".repeat(2001),
            created_at: new Date().toISOString(),
          },
        ],
        checklist: [
          {
            id: crypto.randomUUID(),
            text: "x".repeat(201),
            description: "x".repeat(2001),
            comments: [
              {
                text: "x".repeat(2001),
                created_at: new Date().toISOString(),
              },
            ],
          },
        ],
        category_tags: ["x".repeat(51)],
        links: [
          {
            label: "x".repeat(101),
            url: "https://example.com",
          },
        ],
      };

      const result = CompassTaskSchema.safeParse(task);

      expect(result.success).toBe(false);
    });

    it("rejects non-HTTP(S) link URLs and more than 50 links", () => {
      const unsafeLink = CompassTaskSchema.safeParse({
        title: "Test Task",
        links: [{ label: "Bad", url: "javascript:alert(1)" }],
      });
      const tooManyLinks = CompassTaskSchema.safeParse({
        title: "Test Task",
        links: Array.from({ length: 51 }, (_, index) => ({
          label: `Link ${index}`,
          url: `https://example.com/${index}`,
        })),
      });

      expect(unsafeLink.success).toBe(false);
      expect(tooManyLinks.success).toBe(false);
    });
  });

  describe("RainEntrySchema", () => {
    it("validates a valid rain entry", () => {
      const entry = {
        area_id: "area_1",
        rainfall_amount: 10.5,
        date: new Date().toISOString(),
      };
      const result = RainEntrySchema.safeParse(entry);
      expect(result.success).toBe(true);
    });
  });

  describe("ExpenseSchema", () => {
    it("validates a valid expense entry", () => {
      const expense = {
        amount: 100,
        currency: "USD",
        description: "Test Expense",
        category: "Food",
        date: new Date().toISOString(),
      };
      const result = ExpenseSchema.safeParse(expense);
      expect(result.success).toBe(true);
    });

    it("rejects malformed expense currency codes", () => {
      const expense = {
        amount: 100,
        currency: "usd",
        description: "Test Expense",
        category: "Food",
        date: new Date().toISOString(),
      };
      const result = ExpenseSchema.safeParse(expense);
      expect(result.success).toBe(false);
    });

    it("rejects non-HTTP(S) receipt URLs and accepts HTTP(S) URLs", () => {
      const base = {
        amount: 100,
        currency: "USD",
        description: "Test Expense",
        category: "Food",
        date: new Date().toISOString(),
      };

      expect(
        ExpenseSchema.safeParse({
          ...base,
          receipt_url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        ExpenseSchema.safeParse({
          ...base,
          receipt_url: "data:text/html,<script>alert(1)</script>",
        }).success,
      ).toBe(false);
      expect(
        ExpenseSchema.safeParse({
          ...base,
          receipt_url: "https://example.com/receipt.pdf",
        }).success,
      ).toBe(true);
    });
  });

  describe("Expense Spaces schemas", () => {
    const categoryId = "22222222-2222-4222-8222-222222222222";
    const subcategoryId = "33333333-3333-4333-8333-333333333333";

    const validSpace = {
      space_key: "11111111-1111-4111-8111-111111111111",
      name: "House Renovation",
      currency: "INR",
      number_format: "indian" as const,
      status: "active" as const,
      categories: [
        {
          id: categoryId,
          name: "Materials",
          is_active: true,
          subcategories: [
            {
              id: subcategoryId,
              name: "Flooring",
              is_active: true,
            },
          ],
        },
      ],
    };

    it("parses stored parent and entry payloads without changing calendar dates", () => {
      expect(ExpenseSpaceSchema.parse(validSpace)).toEqual(validSpace);

      expect(
        ExpenseSpaceEntrySchema.parse({
          space_key: validSpace.space_key,
          amount: 1250.5,
          currency: "INR",
          description: "Floor tiles",
          paid_to: "Local Supplier",
          category_id: categoryId,
          subcategory_id: subcategoryId,
          date: "2026-08-19",
          tags: ["renovation"],
        }),
      ).toMatchObject({ date: "2026-08-19", tags: ["renovation"] });
    });

    it("applies safe create defaults while leaving stable IDs server-owned", () => {
      const parsed = ExpenseSpaceCreateInputSchema.parse({
        name: "Pet Expenses",
      });

      expect(parsed).toEqual({
        name: "Pet Expenses",
        currency: "USD",
        number_format: "western",
        status: "active",
        categories: [],
      });
      expect(parsed).not.toHaveProperty("space_key");
    });

    it("requires optimistic concurrency for full parent updates", () => {
      const parsed = ExpenseSpaceUpdateInputSchema.safeParse({
        ...validSpace,
        space_key: undefined,
      });

      expect(parsed.success).toBe(false);
    });

    it("rejects duplicate taxonomy names and IDs across the full space", () => {
      const duplicateName = ExpenseSpaceSchema.safeParse({
        ...validSpace,
        categories: [
          ...validSpace.categories,
          {
            id: "44444444-4444-4444-8444-444444444444",
            name: "  materials  ",
            is_active: true,
            subcategories: [],
          },
        ],
      });
      const duplicateSubcategoryId = ExpenseSpaceSchema.safeParse({
        ...validSpace,
        categories: [
          ...validSpace.categories,
          {
            id: "44444444-4444-4444-8444-444444444444",
            name: "Labour",
            is_active: true,
            subcategories: [
              {
                id: subcategoryId,
                name: "Carpentry",
                is_active: true,
              },
            ],
          },
        ],
      });

      expect(duplicateName.success).toBe(false);
      expect(duplicateSubcategoryId.success).toBe(false);
    });

    it("requires an active category for an active space", () => {
      const result = ExpenseSpaceSchema.safeParse({
        ...validSpace,
        categories: validSpace.categories.map((category) => ({
          ...category,
          is_active: false,
        })),
      });

      expect(result.success).toBe(false);
    });

    it("rejects impossible entry dates and invalid stored relationships", () => {
      const result = ExpenseSpaceEntrySchema.safeParse({
        space_key: validSpace.space_key,
        amount: 10,
        currency: "USD",
        description: "Vet visit",
        paid_to: "Clinic",
        category_id: categoryId,
        date: "2026-02-30",
        tags: [],
      });

      expect(result.success).toBe(false);
    });

    it("deduplicates entry tags case-insensitively and preserves first spelling", () => {
      const parsed = ExpenseSpaceEntryInputSchema.parse({
        amount: 10,
        description: "Vet visit",
        paid_to: "Clinic",
        category_id: categoryId,
        date: "2026-08-19",
        tags: ["Pet Care", " pet   care ", "Health"],
      });

      expect(parsed.tags).toEqual(["Pet Care", "Health"]);
      expect(parsed).not.toHaveProperty("space_key");
      expect(parsed).not.toHaveProperty("currency");
    });

    it("rejects non-HTTP(S) entry receipt URLs and accepts HTTP(S) URLs", () => {
      const base = {
        amount: 10,
        description: "Vet visit",
        paid_to: "Clinic",
        category_id: categoryId,
        date: "2026-08-19",
        tags: [],
      };

      expect(
        ExpenseSpaceEntryInputSchema.safeParse({
          ...base,
          receipt_url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        ExpenseSpaceEntryInputSchema.safeParse({
          ...base,
          receipt_url: "ftp://example.com/receipt.pdf",
        }).success,
      ).toBe(false);
      expect(
        ExpenseSpaceEntryInputSchema.safeParse({
          ...base,
          receipt_url: "https://example.com/receipt.pdf",
        }).success,
      ).toBe(true);
    });

    it("accepts multiple receipt attachments for an expense entry", () => {
      const parsed = ExpenseSpaceEntryInputSchema.parse({
        amount: 10,
        description: "Vet visit",
        paid_to: "Clinic",
        category_id: categoryId,
        date: "2026-08-19",
        tags: [],
        receipts: [
          {
            filename: "consultation.pdf",
            content_type: "application/pdf",
            data: "YQ==",
            size: 1,
          },
          {
            filename: "medication.pdf",
            content_type: "application/pdf",
            data: "Yg==",
            size: 1,
          },
        ],
      });

      expect(parsed).toMatchObject({
        receipts: [
          { filename: "consultation.pdf" },
          { filename: "medication.pdf" },
        ],
      });
    });

    it("rejects receipt attachments with malformed content types", () => {
      const result = ExpenseSpaceEntryInputSchema.safeParse({
        amount: 10,
        description: "Vet visit",
        paid_to: "Clinic",
        category_id: categoryId,
        date: "2026-08-19",
        tags: [],
        receipts: [
          {
            filename: "receipt.pdf",
            content_type: "not a mime type",
            data: "YQ==",
            size: 1,
          },
        ],
      });

      expect(result.success).toBe(false);
    });

    it("rejects expense space documents with malformed content types", () => {
      const result = ExpenseSpaceDocumentSchema.safeParse({
        space_key: validSpace.space_key,
        filename: "invoice.pdf",
        content_type: "not a mime type",
        data: "YQ==",
        size: 1,
      });

      expect(result.success).toBe(false);
    });

    it("accepts the application/octet-stream fallback for document uploads", () => {
      const result = ExpenseSpaceDocumentSchema.safeParse({
        space_key: validSpace.space_key,
        filename: "invoice.pdf",
        content_type: "application/octet-stream",
        data: "YQ==",
        size: 1,
      });

      expect(result.success).toBe(true);
    });

    it("rejects receipt and document filenames with path separators or control characters", () => {
      for (const filename of [
        ".",
        "..",
        "../receipt.pdf",
        "dir\\receipt.pdf",
        "receipt\n.pdf",
        "receipt\u0000.pdf",
      ]) {
        expect(
          ExpenseSpaceEntryInputSchema.safeParse({
            amount: 10,
            description: "Vet visit",
            paid_to: "Clinic",
            category_id: categoryId,
            date: "2026-08-19",
            tags: [],
            receipts: [
              {
                filename,
                content_type: "application/pdf",
                data: "YQ==",
                size: 1,
              },
            ],
          }).success,
        ).toBe(false);

        expect(
          ExpenseSpaceDocumentSchema.safeParse({
            space_key: validSpace.space_key,
            filename,
            content_type: "application/pdf",
            data: "YQ==",
            size: 1,
          }).success,
        ).toBe(false);
      }
    });

    it("registers both private domain payload discriminators", () => {
      expect(SchemaRegistry.expense_space).toBe(ExpenseSpaceSchema);
      expect(SchemaRegistry.expense_space_entry).toBe(ExpenseSpaceEntrySchema);
    });
  });

  describe("RecurringExpenseSchema", () => {
    it("accepts nested renewal notification preferences", () => {
      const expense = {
        name: "Netflix",
        cost: 649,
        currency: "INR",
        billing_cycle: "monthly",
        next_renewal_date: new Date().toISOString(),
        category: "Streaming",
        enable_reminders: true,
        notifications: {
          enabled: true,
          rules: [{ event: "renewal", offsets_days: [1, 7] }],
        },
      };

      const result = RecurringExpenseSchema.safeParse(expense);

      expect(result.success).toBe(true);
    });

    it("rejects non-HTTP(S) URLs and accepts HTTP(S) URLs", () => {
      const base = {
        name: "Netflix",
        cost: 649,
        currency: "INR",
        billing_cycle: "monthly",
        next_renewal_date: new Date().toISOString(),
        category: "Streaming",
      };

      expect(
        RecurringExpenseSchema.safeParse({
          ...base,
          url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        RecurringExpenseSchema.safeParse({
          ...base,
          url: "data:text/html,<script>alert(1)</script>",
        }).success,
      ).toBe(false);
      expect(
        RecurringExpenseSchema.safeParse({
          ...base,
          url: "https://example.com/billing",
        }).success,
      ).toBe(true);
    });
  });

  describe("IdeaSchema", () => {
    it("preserves optional notes on ideas", () => {
      const idea = {
        title: "Capture notes correctly",
        description: "The notes field should survive validation.",
        notes: "This detail used to be dropped during writes.",
        status: "raw",
        priority: "medium",
        tags: ["notes"],
      };
      const result = IdeaSchema.safeParse(idea);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.notes).toBe(idea.notes);
      }
    });
  });

  describe("EmiLoanSchema", () => {
    it("validates a valid loan", () => {
      const loan = {
        title: "Home Loan",
        principal: 5000000,
        tenure_months: 240,
        annual_interest_rate: 8.5,
        monthly_emi: 43391,
        interest_type: "floating",
        start_date: new Date().toISOString(),
        due_day_of_month: 5,
      };
      const result = EmiLoanSchema.safeParse(loan);
      expect(result.success).toBe(true);
    });

    it("rejects overlong EMI supporting text fields", () => {
      const loan = {
        title: "Home Loan",
        principal: 5000000,
        tenure_months: 240,
        annual_interest_rate: 8.5,
        monthly_emi: 43391,
        interest_type: "floating",
        start_date: new Date().toISOString(),
        rate_adjustments: [
          {
            effective_date: new Date().toISOString(),
            annual_interest_rate: 8.75,
            note: "x".repeat(2001),
          },
        ],
        payments: [
          {
            date: new Date().toISOString(),
            amount: 43391,
            kind: "emi",
            note: "x".repeat(2001),
          },
        ],
        documents: [
          {
            type: "other",
            title: "x".repeat(201),
            url: "https://example.com/loan.pdf",
          },
        ],
      };

      const result = EmiLoanSchema.safeParse(loan);

      expect(result.success).toBe(false);
    });

    it("rejects non-HTTP(S) payment receipt URLs and accepts HTTP(S) URLs", () => {
      const base = {
        title: "Home Loan",
        principal: 5000000,
        tenure_months: 240,
        annual_interest_rate: 8.5,
        monthly_emi: 43391,
        interest_type: "floating",
        start_date: new Date().toISOString(),
      };
      const payment = {
        date: new Date().toISOString(),
        amount: 43391,
        kind: "emi",
      };

      expect(
        EmiLoanSchema.safeParse({
          ...base,
          payments: [{ ...payment, receipt_url: "javascript:alert(1)" }],
        }).success,
      ).toBe(false);
      expect(
        EmiLoanSchema.safeParse({
          ...base,
          payments: [{ ...payment, receipt_url: "data:text/plain,receipt" }],
        }).success,
      ).toBe(false);
      expect(
        EmiLoanSchema.safeParse({
          ...base,
          payments: [
            { ...payment, receipt_url: "https://example.com/emi-receipt.pdf" },
          ],
        }).success,
      ).toBe(true);
    });

    it("rejects unsupported document URL schemes while allowing HTTP(S) and data URLs", () => {
      const base = {
        title: "Home Loan",
        principal: 5000000,
        tenure_months: 240,
        annual_interest_rate: 8.5,
        monthly_emi: 43391,
        interest_type: "floating",
        start_date: new Date().toISOString(),
      };
      const document = {
        type: "sanction_letter" as const,
        title: "Sanction Letter",
      };

      expect(
        EmiLoanSchema.safeParse({
          ...base,
          documents: [{ ...document, url: "javascript:alert(1)" }],
        }).success,
      ).toBe(false);
      expect(
        EmiLoanSchema.safeParse({
          ...base,
          documents: [{ ...document, url: "ftp://example.com/loan.pdf" }],
        }).success,
      ).toBe(false);
      expect(
        EmiLoanSchema.safeParse({
          ...base,
          documents: [{ ...document, url: "file:///etc/passwd" }],
        }).success,
      ).toBe(false);
      expect(
        EmiLoanSchema.safeParse({
          ...base,
          documents: [{ ...document, url: "https://example.com/loan.pdf" }],
        }).success,
      ).toBe(true);
      expect(
        EmiLoanSchema.safeParse({
          ...base,
          documents: [{ ...document, url: "http://example.com/loan.pdf" }],
        }).success,
      ).toBe(true);
      expect(
        EmiLoanSchema.safeParse({
          ...base,
          documents: [
            {
              ...document,
              url: "data:application/pdf;base64,JVBERi0xLjQK",
            },
          ],
        }).success,
      ).toBe(true);
    });
  });

  describe("PersonSchema", () => {
    it("validates a valid person", () => {
      const person = {
        name: "Jane Doe",
        relationship: "friend",
        is_favorite: true,
      };
      const result = PersonSchema.safeParse(person);
      expect(result.success).toBe(true);
    });

    it("rejects overlong person profile text fields", () => {
      const person = {
        name: "x".repeat(101),
        relationship: "friend",
        phone: "x".repeat(51),
        company: "x".repeat(101),
        role: "x".repeat(101),
        interests: ["x".repeat(51)],
        tags: ["x".repeat(51)],
        notes: "x".repeat(5001),
        social_links: [
          {
            platform: "x".repeat(51),
            url: "https://example.com/profile",
          },
        ],
      };

      const result = PersonSchema.safeParse(person);

      expect(result.success).toBe(false);
    });

    it("rejects malformed person phone numbers", () => {
      const person = {
        name: "Jane Doe",
        relationship: "friend",
        phone: "+phone",
      };

      const result = PersonSchema.safeParse(person);

      expect(result.success).toBe(false);
    });

    it("rejects person document filenames with path separators or control characters", () => {
      for (const filename of [
        "../id.pdf",
        "folder\\id.pdf",
        "id\r\n.pdf",
        "id\u007f.pdf",
      ]) {
        const result = PersonSchema.safeParse({
          name: "Jane Doe",
          relationship: "friend",
          documents: [
            {
              id: "doc-1",
              name: "Passport",
              filename,
              content_type: "application/pdf",
              data: "YQ==",
              size: 1,
            },
          ],
        });

        expect(result.success).toBe(false);
      }
    });

    it("rejects malformed person date fields", () => {
      const person = {
        name: "Jane Doe",
        relationship: "friend",
        birthday: "01/31/1990",
        interactions: [
          {
            date: "yesterday",
            type: "message",
          },
        ],
        last_contacted: "2026-02-30",
      };

      const result = PersonSchema.safeParse(person);

      expect(result.success).toBe(false);
    });

    it("accepts birthday notification preferences on people", () => {
      const result = PersonSchema.safeParse({
        name: "Jane Doe",
        relationship: "friend",
        birthday: "1990-01-31",
        notifications: {
          enabled: true,
          rules: [{ event: "birthday", offsets_days: [2, 1, 0] }],
        },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.notifications?.rules[0].offsets_days).toEqual([
          0, 1, 2,
        ]);
      }
    });

    it("accepts contact reminder notification preferences on people", () => {
      const result = PersonSchema.safeParse({
        name: "Jane Doe",
        relationship: "friend",
        birthday: "1990-01-31",
        interactions: [{ date: "2026-07-01", type: "message" }],
        last_contacted: "2026-07-01",
        notifications: {
          enabled: true,
          disabled_events: ["birthday"],
          rules: [
            {
              event: "contact_reminder",
              offsets_days: [3, 0],
              cadence_days: 30,
            },
          ],
        },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.notifications?.disabled_events).toEqual([
          "birthday",
        ]);
        expect(result.data.notifications?.rules[0]).toMatchObject({
          event: "contact_reminder",
          offsets_days: [0, 3],
          cadence_days: 30,
        });
      }
    });

    it("rejects unsupported notification rules on people", () => {
      const result = PersonSchema.safeParse({
        name: "Jane Doe",
        relationship: "friend",
        notifications: {
          enabled: true,
          rules: [{ event: "renewal", offsets_days: [1] }],
        },
      });

      expect(result.success).toBe(false);
    });

    it("rejects unsafe social link schemes, non-image profile pics, and oversized profile pics", () => {
      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          social_links: [{ platform: "Bad", url: "javascript:alert(1)" }],
        }).success,
      ).toBe(false);

      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          social_links: [{ platform: "Email", url: "mailto:jane@example.com" }],
        }).success,
      ).toBe(true);

      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          profile_pic: {
            data: "YQ==",
            content_type: "text/html",
          },
        }).success,
      ).toBe(false);

      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          profile_pic: {
            data: "a".repeat(6_990_509),
            content_type: "image/png",
          },
        }).success,
      ).toBe(false);
    });

    it("rejects non-HTTP(S) avatar URLs and accepts HTTP(S) or empty string", () => {
      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "data:image/svg+xml,<svg></svg>",
        }).success,
      ).toBe(false);
      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "ftp://example.com/avatar.png",
        }).success,
      ).toBe(false);
      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "https://example.com/avatar.png",
        }).success,
      ).toBe(true);
      expect(
        PersonSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "",
        }).success,
      ).toBe(true);
    });
  });

  describe("DeckSchema", () => {
    it("rejects malformed deck URLs while allowing uploaded data URLs", () => {
      const invalid = DeckSchema.safeParse({
        title: "Quarterly planning",
        deck_url: "not-a-url",
      });

      const uploaded = DeckSchema.safeParse({
        title: "Uploaded deck",
        format: "html",
        deck_url: "data:text/html;base64,PGgxPkhlbGxvPC9oMT4=",
      });

      expect(invalid.success).toBe(false);
      expect(uploaded.success).toBe(true);
    });

    it("rejects unsupported deck URL schemes while allowing HTTP(S) and data URLs", () => {
      const base = { title: "Quarterly planning" };

      expect(
        DeckSchema.safeParse({
          ...base,
          deck_url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({
          ...base,
          deck_url: "ftp://example.com/deck.pdf",
        }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({
          ...base,
          deck_url: "file:///etc/passwd",
        }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({
          ...base,
          deck_url: "https://example.com/deck",
        }).success,
      ).toBe(true);
      expect(
        DeckSchema.safeParse({
          ...base,
          deck_url: "http://example.com/deck",
        }).success,
      ).toBe(true);
      expect(
        DeckSchema.safeParse({
          ...base,
          deck_url: "data:text/html;base64,PGgxPkhlbGxvPC9oMT4=",
        }).success,
      ).toBe(true);
    });

    it("rejects loose deck text and thumbnail fields", () => {
      const deck = {
        title: "x".repeat(201),
        description: "x".repeat(1001),
        tags: ["x".repeat(51)],
        author: "x".repeat(101),
        topic: "x".repeat(101),
        folder: "x".repeat(101),
        thumbnail_url: "not-a-url",
      };

      const result = DeckSchema.safeParse(deck);

      expect(result.success).toBe(false);
    });

    it("rejects deck data URLs larger than the upload limit envelope", () => {
      const deck = {
        title: "Oversized upload",
        format: "html",
        deck_url: `data:text/html;base64,${"a".repeat(14 * 1024 * 1024 + 1)}`,
      };

      const result = DeckSchema.safeParse(deck);

      expect(result.success).toBe(false);
    });

    it("rejects non-HTTP(S) thumbnail URLs and accepts HTTP(S) URLs", () => {
      const base = { title: "Quarterly planning" };

      expect(
        DeckSchema.safeParse({
          ...base,
          thumbnail_url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({
          ...base,
          thumbnail_url: "data:image/svg+xml,<svg></svg>",
        }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({
          ...base,
          thumbnail_url: "ftp://example.com/thumb.jpg",
        }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({
          ...base,
          thumbnail_url: "https://example.com/thumb.jpg",
        }).success,
      ).toBe(true);
    });

    it("rejects unsafe deck file names and accepts safe file names", () => {
      const base = { title: "Quarterly planning" };

      expect(
        DeckSchema.safeParse({ ...base, file_name: "../slides.html" }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({ ...base, file_name: "dir\\slides.pdf" }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({ ...base, file_name: "slides\n.html" }).success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({ ...base, file_name: "slides.html\u0000" })
          .success,
      ).toBe(false);
      expect(DeckSchema.safeParse({ ...base, file_name: "   " }).success).toBe(
        false,
      );
      expect(
        DeckSchema.safeParse({ ...base, file_name: `${"a".repeat(256)}.pdf` })
          .success,
      ).toBe(false);
      expect(
        DeckSchema.safeParse({ ...base, file_name: "quarterly-planning.pdf" })
          .success,
      ).toBe(true);
    });
  });

  describe("AiUsageSchema", () => {
    it("rejects overlong optional label and notes fields", () => {
      const usage = {
        provider: "openai",
        model: "gpt-5.4",
        cost: 0,
        currency: "USD",
        date: new Date().toISOString(),
        api_key_label: "x".repeat(101),
        session_label: "x".repeat(101),
        notes: "x".repeat(2001),
      };

      const result = AiUsageSchema.safeParse(usage);

      expect(result.success).toBe(false);
    });
  });

  describe("MaintenanceTaskSchema", () => {
    it("rejects malformed maintenance schedule dates", () => {
      const task = {
        name: "Water heater service",
        category: "home",
        service_type: "managed",
        currency: "INR",
        priority: "medium",
        status: "upcoming",
        last_completed: "last Friday",
        next_due: "soon",
      };

      const result = MaintenanceTaskSchema.safeParse(task);

      expect(result.success).toBe(false);
    });

    it("accepts date-only maintenance schedule dates from form inputs", () => {
      const task = {
        name: "Water heater service",
        category: "home",
        service_type: "managed",
        currency: "INR",
        priority: "medium",
        status: "upcoming",
        last_completed: "2026-04-01",
        next_due: "2026-07-01",
      };

      const result = MaintenanceTaskSchema.safeParse(task);

      expect(result.success).toBe(true);
    });

    it("rejects loose maintenance text fields and tags", () => {
      const task = {
        name: "Water heater service",
        category: "home",
        service_type: "managed",
        currency: "INR",
        priority: "medium",
        status: "upcoming",
        history: [
          {
            id: crypto.randomUUID(),
            completed_at: new Date().toISOString(),
            vendor: "x".repeat(201),
            notes: "x".repeat(2001),
          },
        ],
        tags: ["", "x".repeat(51)],
        notes: "x".repeat(5001),
      };

      const result = MaintenanceTaskSchema.safeParse(task);

      expect(result.success).toBe(false);
    });
  });

  describe("HealthProfileSchema", () => {
    it("preserves valid cover positions and rejects out-of-range values", () => {
      const profile = { name: "Milo", type: "pet" };
      for (const cover_position of [0, 50, 100]) {
        expect(
          HealthProfileSchema.parse({ ...profile, cover_position })
            .cover_position,
        ).toBe(cover_position);
      }
      for (const cover_position of [-1, 101]) {
        expect(
          HealthProfileSchema.safeParse({ ...profile, cover_position }).success,
        ).toBe(false);
      }
    });

    it("accepts optional vaccination scheduling and certificate fields", () => {
      const result = HealthProfileSchema.safeParse({
        name: "Milo",
        type: "pet",
        vaccinations: [
          {
            id: "vac-1",
            name: "Rabies",
            date_administered: "2026-03-21T00:00:00.000Z",
            next_due: "2027-03-21T00:00:00.000Z",
            dose_label: "Annual booster",
            repeat_interval_months: 12,
            reminder_enabled: true,
            reminder_offsets_days: [30, 7, 1],
            attachments: [
              {
                id: "certificate-1",
                filename: "rabies.pdf",
                content_type: "application/pdf",
                data: "data:application/pdf;base64,Zm9v",
                size: 3,
                uploaded_at: "2026-03-21T00:00:00.000Z",
              },
            ],
          },
        ],
      });

      expect(result.success).toBe(true);
    });

    it("rejects invalid vaccination reminder offsets", () => {
      expect(
        HealthProfileSchema.safeParse({
          name: "Milo",
          type: "pet",
          vaccinations: [
            {
              id: "vac-1",
              name: "Rabies",
              date_administered: "2026-03-21T00:00:00.000Z",
              reminder_offsets_days: [-1],
            },
          ],
        }).success,
      ).toBe(false);
    });

    it("rejects blank profile names and allergy entries", () => {
      const profile = {
        name: "   ",
        type: "self",
        allergies: ["  "],
      };

      const result = HealthProfileSchema.safeParse(profile);

      expect(result.success).toBe(false);
    });

    it("rejects loose health profile notes and tags", () => {
      const profile = {
        name: "Jane Doe",
        type: "self",
        notes: "x".repeat(5001),
        tags: ["", "x".repeat(51)],
      };

      const result = HealthProfileSchema.safeParse(profile);

      expect(result.success).toBe(false);
    });

    it("rejects malformed visit currency codes", () => {
      const profile = {
        name: "Jane Doe",
        type: "self",
        visits: [
          {
            id: crypto.randomUUID(),
            date: new Date().toISOString(),
            currency: "usd",
          },
        ],
      };

      const result = HealthProfileSchema.safeParse(profile);

      expect(result.success).toBe(false);
    });

    it("rejects non-image or oversized health profile pictures", () => {
      expect(
        HealthProfileSchema.safeParse({
          name: "Jane Doe",
          profile_pic: {
            data: "YQ==",
            content_type: "application/pdf",
          },
        }).success,
      ).toBe(false);

      expect(
        HealthProfileSchema.safeParse({
          name: "Jane Doe",
          profile_pic: {
            data: "a".repeat(6_990_509),
            content_type: "image/jpeg",
          },
        }).success,
      ).toBe(false);
    });

    it("rejects non-HTTP(S) avatar URLs and accepts HTTP(S) URLs", () => {
      expect(
        HealthProfileSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        HealthProfileSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "data:image/svg+xml,<svg></svg>",
        }).success,
      ).toBe(false);
      expect(
        HealthProfileSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "ftp://example.com/avatar.png",
        }).success,
      ).toBe(false);
      expect(
        HealthProfileSchema.safeParse({
          name: "Jane Doe",
          avatar_url: "https://example.com/avatar.png",
        }).success,
      ).toBe(true);
    });

    it("caps health document attachments at 50 entries", () => {
      const attachment = (i: number) => ({
        id: `att-${i}`,
        filename: `doc-${i}.pdf`,
        content_type: "application/pdf",
        data: "YQ==",
        size: 1,
      });

      const makeProfile = (count: number) => ({
        name: "Jane Doe",
        documents: [
          {
            id: "doc-1",
            type: "other",
            title: "Lab bundle",
            attachments: Array.from({ length: count }, (_, i) => attachment(i)),
          },
        ],
      });

      expect(HealthProfileSchema.safeParse(makeProfile(50)).success).toBe(true);
      expect(HealthProfileSchema.safeParse(makeProfile(51)).success).toBe(
        false,
      );
    });
  });

  describe("VehicleSchema", () => {
    it("rejects loose vehicle record details and dates", () => {
      const vehicle = {
        name: "Commuter",
        service_records: [
          {
            date: "next week",
            description: "   ",
            currency: "inr",
            garage: "x".repeat(201),
            notes: "x".repeat(2001),
          },
        ],
        fuel_logs: [
          {
            date: "today",
            quantity: 20,
            cost: 1500,
            currency: "rs.",
            station: "x".repeat(201),
          },
        ],
        documents: [
          {
            title: "   ",
            expiry_date: "tomorrow",
            notes: "x".repeat(2001),
          },
        ],
        notes: "x".repeat(5001),
      };

      const result = VehicleSchema.safeParse(vehicle);

      expect(result.success).toBe(false);
    });
  });

  describe("ShoppingListSchema", () => {
    it("rejects blank shopping item identifiers", () => {
      const list = {
        title: "Groceries",
        items: [
          {
            id: "   ",
            name: "Milk",
          },
        ],
      };

      const result = ShoppingListSchema.safeParse(list);

      expect(result.success).toBe(false);
    });
  });

  describe("HabitSchema", () => {
    it("rejects impossible completion calendar dates", () => {
      const habit = {
        name: "Morning walk",
        completions: [{ date: "2026-02-31", count: 1 }],
      };

      const result = SchemaRegistry.habit.safeParse(habit);

      expect(result.success).toBe(false);
    });

    it("accepts a valid 10-year daily completion history", () => {
      const completionDate = (index: number) => {
        const year = 2016 + Math.floor(index / 366);
        const month = String((index % 12) + 1).padStart(2, "0");
        const day = String((index % 28) + 1).padStart(2, "0");
        return `${year}-${month}-${day}`;
      };
      const habit = {
        name: "Morning walk",
        completions: Array.from({ length: 3660 }, (_, index) => ({
          date: completionDate(index),
          count: 1,
        })),
      };

      const result = SchemaRegistry.habit.safeParse(habit);

      expect(result.success).toBe(true);
    });

    it("rejects more than 10 years of daily completions", () => {
      const completionDate = (index: number) => {
        const year = 2015 + Math.floor(index / 366);
        const month = String((index % 12) + 1).padStart(2, "0");
        const day = String((index % 28) + 1).padStart(2, "0");
        return `${year}-${month}-${day}`;
      };
      const habit = {
        name: "Morning walk",
        completions: Array.from({ length: 3661 }, (_, index) => ({
          date: completionDate(index),
          count: 1,
        })),
      };

      const result = SchemaRegistry.habit.safeParse(habit);

      expect(result.success).toBe(false);
    });
  });

  describe("BookSchema", () => {
    it("accepts a book with an extreme but plausible page count", () => {
      const book = {
        title: "The collected works",
        author: "Someone prolific",
        total_pages: 50000,
      };

      const result = SchemaRegistry.book.safeParse(book);

      expect(result.success).toBe(true);
    });

    it("rejects implausible page counts", () => {
      const book = {
        title: "Impossible tome",
        author: "Unknown",
        total_pages: 50001,
      };

      const result = SchemaRegistry.book.safeParse(book);

      expect(result.success).toBe(false);
    });
  });

  describe("WhiteboardNoteSchema", () => {
    it("rejects blank whiteboard tags", () => {
      const note = {
        name: "Planning board",
        tags: ["  "],
      };

      const result = WhiteboardNoteSchema.safeParse(note);

      expect(result.success).toBe(false);
    });
  });

  describe("BillSchema", () => {
    it("rejects unsupported attachment content types", () => {
      const bill = {
        name: "Internet bill",
        bill_date: new Date().toISOString(),
        attachments: [
          {
            id: crypto.randomUUID(),
            filename: "notes.txt",
            content_type: "text/plain",
            data: "abcd",
            size: 4,
            uploaded_at: new Date().toISOString(),
          },
        ],
      };

      const result = BillSchema.safeParse(bill);

      expect(result.success).toBe(false);
    });

    it("rejects malformed bill folder references", () => {
      const bill = {
        name: "Internet bill",
        bill_date: new Date().toISOString(),
        folder_id: "folder-1",
      };

      const result = BillSchema.safeParse(bill);

      expect(result.success).toBe(false);
    });
  });

  describe("BillFolderSchema", () => {
    it("rejects malformed parent folder ids", () => {
      const folder = {
        name: "Work invoices",
        parent_id: "folder-1",
      };

      const result = BillFolderSchema.safeParse(folder);

      expect(result.success).toBe(false);
    });
  });

  describe("Portfolio resume schema", () => {
    it("rejects filenames with path separators or control characters", () => {
      for (const filename of [
        ".",
        "..",
        "../resume.pdf",
        "resume\n.pdf",
        "resume\u0000.pdf",
      ]) {
        const result = SchemaRegistry.portfolio_resume.safeParse({
          filename,
          content: "YQ==",
        });

        expect(result.success).toBe(false);
      }
    });

    it("accepts a plain resume filename", () => {
      const result = SchemaRegistry.portfolio_resume.safeParse({
        filename: "resume-2026.pdf",
        content: "YQ==",
      });

      expect(result.success).toBe(true);
    });
  });

  describe("Generic attachment limits", () => {
    it("rejects bill attachments whose base64 data exceeds the 5 MB cap", () => {
      const bill = {
        name: "Internet bill",
        bill_date: new Date().toISOString(),
        attachments: [
          {
            id: crypto.randomUUID(),
            filename: "oversized.pdf",
            content_type: "application/pdf",
            data: "a".repeat(6_990_509),
            size: 5 * 1024 * 1024,
            uploaded_at: new Date().toISOString(),
          },
        ],
      };

      const result = BillSchema.safeParse(bill);

      expect(result.success).toBe(false);
    });

    it("rejects bill attachments whose decoded size exceeds the 5 MB cap", () => {
      const bill = {
        name: "Internet bill",
        bill_date: new Date().toISOString(),
        attachments: [
          {
            id: crypto.randomUUID(),
            filename: "oversized.pdf",
            content_type: "application/pdf",
            data: "YQ==",
            size: 5 * 1024 * 1024 + 1,
            uploaded_at: new Date().toISOString(),
          },
        ],
      };

      const result = BillSchema.safeParse(bill);

      expect(result.success).toBe(false);
    });

    it("accepts bill attachments within the 5 MB cap", () => {
      const bill = {
        name: "Internet bill",
        bill_date: new Date().toISOString(),
        attachments: [
          {
            id: crypto.randomUUID(),
            filename: "receipt.pdf",
            content_type: "application/pdf",
            data: "YQ==",
            size: 5 * 1024 * 1024,
            uploaded_at: new Date().toISOString(),
          },
        ],
      };

      const result = BillSchema.safeParse(bill);

      expect(result.success).toBe(true);
    });

    it("rejects bill attachment filenames with path separators or control characters", () => {
      for (const filename of [
        "../receipt.pdf",
        "folder\\receipt.pdf",
        "receipt\n.pdf",
        "receipt\u0000.pdf",
      ]) {
        const result = BillSchema.safeParse({
          name: "Internet bill",
          bill_date: new Date().toISOString(),
          attachments: [
            {
              id: crypto.randomUUID(),
              filename,
              content_type: "application/pdf",
              data: "YQ==",
              size: 1,
              uploaded_at: new Date().toISOString(),
            },
          ],
        });

        expect(result.success).toBe(false);
      }
    });
  });

  describe("PortfolioProfileSchema", () => {
    it("rejects unsafe social link URLs and over 50 social links", () => {
      const baseProfile = {
        hero_title: "Product Engineer",
        bio: "Building personal tools.",
        skills: ["TypeScript"],
      };

      expect(
        PortfolioProfileSchema.safeParse({
          ...baseProfile,
          social_links: [{ platform: "Bad", url: "javascript:void(0)" }],
        }).success,
      ).toBe(false);

      expect(
        PortfolioProfileSchema.safeParse({
          ...baseProfile,
          social_links: Array.from({ length: 51 }, (_, index) => ({
            platform: `Site ${index}`,
            url: `https://example.com/${index}`,
          })),
        }).success,
      ).toBe(false);

      expect(
        PortfolioProfileSchema.safeParse({
          ...baseProfile,
          social_links: [
            { platform: "GitHub", url: "https://github.com/example" },
            { platform: "Email", url: "mailto:hello@example.com" },
          ],
        }).success,
      ).toBe(true);
    });
  });

  describe("ReadingItemSchema", () => {
    it("rejects non-HTTP(S) URLs and accepts HTTP(S) URLs", () => {
      expect(
        ReadingItemSchema.safeParse({
          title: "Unsafe Link",
          url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        ReadingItemSchema.safeParse({
          title: "FTP Link",
          url: "ftp://example.com/file.pdf",
        }).success,
      ).toBe(false);
      expect(
        ReadingItemSchema.safeParse({
          title: "Safe Article",
          url: "https://example.com/article",
        }).success,
      ).toBe(true);
    });
  });

  describe("WishlistItemSchema", () => {
    it("rejects non-HTTP(S) product and image URLs", () => {
      expect(
        WishlistItemSchema.safeParse({
          title: "Keyboard",
          url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        WishlistItemSchema.safeParse({
          title: "Keyboard",
          image_url: "data:image/svg+xml,<svg></svg>",
        }).success,
      ).toBe(false);
      expect(
        WishlistItemSchema.safeParse({
          title: "Keyboard",
          url: "https://example.com/keyboard",
          image_url: "https://cdn.example.com/keyboard.png",
        }).success,
      ).toBe(true);
    });
  });

  describe("BlogPostSchema", () => {
    it("rejects non-HTTP(S) cover image URLs and accepts HTTP(S) URLs", () => {
      const base = {
        title: "Field Notes",
        slug: "field-notes",
        content: "Hello world.",
      };

      expect(
        BlogPostSchema.safeParse({
          ...base,
          cover_image_url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        BlogPostSchema.safeParse({
          ...base,
          cover_image_url: "ftp://example.com/cover.jpg",
        }).success,
      ).toBe(false);
      expect(
        BlogPostSchema.safeParse({
          ...base,
          cover_image_url: "https://example.com/cover.jpg",
        }).success,
      ).toBe(true);
    });
  });

  describe("BookSchema", () => {
    it("rejects non-HTTP(S) cover URLs and accepts HTTP(S) URLs", () => {
      const base = {
        title: "The Pragmatic Programmer",
        author: "Andrew Hunt",
      };

      expect(
        BookSchema.safeParse({
          ...base,
          cover_url: "data:image/svg+xml,<svg></svg>",
        }).success,
      ).toBe(false);
      expect(
        BookSchema.safeParse({
          ...base,
          cover_url: "ftp://example.com/cover.jpg",
        }).success,
      ).toBe(false);
      expect(
        BookSchema.safeParse({
          ...base,
          cover_url: "https://example.com/cover.jpg",
        }).success,
      ).toBe(true);
    });
  });

  describe("BingeItemSchema", () => {
    it("rejects non-HTTP(S) poster URLs and accepts HTTP(S) URLs", () => {
      const base = {
        title: "Severance",
      };

      expect(
        BingeItemSchema.safeParse({
          ...base,
          poster_url: "javascript:alert(1)",
        }).success,
      ).toBe(false);
      expect(
        BingeItemSchema.safeParse({
          ...base,
          poster_url: "data:text/html,<script>alert(1)</script>",
        }).success,
      ).toBe(false);
      expect(
        BingeItemSchema.safeParse({
          ...base,
          poster_url: "https://image.tmdb.org/t/p/w500/x.jpg",
        }).success,
      ).toBe(true);
    });
  });
});
