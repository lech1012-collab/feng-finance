import type {
  Account,
  Category,
  Setting,
  Statement,
  Transaction,
} from "../domain/models";
import { monthOffset } from "../domain/dates";
import { currencyPrecision, safeSum } from "../domain/money";
import { reportingPeriod } from "../domain/period";
import { monthCoverage } from "./coverage";

export interface BudgetSuggestion {
  categoryId: string;
  /** Suggested monthly limit, rounded up to a whole multiple of 5 units. */
  amountMinor: number;
  /** Median recorded monthly spending before rounding. */
  typicalMinor: number;
  /** Months that had recorded data and were used for the median. */
  monthsUsed: number;
  /** True when any month used was not fully covered by verified statements. */
  partial: boolean;
}

/** Spending counted exactly as a category budget counts it (see
 * `rolloverBudget`): same currency and category, no transfers, split parents
 * replaced by their children. `transactions` must already be effective and
 * projected into the budget currency. */
function categorySpend(
  transactions: Transaction[],
  currency: string,
  categoryId: string,
  from: string,
  to: string,
) {
  return -safeSum(
    transactions
      .filter(
        (t) =>
          t.currency === currency &&
          t.categoryId === categoryId &&
          t.date >= from &&
          t.date < to &&
          !t.isTransfer &&
          t.type !== "transfer" &&
          t.kind !== "split_parent" &&
          !t.transferPairId,
      )
      .map((t) => t.amount),
  );
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/** Round up to the next multiple of five whole currency units, so a typical
 * £182.40 becomes £185 rather than a figure that looks falsely precise. */
export function roundBudgetUp(minor: number, currency: string) {
  const step = 5 * 10 ** currencyPrecision(currency);
  return Math.ceil(minor / step) * step;
}

/**
 * Suggest a monthly budget for each active top-level spending category that
 * has no budget yet, from the median of the previous `lookback` reporting
 * periods. Only periods with recorded data count; a period with no imported
 * statements or transactions is a gap, not a zero. A category needs spending
 * in at least two of those periods to be suggested.
 */
export function suggestBudgets({
  transactions,
  rawTransactions,
  categories,
  accounts,
  statements,
  settings,
  currency,
  month,
  existingCategoryIds,
  today,
  lookback = 6,
}: {
  transactions: Transaction[];
  rawTransactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  statements: Statement[];
  settings: Setting[];
  currency: string;
  month: string;
  existingCategoryIds: Set<string>;
  today: string;
  lookback?: number;
}): BudgetSuggestion[] {
  const periods: { from: string; to: string; complete: boolean }[] = [];
  for (let i = 1; i <= lookback; i++) {
    const m = monthOffset(month, -i);
    const [from, to] = reportingPeriod(m, settings, rawTransactions);
    if (to > today) continue;
    const coverage = monthCoverage(
      accounts,
      statements,
      rawTransactions,
      m,
      "*",
      today,
      [from, to],
    );
    if (!coverage.hasData) continue;
    periods.push({ from, to, complete: coverage.status === "Complete" });
  }
  if (periods.length < 2) return [];
  const partial = periods.some((p) => !p.complete);
  const suggestions: BudgetSuggestion[] = [];
  for (const category of categories) {
    if (
      category.archived ||
      category.parentId ||
      category.kind !== "expense" ||
      existingCategoryIds.has(category.id)
    )
      continue;
    const monthly = periods.map((p) =>
      Math.max(
        0,
        categorySpend(transactions, currency, category.id, p.from, p.to),
      ),
    );
    if (monthly.filter((v) => v > 0).length < 2) continue;
    const typicalMinor = median(monthly);
    if (typicalMinor <= 0) continue;
    suggestions.push({
      categoryId: category.id,
      amountMinor: roundBudgetUp(typicalMinor, currency),
      typicalMinor,
      monthsUsed: periods.length,
      partial,
    });
  }
  return suggestions.sort((a, b) => b.amountMinor - a.amountMinor);
}
