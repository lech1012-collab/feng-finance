import { safeSum } from "../domain/money";

/**
 * What "Left to spend" subtracts from current-account cash. This is the
 * figure's financial definition, signed off by the owner; change it here and
 * in the tests together.
 */
export const leftToSpendRule = {
  /** Money owed on credit cards, from their latest verified statements. */
  cards: true,
  /** This period's pot savings that have not been made yet. */
  pots: true,
} as const;

/** Balances older than this are too stale to say what is left. */
export const leftToSpendMaxBalanceAgeDays = 35;

export interface LeftToSpendInput {
  today: string;
  /** Exclusive end of the current period: the next payday, or the first day
   * of next month for calendar periods. */
  periodEnd: string;
  /** Current-account balances in the reporting currency. `value` is
   * undefined when a balance or its exchange rate is missing. */
  cash: { value?: number; date?: string; verified: boolean }[];
  /** Total owed on credit cards; undefined when any card balance is
   * missing or unverified. */
  cardDebt?: number;
  /** Expected outgoing payments (negative amounts), already excluding any
   * that have been imported. `amount` undefined means a rate is missing. */
  upcoming: { date: string; amount?: number; merchant: string }[];
  /** Pot savings still to make this period, in the reporting currency.
   * `amount` undefined means it cannot be converted. */
  pots: { name: string; amount?: number }[];
  rule?: { cards: boolean; pots: boolean };
}

export type LeftToSpend =
  | {
      available: true;
      value: number;
      cash: number;
      bills: number;
      billCount: number;
      cards: number;
      pots: number;
      potCount: number;
      /** Oldest current-account balance date used. */
      balanceDate: string;
      periodEnd: string;
      rule: { cards: boolean; pots: boolean };
    }
  | { available: false; reason: string };

const day = (date: string) => Date.parse(`${date}T12:00:00Z`) / 86400000;

/**
 * Current-account cash, minus bills expected before the period ends, minus
 * (by rule) credit card balances owed and this period's unpaid pot savings.
 * Savings accounts are not counted as spendable. Spending after the latest
 * statement is not known until it is imported, so the result is dated.
 */
export function leftToSpend(input: LeftToSpendInput): LeftToSpend {
  const rule = input.rule ?? leftToSpendRule;
  if (!input.cash.length)
    return {
      available: false,
      reason: "Import a current account statement to see this.",
    };
  if (input.cash.some((c) => c.value === undefined || !c.date))
    return {
      available: false,
      reason: "A current account balance or exchange rate is missing.",
    };
  if (input.cash.some((c) => !c.verified))
    return {
      available: false,
      reason: "A current account balance is not verified yet.",
    };
  const balanceDate = input.cash.map((c) => c.date!).sort()[0];
  if (day(input.today) - day(balanceDate) > leftToSpendMaxBalanceAgeDays)
    return {
      available: false,
      reason: `Balances are more than ${leftToSpendMaxBalanceAgeDays} days old. Import recent statements.`,
    };
  if (rule.cards && input.cardDebt === undefined)
    return {
      available: false,
      reason: "A credit card balance is missing or not verified.",
    };
  const due = input.upcoming.filter(
    (p) =>
      p.date >= input.today &&
      p.date < input.periodEnd &&
      (p.amount === undefined || p.amount < 0),
  );
  if (due.some((p) => p.amount === undefined))
    return {
      available: false,
      reason: "Exchange rates are needed for an upcoming bill.",
    };
  const pots = rule.pots ? input.pots.filter((p) => p.amount !== 0) : [];
  if (pots.some((p) => p.amount === undefined))
    return {
      available: false,
      reason: "Exchange rates are needed for a pot.",
    };
  const cash = safeSum(input.cash.map((c) => c.value!));
  const bills = -safeSum(due.map((p) => p.amount!));
  const cards = rule.cards ? input.cardDebt! : 0;
  const potTotal = safeSum(pots.map((p) => p.amount!));
  return {
    available: true,
    value: safeSum([cash, -bills, -cards, -potTotal]),
    cash,
    bills,
    billCount: due.length,
    cards,
    pots: potTotal,
    potCount: pots.length,
    balanceDate,
    periodEnd: input.periodEnd,
    rule,
  };
}

/**
 * How much of a pot's monthly saving is still to make this period. A pot
 * without a linked account counts as saved once this month's contribution is
 * confirmed. A pot linked to a savings account counts money already paid into
 * that account during the period.
 */
export function potSavingDue({
  monthlyMinor,
  remainingMinor,
  contributionConfirmed,
  paidInMinor,
}: {
  monthlyMinor: number;
  remainingMinor: number;
  contributionConfirmed: boolean;
  /** Undefined for a pot without a linked account. */
  paidInMinor?: number;
}) {
  if (remainingMinor <= 0 || contributionConfirmed) return 0;
  return Math.max(0, monthlyMinor - (paidInMinor ?? 0));
}
