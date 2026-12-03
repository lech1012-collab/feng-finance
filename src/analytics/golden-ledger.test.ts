import { describe, expect, it } from "vitest";
import type { Account, FxRate, Statement, Transaction } from "../domain/models";
import { accounts, transaction } from "../tests/helpers";
import { transactionSplitRows } from "../storage/accuracy";
import { defaultCategories } from "../storage/database";
import { cashFlow, categorySpending } from "./calculations";
import { effectiveTransactions } from "./effective-transactions";
import { projectedReportingTransactions } from "./fx";
import { reportingMonthlySeries } from "./reporting";
import { categoryReport } from "./category-report";
import { statementBalanceEvidence } from "./statement-balances";
import { datedBalanceHistory } from "./balances";

/**
 * A fictional, fully reconciled October 2026 across three accounts. Every
 * expected figure below is worked out by hand from the rows, not by calling
 * another implementation.
 *
 * Current (GBP)  opens £1,000.00
 *   01 Oct salary            +£3,000.00
 *   03 Oct rent (Other)      −£1,200.00
 *   10 Oct Waitrose          −£80.00  split £60.00 groceries + £20.00 household
 *   20 Oct Amex repayment    −£250.00 (internal, linked)
 *   closes £1,000 + 3,000 − 1,200 − 80 − 250 = £2,470.00
 * Card (GBP)     opens −£250.00
 *   05 Oct John Lewis        −£100.00 (shopping)
 *   12 Oct John Lewis refund +£40.00  allocated to the 05 Oct purchase
 *   20 Oct payment received  +£250.00 (internal, linked)
 *   closes −250 − 100 + 40 + 250 = −£60.00
 * Euro (EUR)     opens €500.00
 *   15 Oct restaurant        −€23.50; ECB EUR→GBP 0.85 gives −£19.975,
 *                            rounded half away from zero to −£19.98
 *   closes €476.50
 *
 * October in GBP: income £3,000.00 (a refund is not income and a repayment
 * is internal); spending 1,200 + 80 + (100 − 40) + 19.98 = £1,359.98;
 * net £1,640.02.
 */
const current: Account = accounts[0];
const card: Account = accounts[2];
const euro: Account = {
  ...accounts[1],
  id: "eur",
  currency: "EUR",
  maskedAccountIdentifier: "•••• 7001",
};
const statement = (
  account: Account,
  opening: number,
  closing: number,
  count: number,
): Statement => ({
  id: `s-${account.id}`,
  accountId: account.id,
  institution: account.institution,
  currency: account.currency,
  statementPeriodStart: "2026-10-01",
  statementPeriodEnd: "2026-10-31",
  openingBalance: opening,
  closingBalance: closing,
  transactionCount: count,
  sourceFilename: `fictional-${account.id}.pdf`,
  sourceFileHash: `fictional-${account.id}`,
  importedAt: "2026-11-02T09:00:00.000Z",
  parserVersion: "test",
  extractionMethod: "embedded-text",
  validationStatus: "reconciled",
  warnings: [],
});
const row = (patch: Partial<Transaction>) =>
  transaction({ statementId: `s-${patch.accountId ?? "a1"}`, ...patch });
const waitrose = row({
  id: "waitrose",
  date: "2026-10-10",
  amount: -8000,
  description: "WAITROSE",
  categoryId: "groceries",
});
const purchase = row({
  id: "jl",
  accountId: card.id,
  date: "2026-10-05",
  amount: -10000,
  description: "JOHN LEWIS",
  merchant: "JOHN LEWIS",
  categoryId: "shopping",
});
const ledger: Transaction[] = [
  row({
    id: "salary",
    date: "2026-10-01",
    amount: 300000,
    description: "ACME SALARY",
    type: "income",
    categoryId: "salary",
  }),
  row({
    id: "rent",
    date: "2026-10-03",
    amount: -120000,
    description: "RENT",
    categoryId: "other",
  }),
  { ...waitrose, kind: "split_parent", categoryId: undefined },
  ...transactionSplitRows(waitrose, [
    { amount: -6000, categoryId: "groceries" },
    { amount: -2000, categoryId: "household" },
  ]),
  row({
    id: "repay-out",
    date: "2026-10-20",
    amount: -25000,
    description: "DIRECT DEBIT TO AMEX",
    type: "transfer",
    isTransfer: true,
    kind: "card_repayment",
    transferPairId: "link",
  }),
  purchase,
  row({
    id: "jl-refund",
    accountId: card.id,
    date: "2026-10-12",
    amount: 4000,
    description: "JOHN LEWIS REFUND",
    merchant: "JOHN LEWIS",
    type: "income",
    kind: "refund",
    refundAllocations: [{ transactionId: "jl", amount: 4000 }],
  }),
  row({
    id: "repay-in",
    accountId: card.id,
    date: "2026-10-20",
    amount: 25000,
    description: "PAYMENT RECEIVED",
    type: "transfer",
    isTransfer: true,
    kind: "card_repayment",
    transferPairId: "link",
  }),
  row({
    id: "cafe",
    accountId: euro.id,
    date: "2026-10-15",
    amount: -2350,
    currency: "EUR",
    description: "CAFE DE PARIS",
    merchant: "CAFE DE PARIS",
    categoryId: "restaurants",
  }),
];
const statements = [
  statement(current, 100000, 247000, 4),
  statement(card, -25000, -6000, 3),
  statement(euro, 50000, 47650, 1),
];
const ledgerAccounts = [current, card, euro];
const rates: FxRate[] = [
  {
    id: "r",
    date: "2026-10-15",
    base: "EUR",
    quote: "GBP",
    rate: "0.85",
    source: "ecb",
  },
];
const today = "2026-11-30";

describe("golden ledger: independently derived October figures", () => {
  const projected = projectedReportingTransactions(
    effectiveTransactions(ledger),
    "GBP",
    rates,
  );

  it("converts the euro purchase with exact half-away-from-zero rounding", () => {
    expect(projected.missing).toEqual([]);
    expect(projected.transactions.find((t) => t.id === "cafe")?.amount).toBe(
      -1998,
    );
  });

  it("reports the same income, spending and net on Home and Analysis", () => {
    const home = cashFlow(projected.transactions, "GBP");
    expect(home).toEqual({ income: 300000, expenses: 135998, net: 164002 });
    const [analysis] = reportingMonthlySeries(
      ledger,
      ledgerAccounts,
      statements,
      "2026-10",
      1,
      "GBP",
      rates,
      [],
      [],
      today,
    );
    expect(analysis.coverage.status).toBe("Complete");
    expect([analysis.income, analysis.expenses, analysis.net]).toEqual([
      300000, 135998, 164002,
    ]);
  });

  it("splits spending by category and nets the refund against shopping", () => {
    const byCategory = Object.fromEntries(
      categorySpending(projected.transactions, defaultCategories, "GBP").map(
        (c) => [c.id, c.amount],
      ),
    );
    expect(byCategory).toEqual({
      other: 120000,
      groceries: 6000,
      household: 2000,
      shopping: 6000,
      restaurants: 1998,
    });
    const shopping = categoryReport({
      accounts: ledgerAccounts,
      statements,
      transactions: ledger,
      categories: defaultCategories,
      categoryId: "shopping",
      month: "2026-10",
      currency: "GBP",
      window: 1,
      today,
      rates,
    });
    expect(shopping.series.at(-1)).toMatchObject({
      month: "2026-10",
      amount: 6000,
    });
  });

  it("verifies every closing balance and the daily path from the stored rows", () => {
    for (const s of statements)
      expect(
        statementBalanceEvidence(
          s,
          ledger.filter((t) => t.statementId === s.id),
          today,
        ).status,
      ).toBe("reconciled");
    const history = datedBalanceHistory(
      [current, card],
      statements,
      ledger,
      "2026-10",
      "GBP",
      1,
      today,
    );
    const on = (date: string) =>
      history.data.find((p) => p.date === date)?.total;
    expect(on("2026-09-30")).toBe(100000 - 25000);
    expect(on("2026-10-01")).toBe(400000 - 25000);
    expect(on("2026-10-12")).toBe(272000 - 31000);
    expect(on("2026-10-31")).toBe(247000 - 6000);
  });
});
