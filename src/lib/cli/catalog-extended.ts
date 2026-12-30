/**
 * Extended CLI catalog resources (all remaining LifeOS modules activated end-to-end).
 */

import { FORMATS as deckFormats } from "@/modules/slides/types";
import { z } from "zod";
import type { CliActionDescriptor, CliResourceDescriptor } from "./types";
import {
  AiLimitsInputSchema,
  AiProviderSummariesInputSchema,
  AiSyncInputSchema,
  AiUsageCreateInputSchema,
  AiUsageUpdateInputSchema,
} from "./adapters/ai-usage";
import {
  AnalyticsCreateInputSchema,
  AnalyticsSummaryInputSchema,
  AnalyticsUpdateInputSchema,
} from "./adapters/analytics";
import {
  BillCreateInputSchema,
  BillFolderCreateInputSchema,
  BillFolderMoveInputSchema,
  BillFolderUpdateInputSchema,
  BillMoveInputSchema,
  BillUpdateInputSchema,
} from "./adapters/bills";
import { CalculatorComputeInputSchema } from "./adapters/calculators";
import {
  EmiCreateInputSchema,
  EmiPaymentInputSchema,
  EmiPrepaymentInputSchema,
  EmiRateChangeInputSchema,
  EmiSimulateInputSchema,
  EmiUpdateInputSchema,
} from "./adapters/emi-tracker";
import {
  CliExpenseSpaceAnalyticsInputSchema,
  CliExpenseSpaceCreateInputSchema,
  CliExpenseSpaceEntryCreateInputSchema,
  CliExpenseSpaceEntryUpdateInputSchema,
  CliExpenseSpaceUpdateInputSchema,
} from "./adapters/expense-spaces";
import {
  LendingCreateInputSchema,
  LendingRepayInputSchema,
  LendingUpdateInputSchema,
} from "./adapters/lending";
import {
  PortfolioCreateInputSchema,
  PortfolioInitializeInputSchema,
  PortfolioUpdateInputSchema,
} from "./adapters/portfolio";
import {
  RecurringExpenseCreateInputSchema,
  RecurringExpenseUpdateInputSchema,
  RecurringReorderInputSchema,
  RecurringShiftInputSchema,
} from "./adapters/recurring-expenses";
import {
  ShoppingAddItemInputSchema,
  ShoppingCheckItemInputSchema,
  ShoppingCreateInputSchema,
  ShoppingRemoveItemInputSchema,
  ShoppingUpdateInputSchema,
  ShoppingUpdateItemInputSchema,
} from "./adapters/shopping-list";
import {
  SlidesCreateInputSchema,
  SlidesLinkInputSchema,
  SlidesUpdateInputSchema,
  SlidesUploadInputSchema,
  SlidesVisibilityInputSchema,
} from "./adapters/slides";
import {
  VehicleAddEntryInputSchema,
  VehicleCreateInputSchema,
  VehicleRemoveEntryInputSchema,
  VehicleUpdateEntryInputSchema,
  VehicleUpdateInputSchema,
} from "./adapters/vehicle";
import {
  WarrantyCreateInputSchema,
  WarrantyUpdateInputSchema,
} from "./adapters/warranty";

function toJsonSchema(
  schema: z.ZodTypeAny,
): Record<string, unknown> | undefined {
  try {
    return z.toJSONSchema(schema, {
      unrepresentable: "any",
    }) as unknown as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function availableCrudActions(options: {
  resource: string;
  tableColumns: string[];
  filters: CliActionDescriptor["filters"];
  createSchema: z.ZodTypeAny;
  updateSchema: z.ZodTypeAny;
  listExample: string;
  requiredModules?: string[];
}): CliActionDescriptor[] {
  return [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: options.tableColumns,
      filters: options.filters,
      examples: [
        { title: `List ${options.resource}`, command: options.listExample },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
    },
    {
      name: "create",
      verb: "create",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(options.createSchema),
      requiredModules: options.requiredModules,
    },
    {
      name: "update",
      verb: "update",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(options.updateSchema),
    },
    {
      name: "delete",
      verb: "delete",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "value",
      state: "available",
    },
  ];
}

export const portfolioResource: CliResourceDescriptor = {
  name: "portfolio",
  owner: "portfolio",
  contentType: "portfolio_profile",
  summary:
    "Profile, skills, projects, experience, highlights, and public links.",
  actions: [
    ...availableCrudActions({
      resource: "portfolio",
      tableColumns: [
        "id",
        "payload.full_name",
        "payload.hero_title",
        "payload.available_for_hire",
        "is_public",
        "updated_at",
      ],
      filters: [
        {
          name: "available_for_hire",
          description: "Filter by availability flag",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "search",
          description:
            "Search across name, hero title, sub-headline, bio, skills, social links, projects, experience, and highlights",
          type: "string",
        },
      ],
      createSchema: PortfolioCreateInputSchema,
      updateSchema: PortfolioUpdateInputSchema,
      listExample: "lifeos list portfolio --format json",
    }),
    {
      name: "initialize",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(PortfolioInitializeInputSchema),
      examples: [
        {
          title: "Initialize singleton portfolio profile",
          command:
            'lifeos run portfolio initialize --input \'{"hero_title":"Full Stack Engineer"}\'',
        },
      ],
    },
  ],
};

export const recurringExpensesResource: CliResourceDescriptor = {
  name: "recurring-expenses",
  owner: "recurring-expenses",
  contentType: "recurring_expense",
  summary: "Subscriptions, bills, and repeating monthly charges.",
  actions: [
    ...availableCrudActions({
      resource: "recurring-expenses",
      tableColumns: [
        "id",
        "payload.name",
        "payload.cost",
        "payload.currency",
        "payload.billing_cycle",
        "payload.next_renewal_date",
        "payload.is_active",
        "payload.order",
      ],
      filters: [
        {
          name: "active",
          description: "Filter by active state",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "cycle",
          description: "Filter by billing cycle",
          type: "enum",
          values: ["monthly", "yearly", "weekly", "daily", "quarterly"],
        },
        {
          name: "category",
          description: "Exact category match",
          type: "string",
        },
        { name: "currency", description: "ISO currency code", type: "string" },
        {
          name: "auto_post",
          description: "Filter by auto_post",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "search",
          description: "Search name, category, notes, url",
          type: "string",
        },
      ],
      createSchema: RecurringExpenseCreateInputSchema,
      updateSchema: RecurringExpenseUpdateInputSchema,
      listExample:
        "lifeos list recurring-expenses --filter active true --format json",
    }),
    {
      name: "renew",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
    },
    {
      name: "undo-renew",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
    },
    {
      name: "shift-renewal",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(RecurringShiftInputSchema),
    },
    {
      name: "duplicate",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
    },
    {
      name: "reorder",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "value",
      state: "available",
      inputSchema: toJsonSchema(RecurringReorderInputSchema),
    },
  ],
};

export const expenseSpacesResource: CliResourceDescriptor = {
  name: "expense-spaces",
  owner: "expense-spaces",
  contentType: "expense_space",
  summary: "Independent project and life-event expense trackers.",
  actions: [
    ...availableCrudActions({
      resource: "expense-spaces",
      tableColumns: [
        "id",
        "payload.name",
        "payload.currency",
        "payload.status",
        "payload.number_format",
        "updated_at",
      ],
      filters: [
        {
          name: "status",
          description: "Space status",
          type: "enum",
          values: ["active", "archived", "all"],
        },
        { name: "currency", description: "ISO currency code", type: "string" },
        {
          name: "search",
          description: "Search name and description",
          type: "string",
        },
      ],
      createSchema: CliExpenseSpaceCreateInputSchema,
      updateSchema: CliExpenseSpaceUpdateInputSchema,
      listExample:
        "lifeos list expense-spaces --filter status active --format json",
    }),
    {
      name: "analytics",
      verb: "run",
      mode: "read",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(CliExpenseSpaceAnalyticsInputSchema),
    },
    {
      name: "report-download",
      verb: "run",
      mode: "read",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
    },
  ],
};

export const expenseSpaceEntriesResource: CliResourceDescriptor = {
  name: "expense-spaces.entries",
  owner: "expense-spaces",
  contentType: "expense_space_entry",
  summary: "Entries inside an expense space.",
  actions: availableCrudActions({
    resource: "expense-spaces.entries",
    tableColumns: [
      "id",
      "payload.date",
      "payload.description",
      "payload.paid_to",
      "payload.amount",
      "payload.currency",
      "payload.payment_method",
    ],
    filters: [
      {
        name: "space_id",
        description: "Parent space id or space_key",
        type: "string",
      },
      { name: "category_id", description: "Category UUID", type: "string" },
      {
        name: "subcategory_id",
        description: "Subcategory UUID",
        type: "string",
      },
      {
        name: "payment_method",
        description: "Payment method",
        type: "enum",
        values: [
          "Cash",
          "Debit Card",
          "Credit Card",
          "Bank Transfer",
          "UPI",
          "Cheque",
          "Other",
        ],
      },
      { name: "paid_to", description: "Exact payee match", type: "string" },
      { name: "from", description: "Start date (YYYY-MM-DD)", type: "date" },
      { name: "to", description: "End date (YYYY-MM-DD)", type: "date" },
      {
        name: "search",
        description: "Search description, payee, reference, tags",
        type: "string",
      },
    ],
    createSchema: CliExpenseSpaceEntryCreateInputSchema,
    updateSchema: CliExpenseSpaceEntryUpdateInputSchema,
    listExample: "lifeos list expense-spaces.entries --format json",
  }),
};

export const emiTrackerResource: CliResourceDescriptor = {
  name: "emi-tracker",
  owner: "emi-tracker",
  contentType: "emi_loan",
  summary: "Manage loans, EMIs, payoff schedules, and balances.",
  actions: [
    ...availableCrudActions({
      resource: "emi-tracker",
      tableColumns: [
        "id",
        "payload.title",
        "payload.lender_name",
        "payload.currency",
        "payload.principal",
        "payload.monthly_emi",
        "payload.annual_interest_rate",
        "payload.status",
      ],
      filters: [
        {
          name: "status",
          description: "Loan status",
          type: "enum",
          values: ["active", "closed", "archived"],
        },
        {
          name: "interest_type",
          description: "Interest rate type",
          type: "enum",
          values: ["fixed", "floating"],
        },
        { name: "category", description: "Loan category", type: "string" },
        {
          name: "search",
          description: "Search title, lender, category",
          type: "string",
        },
      ],
      createSchema: EmiCreateInputSchema,
      updateSchema: EmiUpdateInputSchema,
      listExample:
        "lifeos list emi-tracker --filter status active --format json",
    }),
    {
      name: "schedule",
      verb: "run",
      mode: "read",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Compute amortization schedule",
          command: 'lifeos run emi-tracker schedule "$loan_id" --format json',
        },
      ],
    },
    {
      name: "simulate",
      verb: "run",
      mode: "read",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(EmiSimulateInputSchema),
      examples: [
        {
          title: "Simulate extra monthly payment",
          command:
            'printf \'{"extra_monthly":5000}\' | lifeos run emi-tracker simulate "$loan_id" --input -',
        },
      ],
    },
    {
      name: "record-payment",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(EmiPaymentInputSchema),
      examples: [
        {
          title: "Record a scheduled EMI payment",
          command:
            'printf \'{"date":"2026-12-05"}\' | lifeos run emi-tracker record-payment "$loan_id" --version "$version" --input -',
        },
      ],
    },
    {
      name: "record-prepayment",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(EmiPrepaymentInputSchema),
      examples: [
        {
          title: "Record a loan prepayment",
          command:
            'printf \'{"amount":50000,"date":"2026-12-10"}\' | lifeos run emi-tracker record-prepayment "$loan_id" --version "$version" --input -',
        },
      ],
    },
    {
      name: "record-rate-change",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(EmiRateChangeInputSchema),
      examples: [
        {
          title: "Record a floating interest rate change",
          command:
            'printf \'{"effective_date":"2026-12-01","annual_interest_rate":8.25}\' | lifeos run emi-tracker record-rate-change "$loan_id" --version "$version" --input -',
        },
      ],
    },
    {
      name: "export-schedule",
      verb: "run",
      mode: "read",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Export loan schedule as CSV",
          command:
            'lifeos run emi-tracker export-schedule "$loan_id" --format json',
        },
      ],
    },
  ],
};

export const lendingResource: CliResourceDescriptor = {
  name: "lending",
  owner: "lending",
  contentType: "lending_loan",
  summary: "Track money lent to People contacts and repayments.",
  actions: [
    ...availableCrudActions({
      resource: "lending",
      tableColumns: [
        "id",
        "payload.borrower_name",
        "payload.principal",
        "payload.lent_on",
        "payload.due_on",
        "updated_at",
      ],
      filters: [
        {
          name: "borrower_id",
          description: "Borrower 24-hex id",
          type: "string",
        },
        {
          name: "status",
          description: "Loan settlement state",
          type: "enum",
          values: ["open", "settled"],
        },
        {
          name: "search",
          description: "Search borrower name or note",
          type: "string",
        },
      ],
      createSchema: LendingCreateInputSchema,
      updateSchema: LendingUpdateInputSchema,
      listExample: "lifeos list lending --filter status open --format json",
      requiredModules: ["people"],
    }),
    {
      name: "repay",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(LendingRepayInputSchema),
      examples: [
        {
          title: "Record a repayment (amount in paise)",
          command:
            'printf \'{"amount":50000,"paid_on":"2026-12-10"}\' | lifeos run lending repay "$loan_id" --version "$version" --input -',
        },
      ],
    },
    {
      name: "borrowers",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "list",
      state: "available",
      requiredModules: ["people"],
      examples: [
        {
          title: "List People contacts eligible as borrowers",
          command: "lifeos run lending borrowers --format json",
        },
      ],
    },
  ],
};

export const calculatorsResource: CliResourceDescriptor = {
  name: "calculators",
  owner: "calculators",
  summary: "Quick access to personal finance and utility calculators.",
  contentType: "calculator_profile",
  actions: [
    {
      name: "list",
      verb: "list",
      mode: "read",
      method: "GET",
      outputKind: "list",
      state: "available",
      tableColumns: ["id", "name", "categoryName", "enabled", "description"],
      filters: [
        {
          name: "category",
          description: "Calculator category",
          type: "enum",
          values: ["core", "debt", "tax", "returns", "conversion", "utilities"],
        },
        {
          name: "enabled",
          description: "Filter by enabled status",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "search",
          description:
            "Search calculator id, name, short name, description, or category",
          type: "string",
        },
      ],
      examples: [
        {
          title: "List all calculators",
          command: "lifeos list calculators --format json",
        },
        {
          title: "List enabled core calculators",
          command:
            "lifeos list calculators --filter category core --filter enabled true",
        },
      ],
    },
    {
      name: "get",
      verb: "get",
      mode: "read",
      method: "GET",
      requiresId: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Inspect SIP calculator inputs",
          command: "lifeos get calculators sip",
        },
      ],
    },
    {
      name: "calculate",
      verb: "run",
      mode: "read",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(CalculatorComputeInputSchema),
      examples: [
        {
          title: "Run SIP calculation",
          command:
            'printf \'{"monthlyInvestment":"10000","annualReturn":"12","years":"10"}\' | lifeos run calculators calculate sip --input -',
        },
      ],
    },
    {
      name: "create",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "none",
      state: "ineligible",
      reason:
        "Calculator definitions ship as code; creating records is not supported.",
      uiHint: "Calculator toggles live in /admin/calculators.",
    },
    {
      name: "update",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "none",
      state: "ineligible",
      reason:
        "Calculator definitions ship as code; editing records is not supported.",
      uiHint: "Calculator toggles live in /admin/calculators.",
    },
    {
      name: "delete",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "none",
      state: "ineligible",
      reason:
        "Calculator definitions ship as code; deleting records is not supported.",
      uiHint: "Calculator toggles live in /admin/calculators.",
    },
  ],
};

export const analyticsResource: CliResourceDescriptor = {
  name: "analytics",
  owner: "analytics",
  contentType: "metric",
  summary: "Site metrics, usage patterns, and performance insights.",
  actions: [
    ...availableCrudActions({
      resource: "analytics",
      tableColumns: [
        "id",
        "payload.timestamp",
        "payload.module",
        "payload.action",
        "payload.path",
        "payload.device_type",
        "payload.is_admin",
      ],
      filters: [
        { name: "module", description: "Metric module", type: "string" },
        { name: "action", description: "Metric action", type: "string" },
        {
          name: "device_type",
          description: "Device category",
          type: "enum",
          values: ["mobile", "tablet", "desktop", "unknown"],
        },
        {
          name: "is_admin",
          description: "Filter admin vs public events",
          type: "enum",
          values: ["true", "false"],
        },
        { name: "from", description: "Start date", type: "date" },
        { name: "to", description: "End date", type: "date" },
        {
          name: "search",
          description: "Search path, module, action, label, and referrer",
          type: "string",
        },
      ],
      createSchema: AnalyticsCreateInputSchema,
      updateSchema: AnalyticsUpdateInputSchema,
      listExample: "lifeos list analytics --filter module blog --format json",
    }),
    {
      name: "summary",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(AnalyticsSummaryInputSchema),
    },
  ],
};

export const shoppingListResource: CliResourceDescriptor = {
  name: "shopping-list",
  owner: "shopping-list",
  contentType: "shopping_list",
  summary: "Shared or personal purchase lists and item tracking.",
  actions: [
    ...availableCrudActions({
      resource: "shopping-list",
      tableColumns: [
        "id",
        "payload.title",
        "payload.is_completed",
        "payload.completed_at",
        "updated_at",
      ],
      filters: [
        {
          name: "completed",
          description: "Completion state",
          type: "enum",
          values: ["true", "false"],
        },
        {
          name: "search",
          description: "Search title, notes, and items",
          type: "string",
        },
      ],
      createSchema: ShoppingCreateInputSchema,
      updateSchema: ShoppingUpdateInputSchema,
      listExample:
        "lifeos list shopping-list --filter completed false --format json",
    }),
    {
      name: "duplicate",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
    },
    {
      name: "add-item",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(ShoppingAddItemInputSchema),
    },
    {
      name: "update-item",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(ShoppingUpdateItemInputSchema),
    },
    {
      name: "check-item",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(ShoppingCheckItemInputSchema),
    },
    {
      name: "remove-item",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(ShoppingRemoveItemInputSchema),
    },
  ],
};

export const aiUsageResource: CliResourceDescriptor = {
  name: "ai-usage",
  owner: "ai-usage",
  contentType: "ai_usage",
  summary: "Track model usage, provider costs, and dashboard links.",
  actions: [
    ...availableCrudActions({
      resource: "ai-usage",
      tableColumns: [
        "id",
        "payload.date",
        "payload.provider",
        "payload.model",
        "payload.input_tokens",
        "payload.output_tokens",
        "payload.cost",
        "payload.currency",
      ],
      filters: [
        {
          name: "provider",
          description: "AI provider",
          type: "enum",
          values: [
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
          ],
        },
        { name: "model", description: "Exact model name", type: "string" },
        {
          name: "synced",
          description: "Synced flag",
          type: "enum",
          values: ["true", "false"],
        },
        { name: "from", description: "Start date", type: "date" },
        { name: "to", description: "End date", type: "date" },
        {
          name: "search",
          description: "Search provider, model, session, API key label, notes",
          type: "string",
        },
      ],
      createSchema: AiUsageCreateInputSchema,
      updateSchema: AiUsageUpdateInputSchema,
      listExample:
        "lifeos list ai-usage --filter provider openai --format json",
    }),
    {
      name: "provider-summaries",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(AiProviderSummariesInputSchema),
      examples: [
        {
          title: "List active provider summaries",
          command: "lifeos run ai-usage provider-summaries --active-only true",
        },
      ],
    },
    {
      name: "limits",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(AiLimitsInputSchema),
      examples: [
        {
          title: "Check provider limits",
          command: "lifeos run ai-usage limits",
        },
      ],
    },
    {
      name: "sync",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(AiSyncInputSchema),
      examples: [
        {
          title: "Sync the last seven days of usage",
          command: "lifeos run ai-usage sync --days 7",
        },
      ],
    },
  ],
};

export const vehicleResource: CliResourceDescriptor = {
  name: "vehicle",
  owner: "vehicle",
  contentType: "vehicle",
  summary: "Vehicle details, service tracking, and ownership records.",
  actions: [
    ...availableCrudActions({
      resource: "vehicle",
      tableColumns: [
        "id",
        "payload.name",
        "payload.make",
        "payload.model",
        "payload.fuel_type",
        "payload.odometer_reading",
        "payload.next_service_due",
        "updated_at",
      ],
      filters: [
        {
          name: "fuel_type",
          description: "Fuel type",
          type: "enum",
          values: [
            "petrol",
            "diesel",
            "electric",
            "hybrid",
            "cng",
            "lpg",
            "other",
          ],
        },
        {
          name: "search",
          description: "Search name, make, model, registration, notes",
          type: "string",
        },
      ],
      createSchema: VehicleCreateInputSchema,
      updateSchema: VehicleUpdateInputSchema,
      listExample: "lifeos list vehicle --format json",
    }),
    {
      name: "add-entry",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(VehicleAddEntryInputSchema),
    },
    {
      name: "update-entry",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(VehicleUpdateEntryInputSchema),
    },
    {
      name: "remove-entry",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(VehicleRemoveEntryInputSchema),
    },
  ],
};

export const slidesResource: CliResourceDescriptor = {
  name: "slides",
  owner: "slides",
  contentType: "deck",
  summary: "Create, preview, and manage presentation decks.",
  actions: [
    ...availableCrudActions({
      resource: "slides",
      tableColumns: [
        "id",
        "payload.title",
        "payload.format",
        "payload.visibility",
        "payload.topic",
        "is_public",
        "updated_at",
      ],
      filters: [
        {
          name: "format",
          description: "Deck format",
          type: "enum",
          values: [...deckFormats],
        },
        {
          name: "visibility",
          description: "Deck visibility",
          type: "enum",
          values: ["public", "private", "link_only"],
        },
        { name: "topic", description: "Exact topic match", type: "string" },
        { name: "tag", description: "Exact tag match", type: "string" },
        {
          name: "search",
          description: "Search title, description, author, topic, tags",
          type: "string",
        },
      ],
      createSchema: SlidesCreateInputSchema,
      updateSchema: SlidesUpdateInputSchema,
      listExample: "lifeos list slides --format json",
    }),
    {
      name: "link",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(SlidesLinkInputSchema),
      examples: [
        {
          title: "Link an external deck with typed flags",
          command:
            'lifeos run slides link "$id" --version "$version" --deck-url https://example.com/deck --deck-format url',
        },
      ],
    },
    {
      name: "upload",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(SlidesUploadInputSchema),
    },
    {
      name: "download",
      verb: "run",
      mode: "read",
      method: "POST",
      requiresId: true,
      outputKind: "record",
      state: "available",
    },
    {
      name: "set-visibility",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(SlidesVisibilityInputSchema),
      examples: [
        {
          title: "Change deck visibility",
          command:
            'lifeos run slides set-visibility "$id" --version "$version" --visibility public',
        },
      ],
    },
  ],
};

export const billsResource: CliResourceDescriptor = {
  name: "bills",
  owner: "bills",
  contentType: "bill",
  summary: "Store and organize bills with folders and file attachments.",
  actions: [
    ...availableCrudActions({
      resource: "bills",
      tableColumns: [
        "id",
        "payload.name",
        "payload.bill_date",
        "payload.amount",
        "payload.currency",
        "payload.folder_id",
        "updated_at",
      ],
      filters: [
        {
          name: "folder_id",
          description: "Folder id or unfiled",
          type: "string",
        },
        { name: "tag", description: "Exact tag match", type: "string" },
        { name: "from", description: "Start date", type: "date" },
        { name: "to", description: "End date", type: "date" },
        {
          name: "search",
          description: "Search name, description, notes, tags",
          type: "string",
        },
      ],
      createSchema: BillCreateInputSchema,
      updateSchema: BillUpdateInputSchema,
      listExample: "lifeos list bills --format json",
    }),
    {
      name: "move",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(BillMoveInputSchema),
    },
    {
      name: "folders",
      verb: "run",
      mode: "read",
      method: "POST",
      outputKind: "list",
      state: "available",
    },
  ],
};

export const billFoldersResource: CliResourceDescriptor = {
  name: "bills.folders",
  owner: "bills",
  contentType: "bill_folder",
  summary: "Folders organizing bills.",
  actions: [
    ...availableCrudActions({
      resource: "bills.folders",
      tableColumns: [
        "id",
        "payload.name",
        "payload.parent_id",
        "payload.color",
        "updated_at",
      ],
      filters: [
        {
          name: "parent_id",
          description: "Parent folder id or root",
          type: "string",
        },
        { name: "search", description: "Search folder name", type: "string" },
      ],
      createSchema: BillFolderCreateInputSchema,
      updateSchema: BillFolderUpdateInputSchema,
      listExample: "lifeos list bills.folders --format json",
    }),
    {
      name: "move",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      inputSchema: toJsonSchema(BillFolderMoveInputSchema),
    },
  ],
};

export const warrantyResource: CliResourceDescriptor = {
  name: "warranty",
  owner: "warranty",
  summary: "Track product coverage, uploaded documents, and service history.",
  contentType: "warranty_item",
  actions: [
    ...availableCrudActions({
      resource: "warranty",
      tableColumns: [
        "id",
        "payload.name",
        "payload.brand",
        "payload.category",
        "payload.ownership_status",
        "payload.archived",
        "updated_at",
      ],
      filters: [
        {
          name: "archived",
          description: "Archived state",
          type: "enum",
          values: ["false", "true", "all"],
        },
        {
          name: "category",
          description: "Product category",
          type: "enum",
          values: [
            "appliance",
            "electronics",
            "computer",
            "mobile",
            "home",
            "other",
          ],
        },
        {
          name: "ownership",
          description: "Ownership status",
          type: "enum",
          values: ["owned", "sold", "retired"],
        },
        {
          name: "search",
          description:
            "Search name, brand, model, serial, location, seller, notes",
          type: "string",
        },
      ],
      createSchema: WarrantyCreateInputSchema,
      updateSchema: WarrantyUpdateInputSchema,
      listExample: "lifeos list warranty --filter archived false --format json",
    }).filter((action) => action.name !== "delete"),
    {
      name: "delete",
      verb: "run",
      mode: "write",
      method: "POST",
      outputKind: "none",
      state: "ineligible",
      reason: "Permanent warranty deletes are not offered; archive instead.",
      uiHint:
        "Archive via `lifeos run warranty archive <id> --version <ver>` or /admin/warranty.",
    },
    {
      name: "archive",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Archive a warranty item",
          command: "lifeos run warranty archive <id> --version <ver>",
        },
      ],
    },
    {
      name: "unarchive",
      verb: "run",
      mode: "write",
      method: "POST",
      requiresId: true,
      requiresVersion: true,
      outputKind: "record",
      state: "available",
      examples: [
        {
          title: "Restore an archived warranty item",
          command: "lifeos run warranty unarchive <id> --version <ver>",
        },
      ],
    },
  ],
};
