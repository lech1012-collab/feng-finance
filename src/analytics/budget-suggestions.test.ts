import { describe, expect, it } from "vitest";
import { roundBudgetUp, suggestBudgets } from "./budget-suggestions";
import { accounts, transaction } from "../tests/helpers";
import type { Category } from "../domain/models";

const categories: Category[] = [
  { id: "groceries", name: "Groceries", kind: "expense", color: "#0a0" },
  { id: "eating", name: "Eating out", kind: "expense", color: "#a00" },
  { id: "travel", name: "Travel", kind: "expense", color: "#00a" },
  { id: "coffee", name: "Coffee", kind: "expense", parentId: "eating" },
  { id: "salary", name: "Salary", kind: "income" },
] as Category[];

let n = 0;
const spend = (date: string, categoryId: string, amount: number) =>
  transaction({
    id: `t${++n}`,
    transactionFingerprint: `fp${n}`,
    date,
    categoryId,
    amount: -amount,
  });

function run(
  transactions: ReturnType<typeof spend>[],
  existing: string[] = [],
) {
  return suggestBudgets({
    transactions,
    rawTransactions: transactions,
    categories,
    accounts: [accounts[0]],
    statements: [],
    settings: [],
    currency: "GBP",
    month: "2026-12",
    existingCategoryIds: new Set(existing),
    today: "2026-12-03",
  });
}

describe("suggested budgets", () => {
  it("rounds up to the next five whole units", () => {
    expect(roundBudgetUp(18240, "GBP")).toBe(18500);
    expect(roundBudgetUp(18500, "GBP")).toBe(18500);
    expect(roundBudgetUp(1, "GBP")).toBe(500);
    expect(roundBudgetUp(1201, "JPY")).toBe(1205);
  });

  it("uses the median of months with data, counting a zero month that has other activity", () => {
    const txs = [
      // Groceries: 300, 200, 0 (Oct had other spending), 250 -> median of
      // [0, 200, 250, 300] = 225 -> £225.
      spend("2026-08-04", "groceries", 30000),
      spend("2026-09-04", "groceries", 20000),
      spend("2026-10-04", "eating", 4000),
      spend("2026-11-04", "groceries", 25000),
      // Eating out only twice: Oct 40 and Nov 61.20 -> median of
      // [0, 0, 40, 61.20] = 20 -> £20.
      spend("2026-11-10", "eating", 6120),
      // Travel once only: not enough to suggest.
      spend("2026-09-20", "travel", 90000),
    ];
    const result = run(txs);
    expect(
      result.map((s) => [s.categoryId, s.amountMinor, s.monthsUsed]),
    ).toEqual([
      ["groceries", 22500, 4],
      ["eating", 2000, 4],
    ]);
    expect(result[0].typicalMinor).toBe(22500);
    expect(result[0].partial).toBe(true);
  });

  it("ignores the current, unfinished month, months without data, refunds above spending, transfers and split parents", () => {
    const txs = [
      spend("2026-10-02", "groceries", 10000),
      spend("2026-11-02", "groceries", 10000),
      // December is the month being budgeted and must not count.
      spend("2026-12-01", "groceries", 99900),
      // A transfer and a split parent never count as spending.
      { ...spend("2026-11-03", "groceries", 50000), isTransfer: true },
      {
        ...spend("2026-11-03", "groceries", 50000),
        kind: "split_parent" as const,
      },
    ];
    expect(run(txs)).toEqual([
      {
        categoryId: "groceries",
        amountMinor: 10000,
        typicalMinor: 10000,
        monthsUsed: 2,
        partial: true,
      },
    ]);
  });

  it("skips categories that already have a budget, sub-categories and income", () => {
    const txs = [
      spend("2026-10-02", "groceries", 10000),
      spend("2026-11-02", "groceries", 10000),
      spend("2026-10-02", "coffee", 1000),
      spend("2026-11-02", "coffee", 1000),
      transaction({
        id: "s1",
        date: "2026-10-28",
        categoryId: "salary",
        amount: 300000,
        type: "income",
      }),
      transaction({
        id: "s2",
        date: "2026-11-28",
        categoryId: "salary",
        amount: 300000,
        type: "income",
      }),
    ];
    expect(run(txs, ["groceries"])).toEqual([]);
  });

  it("needs at least two months of history", () => {
    expect(run([spend("2026-11-02", "groceries", 10000)])).toEqual([]);
  });
});
