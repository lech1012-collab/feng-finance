import type { Account, Statement, Transaction } from "../domain/models";
import { accounts, transaction } from "./helpers";

/** Deterministic, fictional multi-year ledger for performance checks:
 * a current account, a card and a savings account with monthly reconciled
 * statements, salary, card repayments, savings transfers and refunds. */
export function syntheticHistory(years = 5, purchasesPerMonth = 120) {
  let seed = 42;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const merchants = [
    "WAITROSE",
    "TESCO STORES",
    "AMAZON MARKETPLACE",
    "TFL TRAVEL",
    "PRET A MANGER",
    "BOOTS",
    "SHELL",
    "NETFLIX",
    "SPOTIFY",
    "JOHN LEWIS",
    "UBER",
    "DELIVEROO",
  ];
  const ledger: Account[] = [
    accounts[0],
    accounts[2],
    {
      ...accounts[1],
      id: "a5",
      displayName: "Savings",
      accountType: "savings",
    },
  ];
  const statements: Statement[] = [];
  const transactions: Transaction[] = [];
  const balance = new Map([
    ["a1", 250000],
    ["a3", 0],
    ["a5", 1000000],
  ]);
  const start = new Date(Date.UTC(2026 - years, 9, 1));
  let n = 0;
  for (let m = 0; m < years * 12; m++) {
    const first = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, 1),
    );
    const days = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const month = first.toISOString().slice(0, 7);
    const rows = new Map<string, Transaction[]>([
      ["a1", []],
      ["a3", []],
      ["a5", []],
    ]);
    const add = (
      accountId: string,
      day: number,
      amount: number,
      description: string,
      extra: Partial<Transaction> = {},
    ) => {
      const row = transaction({
        id: `t${n++}`,
        accountId,
        statementId: `${accountId}:${month}`,
        date: `${month}-${String(day).padStart(2, "0")}`,
        amount,
        description,
        merchant: description,
        type: amount < 0 ? "expense" : "income",
        categoryId: amount < 0 ? "groceries" : "salary",
        transactionFingerprint: `fp${n}`,
        ...extra,
      });
      rows.get(accountId)!.push(row);
      return row;
    };
    add("a1", 25, 320000, "ACME LTD SALARY");
    add("a1", 1, -95000, "RENT");
    add("a1", 2, -50000, "TRANSFER TO SAVINGS");
    add("a5", 2, 50000, "TRANSFER FROM BARCLAYS");
    for (let i = 0; i < purchasesPerMonth; i++) {
      const merchant = merchants[Math.floor(random() * merchants.length)];
      const card = random() < 0.4;
      add(
        card ? "a3" : "a1",
        1 + Math.floor(random() * days),
        -(100 + Math.floor(random() * 12000)),
        merchant,
      );
    }
    for (let i = 0; i < 3; i++)
      add(
        "a3",
        Math.min(days, 10 + i * 5),
        100 + Math.floor(random() * 3000),
        `${merchants[i]} REFUND`,
        {
          kind: "refund",
          categoryId: undefined,
          isReviewed: false,
        },
      );
    const cardSpend = rows.get("a3")!.reduce((s, t) => s + t.amount, 0);
    if (cardSpend < 0) {
      add("a1", 20, cardSpend, "DIRECT DEBIT TO AMEX");
      add("a3", 20, -cardSpend, "PAYMENT RECEIVED THANK YOU");
    }
    for (const [accountId, list] of rows) {
      const opening = balance.get(accountId)!;
      const closing = list.reduce((s, t) => s + t.amount, opening);
      balance.set(accountId, closing);
      statements.push({
        id: `${accountId}:${month}`,
        accountId,
        institution: ledger.find((a) => a.id === accountId)!.institution,
        currency: "GBP",
        statementPeriodStart: `${month}-01`,
        statementPeriodEnd: `${month}-${String(days).padStart(2, "0")}`,
        openingBalance: opening,
        closingBalance: closing,
        transactionCount: list.length,
        sourceFilename: `synthetic-${accountId}-${month}.pdf`,
        sourceFileHash: `${accountId}:${month}`,
        importedAt: "2026-10-03T00:00:00.000Z",
        parserVersion: "synthetic",
        extractionMethod: "embedded-text",
        validationStatus: "reconciled",
        warnings: [],
      });
      transactions.push(...list);
    }
  }
  return { accounts: ledger, statements, transactions };
}
