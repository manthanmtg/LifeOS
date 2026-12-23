import { z } from "zod";

export const LENDING_TYPE = "lending_loan";

const MAX_PAISE = 100_000_000_000;
const amount = z.number().int().positive().max(MAX_PAISE);
const note = z.string().trim().max(500).optional();

export const BorrowerNameSchema = z.string().trim().min(1).max(100);

export const BorrowerIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i)
  .toLowerCase();

const loanFields = z.object({
  borrower_id: BorrowerIdSchema,
  principal: amount,
  lent_on: z.iso.date(),
  due_on: z.iso.date().optional(),
  note,
});

function validDueDate(loan: z.infer<typeof loanFields>) {
  return !loan.due_on || loan.due_on >= loan.lent_on;
}

export const LoanInputSchema = loanFields
  .extend({ id: BorrowerIdSchema })
  .refine(validDueDate, {
    path: ["due_on"],
    message: "Due date must be on or after the loan date.",
  });

export const RepaymentSchema = z.object({
  id: z.uuid(),
  amount,
  paid_on: z.iso.date(),
  note,
});

export const LendingLoanSchema = loanFields
  .extend({
    borrower_name: BorrowerNameSchema,
    repayments: z.array(RepaymentSchema),
  })
  .refine(validDueDate, {
    path: ["due_on"],
    message: "Due date must be on or after the loan date.",
  })
  .superRefine((loan, context) => {
    if (
      outstanding(loan) < 0 ||
      loan.repayments.some((payment) => payment.paid_on < loan.lent_on) ||
      new Set(loan.repayments.map((payment) => payment.id)).size !==
        loan.repayments.length
    ) {
      context.addIssue({
        code: "custom",
        path: ["repayments"],
        message: "Invalid repayment history.",
      });
    }
  });

export type LendingLoan = z.infer<typeof LendingLoanSchema>;
export type LendingRecord = { _id: string; payload: LendingLoan };
export type Borrower = { _id: string; name: string; label: string };
export type LendingData = { loans: LendingRecord[]; borrowers: Borrower[] };

export function outstanding(
  loan: Pick<LendingLoan, "principal" | "repayments">,
) {
  return loan.repayments.reduce(
    (balance, payment) => balance - payment.amount,
    loan.principal,
  );
}

export function parseAmount(value: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const paise =
    Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return amount.safeParse(paise).success ? paise : null;
}

const rupee = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatAmount(paise: number) {
  return rupee.format(paise / 100);
}

export function repaymentPercent(paid: number, lent: number) {
  return lent > 0 ? (paid / lent) * 100 : 0;
}
