import { InsuranceFileSchema } from "./insurance/documents";
import { TripSchema } from "@/modules/trips/model";
import { PolicySchema } from "./insurance/model";
import { FOLDER_COLORS, FOLDER_ICONS } from "@/modules/wishlist/types";
import { MAX_ALERT_MINUTES, MAX_ALERT_TIMES } from "@/modules/reminders/alerts";
import { FORMATS as deckFormats } from "@/modules/slides/types";
import { readMarkdown } from "@/modules/slides/marp-source";
import { JournalSchema } from "@/modules/journal/model";
import { PlaceSchema } from "@/modules/places/model";
import { NoteSchema } from "@/modules/notes/model";
import { DashboardSettingsSchema } from "./dashboard/settings";
import { additions } from "@/modules/portfolio/engine/content";
import {
  FITNESS_BCA,
  FITNESS_WEIGH_IN,
  FITNESS_WORKOUT,
  FitnessBcaSchema,
  FitnessWeighInSchema,
  FitnessWorkoutSchema,
} from "@/modules/fitness/model";
import { LendingLoanSchema } from "@/modules/lending/model";
import { z } from "zod";
import { validSiteIcon } from "./site-icon-format";
import { NotificationPreferencesSchema } from "@/lib/notifications/schemas";

export const CalendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }, "Must be a valid calendar date");

const CurrencyCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code");

const ObjectIdStringSchema = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId");

export const MimeTypeSchema = z
  .string()
  .trim()
  .min(1, "Content type is required")
  .max(100, "Content type is too long")
  .regex(
    /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i,
    "Must be a valid MIME type",
  );

const IMAGE_MIME_TYPE_REGEX = /^image\/[a-z0-9.+-]+$/i;

const SafeFilenameSchema = z
  .string()
  .trim()
  .min(1, "Filename is required")
  .max(255, "Filename is too long")
  .refine(
    (filename) => !/[\\/\u0000-\u001F\u007F]/.test(filename),
    "Filename cannot contain path separators or control characters",
  );

const ImageMimeTypeSchema = MimeTypeSchema.refine(
  (value) => IMAGE_MIME_TYPE_REGEX.test(value),
  "Only image files are allowed",
);

const ProfilePicSchema = z.object({
  data: z
    .string()
    .trim()
    .min(1, "Profile picture data is required")
    .max(6_990_508, "Profile picture exceeds the 5 MB limit"),
  content_type: ImageMimeTypeSchema,
});

const HttpUrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .max(500, "URL is too long")
  .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS");

const HttpOrMailtoUrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .max(500, "URL is too long")
  .refine(
    (url) => /^(https?:\/\/|mailto:)/i.test(url),
    "Must use HTTP, HTTPS, or mailto",
  );

const AppThemeSchema = z.enum([
  "one-dark",
  "dracula",
  "github-dark",
  "night-owl",
  "solarized-dark",
  "material-dark",
  "monokai",
  "cyberpunk",
  "aurora",
  "ocean-dark",
  "sunset",
  "coffee",
  "minimal-light",
  "nordic-light",
]);

const IsoCalendarDateOrDateTimeSchema = z.union([
  CalendarDateSchema,
  z.string().datetime("Must be a valid ISO date-time"),
]);

const DeckUrlMaxLength = 14 * 1024 * 1024;

const PersonNotificationPreferencesSchema =
  NotificationPreferencesSchema.superRefine((preferences, ctx) => {
    const peopleEvents = new Set(["birthday", "contact_reminder"]);

    for (let index = 0; index < preferences.rules.length; index += 1) {
      const rule = preferences.rules[index];
      if (!peopleEvents.has(rule.event)) {
        ctx.addIssue({
          code: "custom",
          path: ["rules", index, "event"],
          message:
            "People notifications only support birthday and contact_reminder events",
        });
      }

      if (rule.event === "birthday" && rule.cadence_days !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["rules", index, "cadence_days"],
          message: "Birthday notification rules do not use cadence_days",
        });
      }

      if (
        rule.event === "contact_reminder" &&
        rule.cadence_days === undefined
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["rules", index, "cadence_days"],
          message: "Contact reminder rules require cadence_days",
        });
      }
    }

    const disabledEvents = preferences.disabled_events ?? [];
    for (let index = 0; index < disabledEvents.length; index += 1) {
      if (!peopleEvents.has(disabledEvents[index])) {
        ctx.addIssue({
          code: "custom",
          path: ["disabled_events", index],
          message:
            "People notifications only support birthday and contact_reminder events",
        });
      }
    }

    if (
      preferences.enabled &&
      !preferences.rules.some((rule) => peopleEvents.has(rule.event)) &&
      !disabledEvents.some((event) => peopleEvents.has(event))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["rules"],
        message:
          "People notifications require at least one people notification rule or disabled event",
      });
    }
  });

// --- 1. PORTFOLIO & IDENTITY ---
const SocialLinkSchema = z.object({
  platform: z
    .string()
    .trim()
    .min(1, "Platform name is required (e.g., GitHub, LinkedIn)")
    .max(50),
  url: HttpOrMailtoUrlSchema,
});

export const PortfolioProfileSchema = z.object({
  ...additions,
  full_name: z
    .string()
    .trim()
    .min(1, "Full name is required")
    .max(100)
    .default("Life OS"),
  hero_title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(200),
  sub_headline: z.string().trim().min(1).max(500).optional(),
  bio: z
    .string()
    .trim()
    .min(1)
    .max(1000, "Bio is getting too long! Keep it under 1000 characters."),
  skills: z.array(z.string().trim().min(1).max(50)).max(100),
  social_links: z.array(SocialLinkSchema).max(50),
  available_for_hire: z.boolean().default(false),
});

// --- 2. EXPENSE TRACKER ---
export const ExpenseSchema = z.object({
  amount: z.number().positive("Amount must be greater than 0"),
  currency: CurrencyCodeSchema.default("USD"),
  description: z
    .string()
    .trim()
    .min(2, "Please provide a brief description")
    .max(200),
  merchant: z
    .string()
    .trim()
    .min(1, "Merchant is required when provided")
    .max(100)
    .optional(),
  account: z
    .enum([
      "Cash",
      "Debit Card",
      "Credit Card",
      "Bank Transfer",
      "UPI",
      "Other",
    ])
    .default("UPI"),
  category: z.string().trim().min(1, "Category is required").max(80),
  subcategory: z
    .string()
    .trim()
    .min(1, "Subcategory is required when provided")
    .max(80)
    .optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  date: z.string().datetime("Must be a valid ISO Date string"),
  type: z.enum(["income", "expense"]).default("expense"),
  is_recurring: z.boolean().default(false),
  recurring_source_id: z
    .string()
    .trim()
    .min(1, "Recurring source id is required when provided")
    .max(100)
    .optional(),
  receipt_url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048, "Receipt URL is too long")
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
});

export const EXPENSE_SCHEDULE_TYPE = "expense_schedule";
export const ExpenseScheduleInputSchema = z.strictObject({
  ...ExpenseSchema.pick({
    description: true,
    amount: true,
    currency: true,
    merchant: true,
    account: true,
    category: true,
    subcategory: true,
  }).shape,
  billing_cycle: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly"]),
  next_date: z.iso.date(),
  active: z.boolean().default(true),
});
export const ExpenseScheduleSchema = ExpenseScheduleInputSchema.extend({
  billing_day: z.number().int().min(1).max(31),
});

export const ExpensePostingBatchSchema = z.strictObject({
  id: z.uuid(),
  dates: z.array(z.iso.datetime()).min(1).max(3),
  next_date: z.iso.date(),
  skipped: z.number().int().nonnegative(),
});

// --- 2B. EXPENSE SPACES ---
const normalizeExpenseSpaceName = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");

const ExpenseSpaceNameSchema = z.string().trim().min(1).max(80);

const ExpenseSpaceSubcategorySchema = z.object({
  id: z.string().uuid(),
  name: ExpenseSpaceNameSchema,
  is_active: z.boolean().default(true),
});

const ExpenseSpaceCategorySchema = z.object({
  id: z.string().uuid(),
  name: ExpenseSpaceNameSchema,
  is_active: z.boolean().default(true),
  subcategories: z.array(ExpenseSpaceSubcategorySchema).max(100).default([]),
});

const ExpenseSpaceCreateSubcategorySchema =
  ExpenseSpaceSubcategorySchema.extend({ id: z.string().uuid().optional() });

const ExpenseSpaceCreateCategorySchema = ExpenseSpaceCategorySchema.extend({
  id: z.string().uuid().optional(),
  subcategories: z
    .array(ExpenseSpaceCreateSubcategorySchema)
    .max(100)
    .default([]),
});

const ExpenseSpaceBudgetSchema = z.object({
  amount: z.number().positive("Budget amount must be greater than 0"),
  cadence: z.enum(["total", "monthly"]),
});

const ExpenseSpaceCommonFields = {
  name: z.string().trim().min(1, "Space name is required").max(100),
  description: z.string().trim().min(1).max(500).optional(),
  currency: CurrencyCodeSchema.default("USD"),
  number_format: z.enum(["western", "indian"]).default("western"),
  budget: ExpenseSpaceBudgetSchema.optional(),
  status: z.enum(["active", "archived"]).default("active"),
};

type ExpenseSpaceTaxonomyShape = {
  status: "active" | "archived";
  categories: Array<{
    id?: string;
    name: string;
    is_active: boolean;
    subcategories: Array<{ id?: string; name: string; is_active: boolean }>;
  }>;
};

const refineExpenseSpaceTaxonomy = (
  value: ExpenseSpaceTaxonomyShape,
  ctx: z.RefinementCtx,
) => {
  if (
    value.status === "active" &&
    value.categories.length > 0 &&
    !value.categories.some((category) => category.is_active)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["categories"],
      message: "An active space must have at least one active category",
    });
  }

  const categoryIds = new Set<string>();
  const subcategoryIds = new Set<string>();
  const categoryNames = new Set<string>();
  for (const [categoryIndex, category] of value.categories.entries()) {
    if (category.id) {
      if (categoryIds.has(category.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["categories", categoryIndex, "id"],
          message: "Category IDs must be unique",
        });
      }
      categoryIds.add(category.id);
    }
    const categoryName = normalizeExpenseSpaceName(category.name);
    if (categoryNames.has(categoryName)) {
      ctx.addIssue({
        code: "custom",
        path: ["categories", categoryIndex, "name"],
        message: "Category names must be unique",
      });
    }
    categoryNames.add(categoryName);

    const subcategoryNames = new Set<string>();
    for (const [
      subcategoryIndex,
      subcategory,
    ] of category.subcategories.entries()) {
      if (subcategory.id) {
        if (subcategoryIds.has(subcategory.id)) {
          ctx.addIssue({
            code: "custom",
            path: [
              "categories",
              categoryIndex,
              "subcategories",
              subcategoryIndex,
              "id",
            ],
            message: "Subcategory IDs must be unique across the space",
          });
        }
        subcategoryIds.add(subcategory.id);
      }
      const subcategoryName = normalizeExpenseSpaceName(subcategory.name);
      if (subcategoryNames.has(subcategoryName)) {
        ctx.addIssue({
          code: "custom",
          path: [
            "categories",
            categoryIndex,
            "subcategories",
            subcategoryIndex,
            "name",
          ],
          message: "Subcategory names must be unique within a category",
        });
      }
      subcategoryNames.add(subcategoryName);
    }
  }
};

export const ExpenseSpaceSchema = z
  .object({
    space_key: z.string().uuid(),
    ...ExpenseSpaceCommonFields,
    categories: z.array(ExpenseSpaceCategorySchema).min(1).max(100),
  })
  .superRefine(refineExpenseSpaceTaxonomy);

export const ExpenseSpaceCreateInputSchema = z
  .object({
    ...ExpenseSpaceCommonFields,
    status: z.literal("active").default("active"),
    categories: z.array(ExpenseSpaceCreateCategorySchema).max(100).default([]),
  })
  .superRefine(refineExpenseSpaceTaxonomy);

export const ExpenseSpaceUpdateInputSchema = z
  .object({
    ...ExpenseSpaceCommonFields,
    categories: z.array(ExpenseSpaceCategorySchema).min(1).max(100),
    expected_updated_at: z.string().datetime(),
  })
  .superRefine(refineExpenseSpaceTaxonomy);

const ExpenseSpaceTagsSchema = z
  .array(z.string().trim().min(1).max(50))
  .max(20)
  .default([])
  .transform((values) => {
    const seen = new Set<string>();
    return values.flatMap((value) => {
      const display = value.replace(/\s+/g, " ");
      const normalized = normalizeExpenseSpaceName(display);
      if (seen.has(normalized)) return [];
      seen.add(normalized);
      return [display];
    });
  });

const ExpenseSpaceReceiptAttachmentSchema = z.object({
  filename: SafeFilenameSchema,
  content_type: MimeTypeSchema,
  data: z.string().trim().min(1).max(7_000_000),
  size: z
    .number()
    .int()
    .min(0)
    .max(5 * 1024 * 1024),
});

const EXPENSE_SPACE_MAX_RECEIPTS = 10;
const EXPENSE_SPACE_MAX_RECEIPT_TOTAL_SIZE = 10 * 1024 * 1024;
const EXPENSE_SPACE_MAX_RECEIPT_TOTAL_DATA_LENGTH = 14 * 1024 * 1024;

const ExpenseSpaceReceiptsSchema = z
  .array(ExpenseSpaceReceiptAttachmentSchema)
  .max(
    EXPENSE_SPACE_MAX_RECEIPTS,
    `Attach at most ${EXPENSE_SPACE_MAX_RECEIPTS} receipts`,
  )
  .superRefine((receipts, context) => {
    const totalSize = receipts.reduce(
      (total, receipt) => total + receipt.size,
      0,
    );
    if (totalSize > EXPENSE_SPACE_MAX_RECEIPT_TOTAL_SIZE) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Combined receipt size must not exceed 10 MB",
      });
    }

    const totalDataLength = receipts.reduce(
      (total, receipt) => total + receipt.data.length,
      0,
    );
    if (totalDataLength > EXPENSE_SPACE_MAX_RECEIPT_TOTAL_DATA_LENGTH) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Combined receipt data is too large",
      });
    }
  });

const ExpenseSpaceEntryInputFields = {
  amount: z.number().positive("Amount must be greater than 0"),
  description: z.string().trim().min(2).max(200),
  paid_to: z.string().trim().min(1, "Paid to is required").max(120),
  category_id: z.string().uuid(),
  subcategory_id: z.string().uuid().optional(),
  date: CalendarDateSchema,
  payment_method: z
    .enum([
      "Cash",
      "Debit Card",
      "Credit Card",
      "Bank Transfer",
      "UPI",
      "Cheque",
      "Other",
    ])
    .optional(),
  reference: z.string().trim().min(1).max(120).optional(),
  notes: z.string().trim().min(1).max(2000).optional(),
  tags: ExpenseSpaceTagsSchema,
  receipt_url: z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  receipt: ExpenseSpaceReceiptAttachmentSchema.optional(),
  receipts: ExpenseSpaceReceiptsSchema.optional(),
};

export const ExpenseSpaceEntryInputSchema = z.object(
  ExpenseSpaceEntryInputFields,
);

export const ExpenseSpaceEntrySchema = z.object({
  space_key: z.string().uuid(),
  currency: CurrencyCodeSchema,
  ...ExpenseSpaceEntryInputFields,
});

export const ExpenseSpaceDocumentSchema = z.object({
  space_key: z.string().uuid(),
  filename: SafeFilenameSchema,
  content_type: MimeTypeSchema,
  data: z.string().trim().min(1, "Document data is required").max(7_000_000),
  size: z
    .number()
    .int()
    .min(0)
    .max(5 * 1024 * 1024),
});

export const ExpenseSpaceDocumentRenameSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(1, "Filename is required")
      .max(255)
      .refine(
        (filename) => !/[\\/\u0000-\u001F\u007F]/.test(filename),
        "Filename cannot contain path separators or control characters",
      ),
  })
  .strict();

// --- 3. BLOG POSTS ---
export const BlogPostSchema = z.object({
  title: z.string().trim().min(3, "Post title is required").max(200),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be URL-friendly")
    .max(200),
  content: z
    .string()
    .max(1000000)
    .refine((content) => content.trim().length > 0, "Post cannot be empty"),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  published_at: z.string().datetime().optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  excerpt: z.string().trim().max(280).optional(),
  cover_image_alt: z.string().trim().max(200).optional(),
  cover_image_url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048)
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  estimated_reading_time: z
    .number()
    .int()
    .min(1, "Estimated reading time must be at least 1 minute")
    .max(600, "Estimated reading time is unrealistically high")
    .optional(),
  seo_description: z
    .string()
    .trim()
    .max(160, "SEO description limit is 160 characters")
    .optional(),
});

// --- 4. RECURRING EXPENSES ---
export const RecurringExpenseSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  cost: z.number().positive("Cost must be greater than 0"),
  currency: CurrencyCodeSchema.default("USD"),
  billing_cycle: z.enum(["monthly", "yearly", "weekly", "daily", "quarterly"]),
  next_renewal_date: z.string().datetime("Must be a valid ISO Date"),
  category: z.string().trim().min(1, "Category is required").max(100),
  url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048, "Expense URL is too long")
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  is_active: z.boolean().default(true),
  auto_post: z.boolean().default(false),
  last_auto_post: z
    .object({
      period_key: z.string().trim().min(1).max(80),
      posted_at: z.string().datetime("Must be a valid ISO Date"),
    })
    .optional(),
  enable_reminders: z.boolean().default(true),
  notifications: NotificationPreferencesSchema.optional(),
  notes: z.string().trim().min(1).max(2000).optional(),
  order: z.number().int().min(0).optional(),
});

// --- 5. READING QUEUE ---
export const ReadingItemSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048)
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS"),
  title: z.string().trim().min(1, "Title is required").max(500),
  source_domain: z.string().trim().min(1).max(200).optional(),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  type: z
    .string()
    .trim()
    .min(1, "Type is required")
    .max(50, "Type is too long")
    .regex(
      /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/,
      "Type must be a lowercase slug using letters, numbers, hyphens, or underscores",
    )
    .default("article"),
  is_read: z.boolean().default(false),
  read_at: z.string().datetime().optional(),
  notes: z.string().trim().max(5000).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

// --- 6. BOOKSHELF ---
export const BookSchema = z.object({
  title: z.string().trim().min(1, "Book title is required").max(300),
  author: z.string().trim().min(1, "Author is required").max(200),
  isbn: z.string().trim().min(1).max(20).optional(),
  cover_url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048)
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  status: z
    .enum(["want_to_read", "reading", "completed", "abandoned"])
    .default("want_to_read"),
  total_pages: z
    .number()
    .int()
    .positive()
    .max(50000, "Total pages is unrealistically high")
    .optional(),
  current_page: z.number().int().min(0).default(0),
  rating: z.number().int().min(1).max(5).optional(),
  started_at: z.string().datetime().optional(),
  finished_at: z.string().datetime().optional(),
  summary: z.string().trim().min(1).max(5000).optional(),
  notes: z.string().trim().min(1).max(5000).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

// --- 7. IDEA DUMP ---
export const IdeaSchema = z.object({
  title: z.string().trim().min(1, "Idea title is required").max(200),
  description: z.string().trim().min(1).max(1000).optional(),
  notes: z.string().trim().min(1).max(5000).optional(),
  category: z.string().trim().min(1).max(50).optional(),
  status: z.enum(["raw", "exploring", "archived"]).default("raw"),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  promoted_to_portfolio: z.boolean().default(false),
  promoted_at: z.string().datetime().optional(),
  order: z.number().int().min(0).optional(),
});

// --- 8. HABIT TRACKER ---
const HabitSchema = z.object({
  name: z.string().trim().min(1, "Habit name is required").max(100),
  description: z.string().trim().min(1).max(500).optional(),
  frequency: z.enum(["daily", "weekly"]).default("daily"),
  target_count: z.number().int().positive().default(1),
  color: z
    .string()
    .regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "Invalid hex color code")
    .default("#10b981"),
  completions: z
    .array(
      z.object({
        date: CalendarDateSchema,
        count: z.number().int().min(0).default(1),
      }),
    )
    .max(3660, "Completions cannot exceed 10 years of daily entries")
    .default([]),
});

// --- SCHEMA REGISTRY EXPORT ---
// --- 9. COMPASS (KANBAN) ---
const CompassCommentSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  created_at: z.string().datetime(),
});

export const CompassTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(200),
  status: z
    .enum(["backlog", "in_progress", "review", "done"])
    .default("backlog"),
  description: z.string().trim().max(2000).optional(),
  comments: z.array(CompassCommentSchema).default([]),
  checklist: z
    .array(
      z.object({
        id: z
          .string()
          .uuid()
          .default(() => crypto.randomUUID()),
        text: z.string().trim().min(1).max(200),
        completed: z.boolean().default(false),
        description: z.string().trim().max(2000).optional(),
        comments: z.array(CompassCommentSchema).default([]),
      }),
    )
    .default([]),
  category_tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  priority: z.enum(["p1", "p2", "p3", "p4", "p5"]).default("p3"),
  target_date: z.string().datetime().optional(),
  links: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(100),
        url: HttpUrlSchema,
      }),
    )
    .max(50)
    .default([]),
});

// --- 10. EMI TRACKER ---
export const EmiLoanSchema = z.object({
  title: z.string().trim().min(1, "Loan title is required").max(200),
  lender_name: z
    .string()
    .trim()
    .min(1, "Bank / financier name is required")
    .max(200)
    .optional(),
  category: z
    .string()
    .trim()
    .min(1, "Category is required")
    .max(100)
    .default("Loan"),
  currency: CurrencyCodeSchema.default("INR"),

  principal: z.number().positive("Loan amount must be greater than 0"),
  tenure_months: z
    .number()
    .int()
    .positive("Tenure (months) must be greater than 0"),

  interest_type: z.enum(["fixed", "floating"]).default("fixed"),
  annual_interest_rate: z.number().min(0, "Interest rate cannot be negative"),

  // Explicitly asked + stored (authoritative for schedule)
  monthly_emi: z.number().positive("Monthly EMI must be greater than 0"),

  processing_fee_amount: z.number().min(0).optional(),
  processing_fee_percent: z
    .number()
    .min(0, "Processing fee percent cannot be negative")
    .max(100, "Processing fee percent cannot exceed 100")
    .optional(),
  processing_fee_financed: z.boolean().default(false),

  start_date: z.string().datetime("Must be a valid ISO date-time"),

  // Prefer due day for stable monthly generation (1–28 recommended)
  due_day_of_month: z.number().int().min(1).max(28).default(5),
  first_due_date: z.string().datetime().optional(),

  recast_strategy: z
    .enum(["keep_tenure_adjust_emi", "keep_emi_adjust_tenure"])
    .default("keep_tenure_adjust_emi"),
  rate_adjustments: z
    .array(
      z.object({
        effective_date: z.string().datetime("Must be a valid ISO date-time"),
        annual_interest_rate: z.number().min(0),
        note: z.string().trim().max(2000).optional(),
      }),
    )
    .default([]),

  payments: z
    .array(
      z.object({
        date: z.string().datetime("Must be a valid ISO date-time"),
        amount: z.number().positive(),
        kind: z.enum(["emi", "prepayment"]),
        note: z.string().trim().max(2000).optional(),
        receipt_url: z
          .string()
          .trim()
          .url()
          .max(2048, "Receipt URL is too long")
          .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
          .optional(),
      }),
    )
    .default([]),

  documents: z
    .array(
      z.object({
        type: z
          .enum(["sanction_letter", "noc", "interest_certificate", "other"])
          .default("other"),
        title: z.string().trim().min(1).max(200),
        url: z.string().trim().url().max(2048, "Document URL is too long"),
        issued_at: z.string().datetime().optional(),
        added_at: z
          .string()
          .datetime()
          .default(() => new Date().toISOString()),
      }),
    )
    .default([]),

  status: z.enum(["active", "closed", "archived"]).default("active"),
  closed_at: z.string().datetime().optional(),
});

// --- 11. CROP HISTORY ---
const CropHistoryNumberSchema = z
  .union([
    z.number(),
    z
      .string()
      .refine(
        (value) =>
          value === "" ||
          /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()),
        {
          message: "Must be a number or an empty value",
        },
      ),
  ])
  .pipe(z.coerce.number());

export const CropHistorySchema = z.object({
  crop_id: z.string().trim().min(1, "Crop ID is required").max(100),
  schedule_period: z
    .string()
    .trim()
    .min(1, "Schedule period is required")
    .max(100),
  // actual data records for each source { sourceId: { fieldId: value } }
  source_data: z
    .record(
      z.string(),
      z.record(z.string(), CropHistoryNumberSchema.optional()),
    )
    .default({}),
  // summary user-entered data for the period { fieldId: value }
  summary_data: z
    .record(z.string(), CropHistoryNumberSchema.optional())
    .default({}),
  notes: z.string().trim().max(2000).optional(),
});

export const CalendarEventSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(180),
    date: CalendarDateSchema.refine((date) => date >= "0001-01-01"),
    end_date: CalendarDateSchema,
    start: z.iso.time({ precision: -1 }).nullable(),
    end: z.iso.time({ precision: -1 }).nullable(),
    location: z.string().trim().max(250).default(""),
    notes: z.string().trim().max(2000).default(""),
  })
  .refine(
    ({ date, end_date, start, end }) =>
      end_date >= date &&
      ((start === null && end === null) ||
        (start !== null && end !== null && (date !== end_date || end > start))),
    "Choose a valid date range and an end time after the start.",
  );
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

export const ReminderSchema = z.strictObject({
  title: z.string().trim().min(1).max(180),
  notes: z.string().trim().max(2000).default(""),
  due_at: z.iso.datetime({ precision: 3 }),
  original_due_at: z.iso.datetime({ precision: 3 }).nullable().default(null),
  repeat: z.enum(["none", "daily", "weekly"]).default("none"),
  flagged: z.boolean().default(false),
  notify: z.boolean().default(false),
  // Zero means at the due time. Missing offsets keep legacy due-only alerts.
  alert_offsets_minutes: z
    .array(z.number().int().min(0).max(MAX_ALERT_MINUTES))
    .min(1)
    .max(MAX_ALERT_TIMES)
    .refine(
      (values) => new Set(values).size === values.length,
      "Duplicate alert times",
    )
    .optional(),
  repeat_alert_minutes: z
    .number()
    .int()
    .min(1)
    .max(MAX_ALERT_MINUTES)
    .optional(),
  channel_ids: z
    .array(ObjectIdStringSchema.toLowerCase())
    .min(1)
    .max(20)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate channels")
    .optional(),
  completed_at: z.iso.datetime({ precision: 3 }).nullable().default(null),
});
export type Reminder = z.infer<typeof ReminderSchema>;

export const TodoSchema = z.object({
  priority: z.enum(["low", "medium", "high"]).optional(),
  title: z.string().trim().min(1, "Task title is required").max(200),
  notes: z.string().trim().max(2000).optional(),
  due_date: z.string().datetime().optional(),
  completed: z.boolean().default(false),
  completed_at: z.string().datetime().optional(),
  order: z.number().int().min(0).optional(),
});

// --- 14. SHOPPING LIST MODULE ---
const ShoppingItemSchema = z.object({
  id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1, "Item name is required").max(100),
  quantity: z.string().trim().max(50).optional(),
  unit: z.string().trim().max(20).optional(),
  purchased: z.boolean().default(false),
});

export const ShoppingListSchema = z.object({
  title: z.string().trim().min(1, "List title is required").max(200),
  items: z.array(ShoppingItemSchema).default([]),
  is_completed: z.boolean().default(false),
  completed_at: z.string().datetime().optional(),
  notes: z.string().trim().max(2000).optional(),
});

// --- 12. RAIN TRACKER ---
export const RainAreaSchema = z.object({
  name: z.string().trim().min(1, "Area name is required").max(100),
  location: z.string().trim().max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  is_active: z.boolean().default(true),
});

export const RainEntrySchema = z.object({
  area_id: z.string().trim().min(1, "Area is required").max(100),
  rainfall_amount: z.number().min(0, "Rainfall cannot be negative"),
  rainfall_unit: z.enum(["mm", "cm", "in"]).default("mm"),
  date: z.string().datetime("Must be a valid ISO date-time"),
  notes: z.string().trim().max(2000).optional(),
  source: z.enum(["manual", "sensor", "imported"]).default("manual").optional(),
});

// --- 15. PORTFOLIO RESUME ---
const ResumeSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1, "Filename is required")
    .max(255)
    .refine(
      (filename) => !/[\\/\u0000-\u001F\u007F]/.test(filename),
      "Filename cannot contain path separators or control characters",
    ),
  content: z.string().min(1, "Resume content is required").max(10485760), // Base64 PDF data, 10MB limit
  is_active: z.boolean().default(false),
  uploaded_at: z
    .string()
    .datetime()
    .default(() => new Date().toISOString()),
});

// --- 16. AI USAGE TRACKER ---
export const AiProviderConfigSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  provider: z.enum(["openai", "anthropic"]),
  admin_api_key: z.string().trim().min(1, "Admin API key is required").max(500),
  plan: z.string().trim().max(100).optional(),
  monthly_budget: z.number().min(0).optional(),
  organization_name: z.string().trim().max(200).optional(),
  is_active: z.boolean().default(true),
  last_synced_at: z.string().datetime().optional(),
});

export const AiUsageSchema = z.object({
  provider: z.enum([
    "openai",
    "anthropic",
    "google",
    "mistral",
    "cohere",
    "perplexity",
    "groq",
    "together",
    "fireworks",
    "deepseek",
    "xai",
    "other",
  ]),
  provider_config_id: ObjectIdStringSchema.optional(),
  model: z.string().trim().min(1, "Model name is required").max(100),
  input_tokens: z.number().int().min(0).default(0),
  output_tokens: z.number().int().min(0).default(0),
  cache_read_tokens: z.number().int().min(0).default(0),
  cache_write_tokens: z.number().int().min(0).default(0),
  num_requests: z.number().int().min(0).default(0),
  cost: z.number().min(0, "Cost cannot be negative"),
  currency: CurrencyCodeSchema.default("USD"),
  date: z.string().datetime("Must be a valid ISO date-time"),
  bucket_width: z.enum(["1d", "1h"]).default("1d"),
  api_key_label: z.string().trim().max(100).optional(),
  session_label: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(2000).optional(),
  synced: z.boolean().default(false),
});

// --- 17. PERSONAL CRM (PEOPLE) ---
export const PersonSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  relationship: z
    .enum([
      "family",
      "friend",
      "colleague",
      "acquaintance",
      "mentor",
      "client",
      "other",
    ])
    .default("friend"),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters")
    .regex(
      /^\+?[0-9][0-9\s().-]{5,49}$/,
      "Phone number can only contain digits, spaces, parentheses, and dashes",
    )
    .max(50)
    .optional(),
  email: z
    .string()
    .trim()
    .email("Must be a valid email")
    .max(320, "Email is too long")
    .optional()
    .or(z.literal("")),
  company: z.string().trim().max(100).optional(),
  role: z.string().trim().max(100).optional(),
  birthday: CalendarDateSchema.optional(),
  avatar_url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048, "Avatar URL is too long")
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional()
    .or(z.literal("")),
  profile_pic: ProfilePicSchema.optional(),
  interests: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  notes: z.string().trim().max(5000).optional(),
  social_links: z.array(SocialLinkSchema).max(50).default([]),
  notifications: PersonNotificationPreferencesSchema.optional(),
  interactions: z
    .array(
      z.object({
        date: CalendarDateSchema,
        type: z
          .enum([
            "call",
            "meeting",
            "in_person",
            "message",
            "email",
            "gift",
            "other",
          ])
          .default("other"),
        note: z.string().trim().max(2000).optional(),
      }),
    )
    .default([]),
  last_contacted: CalendarDateSchema.optional(),
  is_favorite: z.boolean().default(false),
  documents: z
    .array(
      z.object({
        id: z.string().trim().min(1, "Document id is required").max(100),
        name: z.string().trim().min(1, "Document name is required").max(200),
        filename: SafeFilenameSchema,
        content_type: MimeTypeSchema,
        data: z
          .string()
          .trim()
          .min(1)
          .max(6_990_508, "Document exceeds the 5 MB limit"), // base64
        size: z
          .number()
          .int()
          .min(0)
          .max(5 * 1024 * 1024, "Document exceeds the 5 MB limit"),
        added_at: z
          .string()
          .datetime()
          .default(() => new Date().toISOString()),
      }),
    )
    .default([]),
});

// --- 18. VEHICLE MANAGER ---
export const VehicleSchema = z.object({
  name: z.string().trim().min(1, "Vehicle name is required").max(100),
  make: z
    .string()
    .trim()
    .min(1, "Make name is required if provided")
    .max(100)
    .optional(),
  model: z
    .string()
    .trim()
    .min(1, "Model name is required if provided")
    .max(100)
    .optional(),
  year: z
    .number()
    .int()
    .min(1886, "Year must be 1886 or later")
    .max(new Date().getFullYear() + 1, "Year cannot be too far in the future")
    .optional(),
  registration_number: z
    .string()
    .trim()
    .min(1, "Registration number is required if provided")
    .max(50)
    .optional(),
  color: z
    .string()
    .trim()
    .min(1, "Color is required if provided")
    .max(50)
    .optional(),
  fuel_type: z
    .enum(["petrol", "diesel", "electric", "hybrid", "cng", "lpg", "other"])
    .default("petrol"),
  odometer_reading: z.number().int().min(0).default(0),
  odometer_unit: z.enum(["km", "mi"]).default("km"),
  insurance_expiry: z.string().datetime().optional(),
  pollution_certificate_expiry: z.string().datetime().optional(),
  next_service_due: z.string().datetime().optional(),
  next_service_odometer: z.number().int().min(0).optional(),
  service_records: z
    .array(
      z.object({
        id: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .default(() => crypto.randomUUID()),
        date: z.string().datetime("Must be a valid ISO date-time"),
        type: z
          .enum([
            "routine",
            "repair",
            "inspection",
            "tire",
            "oil_change",
            "brake",
            "battery",
            "wash",
            "other",
          ])
          .default("routine"),
        description: z.string().trim().min(1).max(500),
        odometer: z.number().min(0).optional(),
        cost: z.number().min(0).optional(),
        currency: CurrencyCodeSchema.default("INR"),
        garage: z.string().trim().max(200).optional(),
        notes: z.string().trim().max(2000).optional(),
      }),
    )
    .default([]),
  fuel_logs: z
    .array(
      z.object({
        id: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .default(() => crypto.randomUUID()),
        date: z.string().datetime("Must be a valid ISO date-time"),
        quantity: z.number().positive(),
        fuel_unit: z.enum(["liters", "gallons"]).default("liters"),
        cost: z.number().min(0),
        currency: CurrencyCodeSchema.default("INR"),
        odometer: z.number().min(0).optional(),
        full_tank: z.boolean().default(true),
        station: z.string().trim().max(200).optional(),
      }),
    )
    .default([]),
  documents: z
    .array(
      z.object({
        id: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .default(() => crypto.randomUUID()),
        type: z
          .enum([
            "insurance",
            "registration",
            "pollution",
            "license",
            "warranty",
            "other",
          ])
          .default("other"),
        title: z.string().trim().min(1).max(200),
        expiry_date: z.string().datetime().optional(),
        notes: z.string().trim().max(2000).optional(),
      }),
    )
    .default([]),
  notes: z.string().trim().max(5000).optional(),
});

// --- 19. MAINTENANCE LOG ---
export const MaintenanceTaskSchema = z.object({
  name: z.string().trim().min(1, "Task name is required").max(200),
  description: z.string().trim().max(1000).optional(),
  category: z
    .enum([
      "home",
      "appliance",
      "vehicle",
      "electronics",
      "plumbing",
      "electrical",
      "hvac",
      "garden",
      "cleaning",
      "insurance",
      "subscription",
      "other",
    ])
    .default("home"),
  service_type: z.enum(["self", "managed"]).default("self"),
  frequency_months: z.number().int().positive().optional(), // recurring interval
  last_completed: IsoCalendarDateOrDateTimeSchema.optional(),
  next_due: IsoCalendarDateOrDateTimeSchema.optional(),
  estimated_cost: z.number().min(0).optional(), // only relevant for managed service_type
  currency: CurrencyCodeSchema.default("INR"),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  status: z
    .enum(["upcoming", "overdue", "completed", "skipped"])
    .default("upcoming"),
  is_recurring: z.boolean().default(true),
  reminder_enabled: z.boolean().default(true),
  history: z
    .array(
      z.object({
        id: z
          .string()
          .trim()
          .min(1, "History entry id is required")
          .max(100, "History entry id is too long")
          .default(() => crypto.randomUUID()),
        completed_at: z.string().datetime(), // ISO date
        cost: z.number().min(0).optional(),
        notes: z.string().trim().max(2000).optional(),
        vendor: z.string().trim().max(200).optional(),
      }),
    )
    .default([]),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  notes: z.string().trim().max(5000).optional(),
});

// --- 21. WHITEBOARD ---
export const WhiteboardNoteSchema = z.object({
  name: z.string().trim().min(1, "Whiteboard name is required").max(100),
  description: z.string().trim().max(1000).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  is_favorite: z.boolean().default(false),
  color_label: z
    .enum(["none", "red", "blue", "green", "yellow", "purple", "orange"])
    .default("none"),
  elements: z.unknown().default([]),
  app_state: z.unknown().default({}),
  files: z.unknown().default({}),
});

// --- 20. HEALTH PROFILES ---
const BillAttachmentContentTypeSchema = MimeTypeSchema.refine(
  (value) => value === "application/pdf" || IMAGE_MIME_TYPE_REGEX.test(value),
  "Only image files and PDFs are allowed",
);

const GenericAttachmentSchema = z.object({
  id: z.string().trim().min(1).max(100),
  filename: SafeFilenameSchema,
  content_type: MimeTypeSchema,
  data: z
    .string()
    .trim()
    .min(1, "Attachment data is required")
    .max(6_990_508, "Attachment exceeds the 5 MB limit"), // base64
  size: z
    .number()
    .int()
    .min(0)
    .max(5 * 1024 * 1024, "Attachment exceeds the 5 MB limit"),
  uploaded_at: z
    .string()
    .datetime()
    .default(() => new Date().toISOString()),
});

export const BillAttachmentSchema = GenericAttachmentSchema.extend({
  content_type: BillAttachmentContentTypeSchema,
});

export const HealthProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  type: z.enum(["self", "family", "pet"]).default("self"),
  relation: z.string().trim().max(100).optional(),
  date_of_birth: z.string().datetime().optional(),
  blood_group: z
    .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "unknown"])
    .default("unknown"),
  gender: z.enum(["male", "female", "other"]).optional(),
  avatar_url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048, "Avatar URL is too long")
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  cover_position: z.number().min(0).max(100).optional(),
  profile_pic: ProfilePicSchema.optional(),
  emergency_contact: z.string().trim().max(200).optional(),
  insurance_info: z.string().trim().max(500).optional(),
  allergies: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  conditions: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(100),
        name: z.string().trim().min(1).max(200),
        diagnosed_date: z.string().datetime().optional(),
        status: z.enum(["active", "managed", "resolved"]).default("active"),
        notes: z.string().trim().max(2000).optional(),
      }),
    )
    .default([]),
  medications: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(100),
        name: z.string().trim().min(1).max(200),
        dosage: z.string().trim().max(100).optional(),
        prescribed_by: z.string().trim().max(200).optional(),
        start_date: z.string().datetime().optional(),
        end_date: z.string().datetime().optional(),
        refill_date: z.string().datetime().optional(),
        status: z
          .enum(["active", "completed", "discontinued"])
          .default("active"),
        notes: z.string().trim().max(2000).optional(),
      }),
    )
    .default([]),
  vaccinations: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(100),
        name: z.string().trim().min(1).max(200),
        date_administered: z.string().datetime(),
        next_due: z.string().datetime().optional(),
        provider: z.string().trim().max(200).optional(),
        batch_number: z.string().trim().max(100).optional(),
        notes: z.string().trim().max(2000).optional(),
        dose_label: z.string().trim().max(100).optional(),
        repeat_interval_months: z
          .union([z.literal(1), z.literal(3), z.literal(6), z.literal(12)])
          .optional(),
        reminder_enabled: z.boolean().optional(),
        reminder_offsets_days: z
          .array(z.number().int().min(0).max(3650))
          .max(10)
          .optional(),
        attachments: z.array(BillAttachmentSchema).max(50).optional(),
        series_id: z.string().trim().min(1).max(100).optional(),
        campaign_id: z.string().trim().min(1).max(100).optional(),
      }),
    )
    .default([]),
  visits: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(100),
        date: z.string().datetime(),
        type: z
          .enum([
            "checkup",
            "consultation",
            "emergency",
            "surgery",
            "lab_test",
            "follow_up",
            "dental",
            "eye",
            "other",
          ])
          .default("checkup"),
        doctor: z.string().trim().max(200).optional(),
        facility: z.string().trim().max(200).optional(),
        diagnosis: z.string().trim().max(500).optional(),
        prescription: z.string().trim().max(2000).optional(),
        cost: z.number().min(0).optional(),
        currency: CurrencyCodeSchema.default("INR"),
        notes: z.string().trim().max(5000).optional(),
      }),
    )
    .default([]),
  lab_results: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(100),
        date: z.string().datetime(),
        test_name: z.string().trim().min(1).max(200),
        value: z.string().trim().min(1).max(100),
        unit: z.string().trim().max(50).optional(),
        reference_range: z.string().trim().max(100).optional(),
        status: z.enum(["normal", "borderline", "abnormal"]).default("normal"),
        notes: z.string().trim().max(2000).optional(),
      }),
    )
    .default([]),
  measurements: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(100),
        date: z.string().datetime(),
        height_cm: z.number().positive().optional(),
        weight_kg: z.number().positive().optional(),
        notes: z.string().trim().max(1000).optional(),
      }),
    )
    .default([]),
  documents: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(100),
        type: z
          .enum([
            "prescription",
            "bill",
            "lab_report",
            "discharge_summary",
            "insurance",
            "imaging",
            "other",
          ])
          .default("other"),
        title: z.string().trim().min(1).max(200),
        date: z.string().datetime().optional(),
        notes: z.string().trim().max(5000).optional(),
        attachments: z.array(GenericAttachmentSchema).default([]),
      }),
    )
    .default([]),
  notes: z.string().trim().max(5000).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

// --- 22. DECKS ---
export const DeckFields = z.object({
  title: z.string().trim().min(1, "Deck title is required").max(200),
  description: z.string().trim().max(1000).optional(),
  format: z.enum(deckFormats).default("url"),
  visibility: z.enum(["public", "private", "link_only"]).default("private"),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  author: z.string().trim().min(1).max(100).optional(),
  topic: z.string().trim().min(1).max(100).optional(),
  folder: z.string().trim().min(1).max(100).optional(),
  deck_url: z
    .string()
    .trim()
    .url()
    .max(DeckUrlMaxLength, "Deck URL or upload data is too large")
    .optional(),
  file_name: z.string().trim().min(1).max(255).optional(),
  file_size: z.number().int().min(0).optional(),
  thumbnail_url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(500, "Thumbnail URL is too long")
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  embed_enabled: z.boolean().default(false),
});

export const DeckSchema = DeckFields.refine(
  (deck) => deck.format !== "marp" || !!readMarkdown(deck.deck_url).trim(),
  {
    path: ["deck_url"],
    message:
      "Marp requires non-empty UTF-8 Markdown up to 10 MB as a base64 data URL.",
  },
);

export const BillSchema = z.object({
  name: z.string().trim().min(1, "Bill name is required").max(200),
  bill_date: z.string().datetime("Must be a valid ISO date-time"),
  amount: z.number().nonnegative("Amount cannot be negative").optional(),
  currency: CurrencyCodeSchema.default("INR"),
  description: z.string().trim().min(1).max(1000).optional(),
  notes: z.string().trim().min(1).max(5000).optional(),
  folder_id: ObjectIdStringSchema.optional(),
  attachments: z.array(BillAttachmentSchema).max(50).default([]),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

export const BillFolderSchema = z.object({
  name: z.string().trim().min(1, "Folder name is required").max(100),
  parent_id: ObjectIdStringSchema.optional(),
  color: z
    .string()
    .trim()
    .regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "Invalid hex color")
    .optional(),
});

// --- 23. WARRANTY ---
const WarrantyCoverageSchema = z
  .object({
    id: z.string().uuid(),
    archived: z.boolean().default(false),
    label: z.string().trim().min(1, "Coverage label is required").max(120),
    type: z
      .enum(["manufacturer", "component", "extended", "seller", "other"])
      .default("manufacturer"),
    provider: z.string().trim().max(200).optional(),
    policy_number: z.string().trim().max(200).optional(),
    start_date: CalendarDateSchema.optional(),
    end_date: CalendarDateSchema.optional(),
    coverage_notes: z.string().trim().max(3000).optional(),
    exclusions: z.string().trim().max(3000).optional(),
    reminder_enabled: z.boolean().default(true),
    reminder_offsets_days: z
      .array(z.number().int().min(0).max(365))
      .min(1)
      .max(10)
      .default([7, 30])
      .transform((offsets) => [...offsets].sort((left, right) => left - right)),
  })
  .superRefine((coverage, context) => {
    if (
      coverage.start_date &&
      coverage.end_date &&
      coverage.end_date < coverage.start_date
    ) {
      context.addIssue({
        code: "custom",
        path: ["end_date"],
        message: "Coverage end date cannot be before its start date",
      });
    }
    if (
      new Set(coverage.reminder_offsets_days).size !==
      coverage.reminder_offsets_days.length
    ) {
      context.addIssue({
        code: "custom",
        path: ["reminder_offsets_days"],
        message: "Reminder offsets must be unique",
      });
    }
  });

const WarrantyServiceSchema = z.object({
  id: z.string().uuid(),
  archived: z.boolean().default(false),
  date: CalendarDateSchema,
  type: z
    .enum(["repair", "routine", "inspection", "replacement", "other"])
    .default("repair"),
  description: z
    .string()
    .trim()
    .min(1, "Service description is required")
    .max(1000),
  provider: z.string().trim().max(200).optional(),
  reference_number: z.string().trim().max(200).optional(),
  cost: z.number().finite().nonnegative().optional(),
  currency: CurrencyCodeSchema.default("INR"),
  covered_by_warranty: z.boolean().default(false),
  notes: z.string().trim().max(3000).optional(),
});

const WarrantyBillLinkSchema = z.object({
  id: z.string().uuid(),
  bill_id: ObjectIdStringSchema.nullable(),
  name_snapshot: z.string().trim().min(1).max(200),
});

const WarrantySupportSchema = z.object({
  name: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(100).optional(),
  email: z.string().trim().email().max(254).optional(),
  url: z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  instructions: z.string().trim().max(3000).optional(),
});

const WarrantyItemFields = {
  name: z.string().trim().min(1, "Item name is required").max(200),
  category: z
    .enum(["appliance", "electronics", "computer", "mobile", "home", "other"])
    .default("other"),
  brand: z.string().trim().max(200).optional(),
  model: z.string().trim().max(200).optional(),
  serial_number: z.string().trim().max(200).optional(),
  seller: z.string().trim().max(200).optional(),
  location: z.string().trim().max(120).optional(),
  purchase_date: CalendarDateSchema.optional(),
  purchase_price: z.number().finite().nonnegative().optional(),
  order_number: z.string().trim().max(200).optional(),
  currency: CurrencyCodeSchema.default("INR"),
  ownership_status: z.enum(["owned", "sold", "retired"]).default("owned"),
  support: WarrantySupportSchema.optional(),
  notes: z.string().trim().max(5000).optional(),
  coverages: z.array(WarrantyCoverageSchema).max(30).default([]),
  service_history: z.array(WarrantyServiceSchema).max(200).default([]),
};

function hasUniqueIds(records: Array<{ id: string }>) {
  return new Set(records.map((record) => record.id)).size === records.length;
}

export const WarrantyItemSchema = z
  .object({
    warranty_key: z.string().uuid(),
    revision: z.number().int().positive(),
    archived: z.boolean().default(false),
    ...WarrantyItemFields,
    linked_bills: z.array(WarrantyBillLinkSchema).max(20).default([]),
  })
  .superRefine((item, context) => {
    if (!hasUniqueIds(item.coverages)) {
      context.addIssue({
        code: "custom",
        path: ["coverages"],
        message: "Coverage IDs must be unique",
      });
    }
    if (!hasUniqueIds(item.service_history)) {
      context.addIssue({
        code: "custom",
        path: ["service_history"],
        message: "Service IDs must be unique",
      });
    }
    if (!hasUniqueIds(item.linked_bills)) {
      context.addIssue({
        code: "custom",
        path: ["linked_bills"],
        message: "Bill link IDs must be unique",
      });
    }
    const billIds = item.linked_bills
      .map((link) => link.bill_id)
      .filter((billId): billId is string => Boolean(billId));
    if (new Set(billIds).size !== billIds.length) {
      context.addIssue({
        code: "custom",
        path: ["linked_bills"],
        message: "Bills can only be linked once",
      });
    }
  });

export const WarrantyItemInputSchema = z
  .object({
    ...WarrantyItemFields,
    linked_bill_ids: z.array(ObjectIdStringSchema).max(20).default([]),
    removed_bill_link_ids: z.array(z.string().uuid()).max(20).default([]),
  })
  .strict()
  .superRefine((item, context) => {
    if (!hasUniqueIds(item.coverages)) {
      context.addIssue({
        code: "custom",
        path: ["coverages"],
        message: "Coverage IDs must be unique",
      });
    }
    if (!hasUniqueIds(item.service_history)) {
      context.addIssue({
        code: "custom",
        path: ["service_history"],
        message: "Service IDs must be unique",
      });
    }
    if (new Set(item.linked_bill_ids).size !== item.linked_bill_ids.length) {
      context.addIssue({
        code: "custom",
        path: ["linked_bill_ids"],
        message: "Bills can only be linked once",
      });
    }
    if (
      new Set(item.removed_bill_link_ids).size !==
      item.removed_bill_link_ids.length
    ) {
      context.addIssue({
        code: "custom",
        path: ["removed_bill_link_ids"],
        message: "Bill links can only be removed once",
      });
    }
  });

export const WarrantyDocumentSchema = z
  .object({
    warranty_key: z.string().uuid(),
    filename: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .refine(
        (filename) => !/[\\/\u0000-\u001F\u007F]/.test(filename),
        "Filename cannot contain path separators or control characters",
      ),
    content_type: MimeTypeSchema,
    data: z.string().min(1).max(6_990_508),
    size: z
      .number()
      .int()
      .min(1)
      .max(5 * 1024 * 1024),
    kind: z
      .enum([
        "invoice",
        "warranty",
        "manual",
        "service_receipt",
        "photo",
        "other",
      ])
      .default("other"),
    coverage_id: z.string().uuid().optional(),
    service_id: z.string().uuid().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .superRefine((document, context) => {
    if (document.coverage_id && document.service_id) {
      context.addIssue({
        code: "custom",
        path: ["service_id"],
        message: "A document can be associated with either coverage or service",
      });
    }
  });

export const WarrantyDocumentRenameSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Filename is required")
      .max(255)
      .refine(
        (name) => !/[\\/\u0000-\u001F\u007F]/.test(name),
        "Filename cannot contain path separators or control characters",
      ),
  })
  .strict();

// --- 23. SYSTEM CONFIG ---
export const SystemUpdateSchema = z
  .object({
    active_theme: AppThemeSchema.optional(),
    color_mode: z.enum(["light", "dark"]).optional(),
    site_title: z.string().trim().min(1).max(100).optional(),
    site_icon: z
      .string()
      .trim()
      .min(1)
      .refine(
        validSiteIcon,
        "Use a URL up to 200 characters or a supported image up to 500 KiB.",
      )
      .optional(),
    bio: z.string().trim().max(1000).optional(),
    moduleRegistry: z
      .record(
        z.string(),
        z.object({ enabled: z.boolean(), isPublic: z.boolean() }),
      )
      .optional(),
    dashboardSettings: DashboardSettingsSchema.optional(),
    widgetRegistry: z.record(z.string(), z.boolean()).optional(),
    moduleOrder: z
      .array(z.string().trim().min(1, "Module slug is required").max(100))
      .optional(),
    orderingStrategy: z.enum(["custom", "name", "visits"]).optional(),
    visitSortScope: z.enum(["admin", "public", "all"]).optional(),
  })
  .catchall(z.unknown());

export const MetricEventSchema = z.object({
  path: z
    .string()
    .trim()
    .min(1, "Path is required")
    .max(400, "Path is too long")
    .regex(/^\//, "Path must start with a slash")
    .refine(
      (path) =>
        [...path].every(
          (char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127,
        ),
      "Path cannot contain control characters",
    )
    .default("/"),
  module: z
    .string()
    .trim()
    .min(1, "Module is required")
    .max(100, "Module is too long")
    .regex(
      /^[a-z0-9_-]+$/,
      "Module should only include lowercase letters, numbers, underscores, and dashes",
    )
    .default("core"),
  action: z
    .string()
    .trim()
    .min(1, "Action is required")
    .max(50, "Action is too long")
    .regex(
      /^[a-z0-9_-]+$/,
      "Action should only include lowercase letters, numbers, underscores, and dashes",
    )
    .default("view"),
  label: z.string().trim().max(200).nullable().optional(),
  value: z.number().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  referrer: z.string().trim().max(500).nullable().optional(),
  device_type: z
    .enum(["mobile", "tablet", "desktop", "unknown"])
    .default("unknown"),
  is_admin: z.boolean().default(false),
});

const CalculatorProfileSchema = z
  .object({
    enabledCategories: z.record(z.string(), z.boolean()).default({}),
    enabledCalculators: z.record(z.string(), z.boolean()).default({}),
  })
  .catchall(z.unknown());

export const BingeItemSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  type: z.enum(["movie", "series", "documentary", "anime"]).default("movie"),
  status: z
    .enum(["to_watch", "watching", "completed", "dropped"])
    .default("to_watch"),
  rating: z.number().int().min(1).max(10).optional(),
  notes: z.string().trim().max(5000).optional(),
  genre: z.string().trim().max(100).optional(),
  platform: z.string().trim().max(100).optional(),
  year: z.number().int().min(1900).max(2100).optional(),
  poster_url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(500)
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  recommended_by: z.string().trim().max(100).optional(),
  rewatched: z.boolean().default(false),
  rewatch_count: z.number().int().min(0).max(999).default(0),
  current_season: z.number().int().min(1).max(999).optional(),
  current_episode: z.number().int().min(1).max(10000).optional(),
  total_seasons: z.number().int().min(1).max(999).optional(),
});

// --- 24. WISHLIST ---
export const WishlistListSchema = z.object({
  icon: z.enum(FOLDER_ICONS).optional(),
  color: z.enum(FOLDER_COLORS).optional(),
  title: z.string().trim().min(1, "List title is required").max(120),
  description: z.string().trim().max(500).optional(),
  occasion: z.string().trim().max(80).optional(),
  target_date: CalendarDateSchema.optional(),
  budget: z.number().nonnegative("Budget cannot be negative").optional(),
  currency: CurrencyCodeSchema.default("USD"),
  is_archived: z.boolean().default(false),
});

export const WishlistItemSchema = z.object({
  reminder_date: CalendarDateSchema.optional(),
  list_id: ObjectIdStringSchema.optional(),
  title: z.string().trim().min(1, "Item title is required").max(200),
  status: z.enum(["wanted", "purchased", "archived"]).default("wanted"),
  priority: z.enum(["low", "medium", "high", "must_have"]).default("medium"),
  category: z
    .string()
    .trim()
    .min(1, "Category is required")
    .max(80)
    .default("General"),
  price: z.number().nonnegative("Price cannot be negative").optional(),
  target_price: z
    .number()
    .nonnegative("Target price cannot be negative")
    .optional(),
  currency: CurrencyCodeSchema.default("USD"),
  purchased_price: z
    .number()
    .nonnegative("Purchased price cannot be negative")
    .optional(),
  purchased_at: IsoCalendarDateOrDateTimeSchema.optional(),
  target_date: CalendarDateSchema.optional(),
  url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048)
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  image_url: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .max(2048)
    .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS")
    .optional(),
  store: z.string().trim().max(100).optional(),
  recipient: z.string().trim().max(100).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(15).default([]),
  notes: z.string().trim().max(2000).optional(),
});

export const SchemaRegistry: Record<string, z.ZodTypeAny> = {
  expense: ExpenseSchema,
  expense_space: ExpenseSpaceSchema,
  expense_space_entry: ExpenseSpaceEntrySchema,
  expense_space_document: ExpenseSpaceDocumentSchema,
  blog_post: BlogPostSchema,
  portfolio_profile: PortfolioProfileSchema,
  recurring_expense: RecurringExpenseSchema,
  reading_item: ReadingItemSchema,
  book: BookSchema,
  idea: IdeaSchema,
  habit: HabitSchema,
  calculator_profile: CalculatorProfileSchema,
  metric: MetricEventSchema,
  compass_task: CompassTaskSchema,
  emi_loan: EmiLoanSchema,
  lending_loan: LendingLoanSchema,
  crop_history: CropHistorySchema,
  rain_area: RainAreaSchema,
  rain_entry: RainEntrySchema,
  calendar_event: CalendarEventSchema,
  reminder: ReminderSchema,
  todo: TodoSchema,
  shopping_list: ShoppingListSchema,
  portfolio_resume: ResumeSchema,
  ai_usage: AiUsageSchema,
  person: PersonSchema,
  vehicle: VehicleSchema,
  place: PlaceSchema,
  maintenance_task: MaintenanceTaskSchema,
  health_profile: HealthProfileSchema,
  [FITNESS_BCA]: FitnessBcaSchema,
  [FITNESS_WEIGH_IN]: FitnessWeighInSchema,
  [FITNESS_WORKOUT]: FitnessWorkoutSchema,
  journal_entry: JournalSchema,
  note: NoteSchema,
  whiteboard_note: WhiteboardNoteSchema,
  binge_item: BingeItemSchema,
  deck: DeckSchema,
  bill: BillSchema,
  bill_folder: BillFolderSchema,
  insurance_policy: PolicySchema,
  insurance_file: InsuranceFileSchema,
  warranty_item: WarrantyItemSchema,
  warranty_document: WarrantyDocumentSchema,
  trip: TripSchema,
  wishlist_list: WishlistListSchema,
  wishlist_item: WishlistItemSchema,
};
