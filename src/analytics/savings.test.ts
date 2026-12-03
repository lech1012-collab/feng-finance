import { describe, expect, it } from "vitest";
import type {
  Account,
  Setting,
  Statement,
  Transaction,
} from "../domain/models";
import { transaction } from "../tests/helpers";
import {
  DISMISSED_PREFIX,
  HOME_SIZE_KEY,
  billType,
  waysToSave,
} from "./savings";
import { ENERGY_CAP, typicalEnergyYear } from "./savings-benchmarks";

const today = "2026-12-03";
const account = (patch: Partial<Account>): Account => ({
  id: "current",
  institution: "Barclays",
  displayName: "Everyday",
  accountType: "current",
  currency: "GBP",
  maskedAccountIdentifier: "•••• 1111",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...patch,
});
const accounts = [
  account({}),
  account({
    id: "card",
    displayName: "Rewards card",
    accountType: "credit",
    institution: "American Express",
  }),
  account({ id: "savings", displayName: "Rainy day", accountType: "savings" }),
];
let n = 0;
const row = (
  date: string,
  merchant: string,
  amount: number,
  patch: Partial<Transaction> = {},
) =>
  transaction({
    id: `r${n++}`,
    accountId: "current",
    date,
    merchant,
    description: merchant,
    amount,
    ...patch,
  });
/** A payment on the given day of each month, oldest first. */
const monthly = (
  merchant: string,
  amounts: number[],
  last = "2026-11",
  day = 15,
  patch: Partial<Transaction> = {},
) =>
  amounts.map((amount, i) => {
    const offset = amounts.length - 1 - i;
    const [y, m] = last.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 - offset, day));
    return row(d.toISOString().slice(0, 10), merchant, -amount, patch);
  });
const run = (
  transactions: Transaction[],
  settings: Setting[] = [],
  statements: Statement[] = [],
) => waysToSave({ transactions, accounts, statements, settings, today });

const statement = (
  start: string,
  end: string,
  opening: number,
  closing: number,
): Statement => ({
  id: `s${start}`,
  institution: "Barclays",
  accountId: "current",
  statementPeriodStart: start,
  statementPeriodEnd: end,
  openingBalance: opening,
  closingBalance: closing,
  currency: "GBP",
  sourceFilename: "synthetic.pdf",
  sourceFileHash: start,
  importedAt: "2026-11-30T00:00:00.000Z",
  parserVersion: "1",
  extractionMethod: "embedded-text",
  validationStatus: "reconciled",
  transactionCount: 0,
  warnings: [],
});
const statements = [
  statement("2026-09-01", "2026-09-30", 900000, 820000),
  statement("2026-10-01", "2026-10-31", 820000, 870000),
  statement("2026-11-01", "2026-11-30", 870000, 910000),
];

describe("benchmarks", () => {
  it("reproduces Ofgem's published £2,166 typical bill for a medium home", () => {
    expect(Math.round(typicalEnergyYear("medium") / 100)).toBe(2167);
    expect(typicalEnergyYear("medium")).toBeGreaterThanOrEqual(216600);
    expect(typicalEnergyYear("medium")).toBeLessThan(216700);
    expect(typicalEnergyYear("small")).toBeLessThan(
      typicalEnergyYear("medium"),
    );
    expect(typicalEnergyYear("large")).toBeGreaterThan(
      typicalEnergyYear("medium"),
    );
    expect(ENERGY_CAP.asOf).toBe("Jan–Mar 2027");
  });
  it("recognises providers without mistaking everyday shops", () => {
    expect(billType(row(today, "OCTOPUS ENERGY", -1))).toBe("energy");
    expect(billType(row(today, "VIRGIN MEDIA", -1))).toBe("broadband");
    expect(billType(row(today, "EE LIMITED", -1))).toBe("mobile");
    expect(billType(row(today, "DIRECT LINE MOTOR", -1))).toBe("insurance");
    expect(billType(row(today, "WAITROSE", -1))).toBeUndefined();
    expect(billType(row(today, "THREE HORSESHOES PUB", -1))).toBeUndefined();
    expect(billType(row(today, "DEBT CHARITY", -1))).toBeUndefined();
  });
});

describe("ways to save", () => {
  it("flags energy well above a typical home and scales with home size", () => {
    const bills = monthly("BRITISH GAS", Array(12).fill(25000));
    const [energy] = run(bills);
    expect(energy.kind).toBe("energy-high");
    const typical = Math.round(typicalEnergyYear("medium") / 12);
    expect(energy.yearly).toBe((25000 - typical) * 12);
    expect(energy.exact).toBe(false);
    expect(energy.source?.asOf).toBe("Jan–Mar 2027");
    expect(
      run(bills, [{ key: HOME_SIZE_KEY, value: "large" }]).some(
        (s) => s.kind === "energy-high",
      ),
    ).toBe(false);
  });
  it("stays quiet when energy is near typical, or there is too little history", () => {
    expect(run(monthly("OCTOPUS ENERGY", Array(12).fill(18000)))).toEqual([]);
    expect(run(monthly("OCTOPUS ENERGY", [40000, 40000]))).toEqual([]);
  });
  it("ignores energy payments that have stopped", () => {
    expect(
      run(monthly("BRITISH GAS", Array(4).fill(40000), "2026-06")),
    ).toEqual([]);
  });
  it("counts supplier refunds against energy payments", () => {
    const bills = [
      ...monthly("EDF ENERGY", Array(12).fill(21000)),
      row("2026-10-20", "EDF ENERGY", 30000, { type: "income" }),
    ];
    expect(run(bills).some((s) => s.kind === "energy-high")).toBe(false);
  });
  it("spots a broadband bill that jumped, which often means a deal ended", () => {
    const [rise] = run(monthly("VIRGIN MEDIA", [3000, 3000, 3000, 4500]));
    expect(rise.kind).toBe("bill-rise");
    expect(rise.yearly).toBe(1500 * 12);
    expect(rise.detail).toContain("£30.00 to £45.00");
    expect(rise.link).toBe("broadband");
    // Small yearly price rises are not a deal ending.
    expect(run(monthly("VIRGIN MEDIA", [3000, 3000, 3000, 3150]))).toEqual([]);
  });
  it("notices a phone paid at the same price for over two years", () => {
    const [item] = run(monthly("EE LIMITED", Array(27).fill(4500)));
    expect(item.kind).toBe("mobile-paid-off");
    expect(item.yearly).toBe(Math.round((4500 * 12 * 40) / 100));
    expect(run(monthly("EE LIMITED", Array(18).fill(4500)))).toEqual([]);
  });
  it("reminds before a yearly insurance renewal and compares with the ABI average", () => {
    const paid = row("2025-12-20", "ADMIRAL MOTOR INSURANCE", -95000);
    const [renewal] = run([paid]);
    expect(renewal.kind).toBe("insurance-renewal");
    expect(renewal.due).toBe("2026-12-20");
    expect(renewal.yearly).toBe(95000 - 56200);
    expect(renewal.link).toBe("carInsurance");
    // Too early to remind, and an ordinary premium gives no figure.
    expect(run([row("2026-06-20", "ADMIRAL MOTOR INSURANCE", -40000)])).toEqual(
      [],
    );
    expect(
      run([row("2025-12-20", "AVIVA HOME INSURANCE", -30000)])[0].yearly,
    ).toBeUndefined();
  });
  it("totals card interest exactly from the person's own statements", () => {
    const interest = [
      row("2026-09-01", "INTEREST CHARGED", -2345, { accountId: "card" }),
      row("2026-10-01", "PURCHASE INTEREST", -2655, { accountId: "card" }),
      row("2025-10-01", "INTEREST CHARGED", -9999, { accountId: "card" }),
    ];
    const [card] = run(interest);
    expect(card.kind).toBe("card-interest");
    expect(card.yearly).toBe(5000);
    expect(card.exact).toBe(true);
    expect(card.detail).toContain("£50.00");
  });
  it("separates overdraft, late, foreign and account fees", () => {
    const items = run([
      row("2026-11-01", "OVERDRAFT INTEREST", -800),
      row("2026-11-02", "LATE PAYMENT FEE", -1200, { accountId: "card" }),
      row("2026-11-03", "NON-STERLING TRANSACTION FEE", -300),
      row("2026-11-04", "NON-STERLING TRANSACTION FEE", -300),
      row("2026-11-05", "MONTHLY ACCOUNT FEE", -1300),
    ]);
    expect(Object.fromEntries(items.map((s) => [s.kind, s.yearly]))).toEqual({
      overdraft: 800,
      "penalty-fees": 1200,
      "foreign-fees": 600,
      "account-fees": 1300,
    });
  });
  it("ignores transfers, other currencies, split lines and future rows", () => {
    const base = row("2026-11-01", "INTEREST CHARGED", -5000, {
      accountId: "card",
    });
    expect(run([{ ...base, isTransfer: true }])).toEqual([]);
    expect(run([{ ...base, currency: "EUR" }])).toEqual([]);
    expect(run([{ ...base, parentId: "p" }])).toEqual([]);
    expect(run([{ ...base, date: "2026-12-20" }])).toEqual([]);
  });
  it("finds cash that sat untouched in a current account", () => {
    const ledger = [
      row("2026-09-10", "WAITROSE", -80000, { statementId: "s2026-09-01" }),
      row("2026-10-25", "SALARY", 50000, {
        statementId: "s2026-10-01",
        type: "income",
      }),
      row("2026-11-25", "SALARY", 40000, {
        statementId: "s2026-11-01",
        type: "income",
      }),
    ];
    const [idle] = run(ledger, [], statements);
    expect(idle.kind).toBe("idle-cash");
    expect(idle.detail).toContain("£8,200");
    expect(idle.yearly).toBe(Math.round((820000 * 254) / 10000));
    // An account that already earns interest is left alone.
    expect(
      run(
        [
          ...ledger,
          row("2026-10-31", "CREDIT INTEREST", 1200, {
            statementId: "s2026-10-01",
            type: "income",
          }),
        ],
        [],
        statements.map((s) =>
          s.id === "s2026-10-01"
            ? { ...s, closingBalance: 871200 }
            : s.id === "s2026-11-01"
              ? { ...s, openingBalance: 871200, closingBalance: 911200 }
              : s,
        ),
      ),
    ).toEqual([]);
  });
  it("sees a transfer that emptied the account between statement dates", () => {
    const ledger = [
      row("2026-09-10", "WAITROSE", -80000, { statementId: "s2026-09-01" }),
      row("2026-10-05", "TRANSFER TO SAVINGS", -800000, {
        statementId: "s2026-10-01",
        isTransfer: true,
        type: "transfer",
      }),
      row("2026-10-06", "TRANSFER FROM SAVINGS", 800000, {
        statementId: "s2026-10-01",
        isTransfer: true,
        type: "transfer",
      }),
      row("2026-10-25", "SALARY", 50000, {
        statementId: "s2026-10-01",
        type: "income",
      }),
      row("2026-11-25", "SALARY", 40000, {
        statementId: "s2026-11-01",
        type: "income",
      }),
    ];
    expect(run(ledger, [], statements)).toEqual([]);
  });
  it("makes no spare-cash claim when the balance history is incomplete", () => {
    const ledger = [
      row("2026-09-10", "WAITROSE", -80000, { statementId: "s2026-09-01" }),
      row("2026-11-25", "SALARY", 40000, {
        statementId: "s2026-11-01",
        type: "income",
      }),
    ];
    // October's statement is missing, so its lowest point is unknown.
    expect(
      run(
        ledger,
        [],
        statements.filter((s) => s.id !== "s2026-10-01"),
      ),
    ).toEqual([]);
    // October's rows don't add up to its printed closing balance.
    expect(run(ledger, [], statements)).toEqual([]);
  });
  it("remembers 'Not for me' and sorts by the biggest yearly saving", () => {
    const transactions = [
      row("2026-11-01", "INTEREST CHARGED", -20000, { accountId: "card" }),
      row("2026-11-01", "OVERDRAFT INTEREST", -900),
    ];
    const items = run(transactions);
    expect(items.map((s) => s.kind)).toEqual(["card-interest", "overdraft"]);
    const hidden = run(transactions, [
      { key: `${DISMISSED_PREFIX}${items[0].id}`, value: today },
    ]);
    expect(hidden.map((s) => s.kind)).toEqual(["overdraft"]);
  });
});
