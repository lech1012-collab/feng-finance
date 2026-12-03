import { describe, expect, it } from "vitest";
import { datedBalanceHistory } from "./balances";
import { statementBalanceEvidence } from "./statement-balances";
import { transactionSplitRows } from "../storage/accuracy";
import { balanceTrendFixture } from "../tests/balance-trend";

/** Independently derived: Barclays opens at £1,000.00, receives £500.00 on
 * 15 Sep and spends £565.00 on 20 Sep, so it closes at £935.00. Splitting the
 * £565.00 purchase into categories changes analysis only, never the balance. */
describe("statement ledger rows are consistent across calculations", () => {
  const today = "2026-12-01";
  const fixture = balanceTrendFixture();
  const bank = fixture.statements.find((s) => s.id === "bank")!;
  const purchase = fixture.transactions.find((t) => t.id === "bank-shop")!;
  const splitParent = { ...purchase, kind: "split_parent" as const };
  const children = transactionSplitRows(purchase, [
    { amount: -40000, categoryId: "groceries" },
    { amount: -16500, categoryId: "household" },
  ]);
  const withSplit = [
    ...fixture.transactions.filter((t) => t.id !== "bank-shop"),
    splitParent,
    ...children,
  ];
  const bankOnly = fixture.accounts.filter((a) => a.id === "a1");

  it("keeps the verified closing balance after a split", () => {
    expect(
      statementBalanceEvidence(
        bank,
        withSplit.filter((t) => t.statementId === "bank"),
        today,
      ).status,
    ).toBe("reconciled");
  });

  it("reconstructs the same daily path with and without a split", () => {
    const path = (rows: typeof withSplit) => {
      const history = datedBalanceHistory(
        bankOnly,
        [bank],
        rows,
        "2026-09",
        "GBP",
        1,
        today,
      );
      return history.data.map((p) => p.balances.account0);
    };
    expect(path(withSplit)).toEqual(path(fixture.transactions));
  });

  it("keeps the reconstructed daily balance path after a split", () => {
    const history = datedBalanceHistory(
      bankOnly,
      [bank],
      withSplit,
      "2026-09",
      "GBP",
      1,
      today,
    );
    const at = (date: string) =>
      history.data.find((p) => p.date === date)?.balances.account0;
    expect(at("2026-09-14")).toBe(100000);
    expect(at("2026-09-15")).toBe(150000);
    expect(at("2026-09-20")).toBe(93500);
    expect(at("2026-09-30")).toBe(93500);
  });
});
