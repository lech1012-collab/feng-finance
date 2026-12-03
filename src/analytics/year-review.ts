import type {
  Account,
  Category,
  FxRate,
  ManualValuation,
  Setting,
  Statement,
  Transaction,
} from "../domain/models";
import { monthOffset } from "../domain/dates";
import { safeSum } from "../domain/money";
import { financialType } from "../domain/transaction-type";
import { cashFlow, categorySpending } from "./calculations";
import { monthCoverage } from "./coverage";
import { effectiveTransactions } from "./effective-transactions";
import { convertMinor, projectedReportingTransactions } from "./fx";
import {
  statementBalanceDate,
  statementBalanceEvidence,
} from "./statement-balances";
import { netWorthOverview } from "./net-worth";
import { detectSubscriptions } from "./subscriptions";

export type YearBasis = "calendar" | "tax";
export interface YearPeriod {
  basis: YearBasis;
  year: number;
  /** Inclusive start date. */
  from: string;
  /** Exclusive end date. */
  to: string;
  label: string;
}

/** Calendar year Y runs 1 January to 31 December. UK tax year Y runs
 * 6 April Y to 5 April Y+1 and is labelled "2026/27". */
export function yearPeriod(basis: YearBasis, year: number): YearPeriod {
  if (!Number.isSafeInteger(year) || year < 2000 || year > 2100)
    throw new Error("Choose a valid year.");
  return basis === "calendar"
    ? {
        basis,
        year,
        from: `${year}-01-01`,
        to: `${year + 1}-01-01`,
        label: String(year),
      }
    : {
        basis,
        year,
        from: `${year}-04-06`,
        to: `${year + 1}-04-06`,
        label: `${year}/${String(year + 1).slice(2)} tax year`,
      };
}

/**
 * Which year Home should offer to look back on, if any. December offers the
 * calendar year so far and January the one just finished; 6 April to 31 May
 * offers the tax year that just ended.
 */
export function seasonalYearReview(today: string): YearPeriod | undefined {
  const year = Number(today.slice(0, 4));
  const monthDay = today.slice(5);
  if (monthDay >= "12-01") return yearPeriod("calendar", year);
  if (monthDay <= "01-31") return yearPeriod("calendar", year - 1);
  if (monthDay >= "04-06" && monthDay <= "05-31")
    return yearPeriod("tax", year - 1);
  return undefined;
}

const dayBefore = (date: string) =>
  new Date(Date.parse(`${date}T12:00:00Z`) - 86400000)
    .toISOString()
    .slice(0, 10);

/**
 * Net worth on `date` across every included account, in the reporting
 * currency, or undefined unless every account is complete on that date: a
 * statement balance must still reconcile against its stored rows (not only
 * carry a saved flag), manual valuations must be current, and every foreign
 * balance needs a rate.
 */
export function verifiedNetWorth(
  accounts: Account[],
  statements: Statement[],
  valuations: ManualValuation[],
  transactions: Transaction[],
  rates: FxRate[],
  currency: string,
  date: string,
  today: string,
) {
  const included = accounts.filter((a) => a.includeInNetWorth !== false);
  if (!included.length) return undefined;
  const values: number[] = [];
  for (const code of new Set(included.map((a) => a.currency))) {
    const overview = netWorthOverview(
      included,
      statements,
      valuations,
      date,
      code,
      transactions,
    );
    for (const item of overview.items) {
      if (!item.complete || item.value === undefined) return undefined;
      if (item.source === "statement") {
        const statement = statements.find(
          (s) =>
            s.accountId === item.account.id &&
            statementBalanceDate(s) === item.date &&
            s.closingBalance === item.value,
        );
        if (
          !statement ||
          statementBalanceEvidence(
            statement,
            transactions.filter((t) => t.statementId === statement.id),
            today,
          ).status !== "reconciled"
        )
          return undefined;
      }
      const converted = convertMinor(item.value, code, currency, date, rates);
      if (!converted) return undefined;
      values.push(converted.amount);
    }
  }
  return safeSum(values);
}

export interface YearReview {
  period: YearPeriod;
  inProgress: boolean;
  /** Last date included: the period's end, or today while it is running. */
  through: string;
  income: number;
  expenses: number;
  net: number;
  topCategories: {
    id: string;
    name: string;
    amount: number;
    percent: number;
  }[];
  biggestMonth?: { month: string; expenses: number };
  /** `total` is undefined when a foreign recurring payment has no rate. */
  recurring: { total?: number; count: number; converted: boolean };
  netWorth?: { start: number; end: number; change: number };
  months: { total: number; complete: number };
  missingRates: number;
  converted: boolean;
  hasData: boolean;
}

/**
 * A summary of one year in the reporting currency. Transfers and split
 * parents are excluded and refunds reduce their purchases, exactly as in
 * monthly cash flow. Foreign rows without a rate are left out and counted.
 * Net worth change is shown only when both ends are fully known.
 */
export function yearInReview({
  transactions,
  categories,
  accounts,
  statements,
  valuations,
  settings,
  rates,
  currency,
  period,
  today,
}: {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  statements: Statement[];
  valuations: ManualValuation[];
  settings: Setting[];
  rates: FxRate[];
  currency: string;
  period: YearPeriod;
  today: string;
}): YearReview {
  const inProgress = today < dayBefore(period.to);
  const through = inProgress ? today : dayBefore(period.to);
  const inRange = (t: Transaction) =>
    t.date >= period.from && t.date <= through;
  const projection = projectedReportingTransactions(
    // Effective rows come from the whole ledger first, so a refund dated in
    // this year still reduces a purchase from the year before, as elsewhere.
    effectiveTransactions(transactions).filter(inRange),
    currency,
    rates,
  );
  const rows = projection.transactions;
  const flow = cashFlow(rows, currency);
  const topCategories = categorySpending(rows, categories, currency)
    .slice(0, 5)
    .map(({ id, name, amount, percent }) => ({ id, name, amount, percent }));

  // Biggest calendar month of spending inside the period.
  const byMonth = new Map<string, number>();
  for (const t of rows)
    if (t.amount < 0 && financialType(t) !== "transfer")
      byMonth.set(
        t.date.slice(0, 7),
        (byMonth.get(t.date.slice(0, 7)) ?? 0) - t.amount,
      );
  const biggest = [...byMonth].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0];

  // Recurring charges actually paid in the period, detected in each billing
  // currency and converted on each payment date.
  const billing = [...new Set(transactions.map((t) => t.currency))];
  const subscriptions = billing
    .flatMap((code) =>
      detectSubscriptions(transactions, settings, code, through),
    )
    .filter((s) => s.status !== "ignore");
  const paid = subscriptions.flatMap((s) => s.charges.filter(inRange));
  const convertedPaid = paid.map(
    (t) => convertMinor(t.amount, t.currency, currency, t.date, rates)?.amount,
  );
  const recurring = {
    total: convertedPaid.some((v) => v === undefined)
      ? undefined
      : -safeSum(convertedPaid.map((v) => v!)),
    count: subscriptions.filter((s) => s.charges.some(inRange)).length,
    converted: paid.some((t) => t.currency !== currency),
  };

  // Statement coverage by calendar month, up to the month containing `through`.
  let total = 0,
    complete = 0;
  for (
    let m = period.from.slice(0, 7);
    m <= through.slice(0, 7);
    m = monthOffset(m, 1)
  ) {
    total++;
    const start = m === period.from.slice(0, 7) ? period.from : `${m}-01`;
    const end =
      m === through.slice(0, 7)
        ? new Date(Date.parse(`${through}T12:00:00Z`) + 86400000)
            .toISOString()
            .slice(0, 10)
        : `${monthOffset(m, 1)}-01`;
    if (
      monthCoverage(accounts, statements, transactions, m, "*", today, [
        start,
        end,
      ]).complete
    )
      complete++;
  }

  const startWorth = verifiedNetWorth(
    accounts,
    statements,
    valuations,
    transactions,
    rates,
    currency,
    dayBefore(period.from),
    today,
  );
  const endWorth = verifiedNetWorth(
    accounts,
    statements,
    valuations,
    transactions,
    rates,
    currency,
    through,
    today,
  );
  const netWorth =
    startWorth !== undefined && endWorth !== undefined
      ? { start: startWorth, end: endWorth, change: endWorth - startWorth }
      : undefined;

  return {
    period,
    inProgress,
    through,
    income: flow.income,
    expenses: flow.expenses,
    net: flow.net,
    topCategories,
    biggestMonth: biggest
      ? { month: biggest[0], expenses: biggest[1] }
      : undefined,
    recurring,
    netWorth,
    months: { total, complete },
    missingRates: projection.missing.length,
    converted: projection.converted,
    hasData: flow.income > 0 || flow.expenses > 0,
  };
}
