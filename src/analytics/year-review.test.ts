import { describe, expect, it } from "vitest";
import { seasonalYearReview, yearInReview, yearPeriod } from "./year-review";
import { accounts, transaction } from "../tests/helpers";
import type { Category, Transaction } from "../domain/models";

const categories = [
  {
    id: "groceries",
    name: "Groceries",
    kind: "expense",
    archived: false,
    color: "",
  },
  { id: "rent", name: "Rent", kind: "expense", archived: false, color: "" },
  { id: "salary", name: "Salary", kind: "income", archived: false, color: "" },
] as Category[];

let n = 0;
const row = (date: string, amount: number, patch: Partial<Transaction> = {}) =>
  transaction({
    id: `y${++n}`,
    transactionFingerprint: `y${n}`,
    date,
    amount,
    type: amount > 0 ? "income" : "expense",
    ...patch,
  });

const review = (
  rows: Transaction[],
  basis: "calendar" | "tax",
  year: number,
  today: string,
) =>
  yearInReview({
    transactions: rows,
    categories,
    accounts: [accounts[0]],
    statements: [],
    valuations: [],
    settings: [],
    rates: [],
    currency: "GBP",
    period: yearPeriod(basis, year),
    today,
  });

describe("year periods", () => {
  it("defines calendar and UK tax years with exclusive ends", () => {
    expect(yearPeriod("calendar", 2026)).toMatchObject({
      from: "2026-01-01",
      to: "2027-01-01",
      label: "2026",
    });
    expect(yearPeriod("tax", 2026)).toMatchObject({
      from: "2026-04-06",
      to: "2027-04-06",
      label: "2026/27 tax year",
    });
  });
  it("offers a seasonal review only in December, January and 6 April to 31 May", () => {
    expect(seasonalYearReview("2026-12-03")).toMatchObject({
      basis: "calendar",
      year: 2026,
    });
    expect(seasonalYearReview("2027-01-31")).toMatchObject({
      basis: "calendar",
      year: 2026,
    });
    expect(seasonalYearReview("2027-04-06")).toMatchObject({
      basis: "tax",
      year: 2026,
    });
    expect(seasonalYearReview("2027-05-31")).toMatchObject({
      basis: "tax",
      year: 2026,
    });
    expect(seasonalYearReview("2027-04-05")).toBeUndefined();
    expect(seasonalYearReview("2027-06-01")).toBeUndefined();
    expect(seasonalYearReview("2027-11-30")).toBeUndefined();
  });
});

describe("year in review", () => {
  const rows = [
    row("2025-12-31", -99900, { categoryId: "rent" }), // previous year
    row("2026-01-28", 300000, { categoryId: "salary" }),
    row("2026-02-01", -120000, { categoryId: "rent" }),
    row("2026-02-10", -8000, { categoryId: "groceries" }),
    row("2026-03-01", -120000, { categoryId: "rent" }),
    row("2026-03-02", -50000, { isTransfer: true, type: "transfer" }),
    row("2026-03-12", -6000, { categoryId: "groceries" }),
    row("2026-12-05", -500000, { categoryId: "rent" }), // after "today"
  ];

  it("totals the year so far without transfers or rows outside it", () => {
    const r = review(rows, "calendar", 2026, "2026-12-03");
    expect(r.inProgress).toBe(true);
    expect(r.through).toBe("2026-12-03");
    expect([r.income, r.expenses, r.net]).toEqual([300000, 254000, 46000]);
    expect(r.topCategories.map((c) => [c.id, c.amount])).toEqual([
      ["rent", 240000],
      ["groceries", 14000],
    ]);
    expect(r.biggestMonth).toEqual({ month: "2026-02", expenses: 128000 });
    expect(r.months.total).toBe(12);
    expect(r.netWorth).toBeUndefined();
    expect(r.hasData).toBe(true);
  });

  it("uses the 6 April boundary for a tax year", () => {
    const r = review(
      [
        row("2026-04-05", -1000, { categoryId: "groceries" }),
        row("2026-04-06", -2000, { categoryId: "groceries" }),
      ],
      "tax",
      2026,
      "2027-05-01",
    );
    expect(r.inProgress).toBe(false);
    expect(r.through).toBe("2027-04-05");
    expect(r.expenses).toBe(2000);
  });

  it("totals recurring charges paid inside the period", () => {
    const sub = (date: string) =>
      row(date, -1099, {
        merchant: "NETFLIX",
        description: "NETFLIX",
        categoryId: "subscriptions",
      });
    const r = review(
      [
        sub("2025-12-15"),
        sub("2026-01-15"),
        sub("2026-02-15"),
        sub("2026-03-15"),
      ],
      "calendar",
      2026,
      "2026-12-03",
    );
    expect(r.recurring).toEqual({ total: 3297, count: 1, converted: false });
  });

  it("reports no data for an empty year", () => {
    expect(review(rows, "calendar", 2024, "2026-12-03").hasData).toBe(false);
  });
});

describe("year in review across currencies", () => {
  const usdNetflix = (date: string) =>
    row(date, -1500, {
      currency: "USD",
      merchant: "NETFLIX",
      description: "NETFLIX",
      categoryId: "subscriptions",
    });
  const rates = [
    {
      id: "r1",
      date: "2026-01-01",
      base: "USD",
      quote: "GBP",
      rate: "0.8",
      source: "manual" as const,
    },
  ];
  const base = {
    categories,
    accounts: [accounts[0]],
    statements: [],
    valuations: [],
    settings: [],
    currency: "GBP",
    period: yearPeriod("calendar", 2026),
    today: "2026-12-03",
  };
  const subs = [
    usdNetflix("2025-12-15"),
    usdNetflix("2026-01-15"),
    usdNetflix("2026-02-15"),
    usdNetflix("2026-03-15"),
  ];

  it("converts recurring payments billed in another currency", () => {
    const r = yearInReview({ ...base, transactions: subs, rates });
    // 3 × $15.00 at 0.8 = £36.00
    expect(r.recurring).toEqual({ total: 3600, count: 1, converted: true });
  });

  it("withholds the recurring total rather than dropping a payment without a rate", () => {
    const r = yearInReview({ ...base, transactions: subs, rates: [] });
    expect(r.recurring.total).toBeUndefined();
    expect(r.recurring.count).toBe(1);
  });

  it("withholds net worth change when any included account in any currency is unknown", () => {
    const house = {
      ...accounts[0],
      id: "house",
      tracking: "manual" as const,
      accountType: "property" as const,
      currency: "GBP",
    };
    const flat = { ...house, id: "flat", currency: "USD" };
    const valuations = [
      {
        id: "v1",
        accountId: "house",
        date: "2025-12-01",
        valueMinor: 40000000,
      },
      {
        id: "v2",
        accountId: "house",
        date: "2026-12-01",
        valueMinor: 42000000,
      },
    ];
    const known = yearInReview({
      ...base,
      accounts: [house],
      valuations,
      transactions: [row("2026-02-01", -100)],
      rates,
    });
    expect(known.netWorth).toEqual({
      start: 40000000,
      end: 42000000,
      change: 2000000,
    });
    const withForeign = yearInReview({
      ...base,
      accounts: [house, flat],
      valuations,
      transactions: [row("2026-02-01", -100)],
      rates,
    });
    expect(withForeign.netWorth).toBeUndefined();
  });
});
