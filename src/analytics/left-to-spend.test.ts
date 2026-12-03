import { describe, expect, it } from "vitest";
import {
  leftToSpend,
  potSavingDue,
  type LeftToSpendInput,
} from "./left-to-spend";

const base: LeftToSpendInput = {
  today: "2026-12-03",
  periodEnd: "2026-12-24",
  cash: [
    { value: 250000, date: "2026-11-30", verified: true },
    { value: 50000, date: "2026-12-01", verified: true },
  ],
  cardDebt: 64000,
  upcoming: [
    { date: "2026-12-05", amount: -1099, merchant: "Netflix" },
    { date: "2026-12-15", amount: -120000, merchant: "Rent" },
    // On or after payday: not counted.
    { date: "2026-12-24", amount: -5000, merchant: "Gym" },
    // Income is never added.
    { date: "2026-12-10", amount: 20000, merchant: "Refund" },
    // Before today: not counted.
    { date: "2026-12-02", amount: -3000, merchant: "Phone" },
  ],
  pots: [
    { name: "Holiday", amount: 15000 },
    { name: "Car tax", amount: 0 },
  ],
};

describe("left to spend", () => {
  it("subtracts bills before payday, card balances and unpaid pot savings", () => {
    // £3,000 cash − £1,210.99 bills − £640 cards − £150 pots = £999.01
    expect(leftToSpend(base)).toEqual({
      available: true,
      value: 99901,
      cash: 300000,
      bills: 121099,
      billCount: 2,
      cards: 64000,
      pots: 15000,
      potCount: 1,
      balanceDate: "2026-11-30",
      periodEnd: "2026-12-24",
      rule: { cards: true, pots: true },
    });
  });

  it("follows the rule for cards and pots", () => {
    const noCards = leftToSpend({
      ...base,
      rule: { cards: false, pots: true },
    });
    expect(noCards.available && noCards.value).toBe(163901);
    const billsOnly = leftToSpend({
      ...base,
      cardDebt: undefined,
      rule: { cards: false, pots: false },
    });
    expect(billsOnly.available && billsOnly.value).toBe(178901);
  });

  it("can be negative rather than hiding a shortfall", () => {
    const r = leftToSpend({ ...base, cardDebt: 500000 });
    expect(r.available && r.value).toBe(-336099);
  });

  it("is unavailable when an input is missing, unverified or stale", () => {
    const reason = (patch: Partial<LeftToSpendInput>) => {
      const r = leftToSpend({ ...base, ...patch });
      return r.available ? "available" : r.reason;
    };
    expect(reason({ cash: [] })).toMatch(/Import a current account/);
    expect(
      reason({
        cash: [{ value: undefined, date: "2026-12-01", verified: true }],
      }),
    ).toMatch(/missing/);
    expect(
      reason({ cash: [{ value: 1, date: "2026-12-01", verified: false }] }),
    ).toMatch(/not verified/);
    expect(
      reason({ cash: [{ value: 1, date: "2026-10-28", verified: true }] }),
    ).toMatch(/35 days/);
    expect(
      reason({ cash: [{ value: 1, date: "2026-10-29", verified: true }] }),
    ).toBe("available");
    expect(reason({ cardDebt: undefined })).toMatch(/credit card/);
    expect(
      reason({
        upcoming: [{ date: "2026-12-10", amount: undefined, merchant: "X" }],
      }),
    ).toMatch(/Exchange rates/);
    expect(reason({ pots: [{ name: "X", amount: undefined }] })).toMatch(/pot/);
  });
});

describe("pot saving due", () => {
  it("is the monthly amount until it is confirmed or paid in", () => {
    expect(
      potSavingDue({
        monthlyMinor: 9000,
        remainingMinor: 45000,
        contributionConfirmed: false,
      }),
    ).toBe(9000);
    expect(
      potSavingDue({
        monthlyMinor: 9000,
        remainingMinor: 45000,
        contributionConfirmed: true,
      }),
    ).toBe(0);
    expect(
      potSavingDue({
        monthlyMinor: 9000,
        remainingMinor: 0,
        contributionConfirmed: false,
      }),
    ).toBe(0);
    expect(
      potSavingDue({
        monthlyMinor: 9000,
        remainingMinor: 45000,
        contributionConfirmed: false,
        paidInMinor: 4000,
      }),
    ).toBe(5000);
    expect(
      potSavingDue({
        monthlyMinor: 9000,
        remainingMinor: 45000,
        contributionConfirmed: false,
        paidInMinor: 12000,
      }),
    ).toBe(0);
  });
});
