import { describe, it, expect } from "vitest";
import { categorize, matches } from "../categorization/engine";
import { defaultRules, defaultCategories } from "../storage/database";
import { duplicateStatus, statementDuplicate } from "./duplicates";
import { fingerprint } from "../domain/normalize";
import type { Rule, Statement } from "../domain/models";
import { accounts, transaction } from "../tests/helpers";
const rule: Rule = {
  id: "r",
  name: "My rule",
  match: "contains",
  pattern: "JOHN LEWIS",
  direction: "negative",
  categoryId: "shopping",
  priority: 100,
  builtIn: false,
};
describe("categorization order", () => {
  it("never applies another account or currency's manual category history", () => {
    const past = transaction({
      categoryId: "household",
      sourceMerchant: "WAITROSE",
      merchant: "My weekly shop",
    });
    expect(categorize(transaction(), [], [past]).categoryId).toBe("household");
    expect(
      categorize(transaction({ accountId: "a2" }), [], [past]).categoryId,
    ).toBeUndefined();
    expect(
      categorize(transaction({ currency: "EUR" }), [], [past]).categoryId,
    ).toBeUndefined();
  });
  it("keeps learned rules tied to the original merchant and records their origin", () => {
    const learned = {
      ...rule,
      match: "exact" as const,
      pattern: "WAITROSE",
      accountId: "a1",
    };
    const renamed = transaction({
      merchant: "Weekly groceries",
      sourceMerchant: "WAITROSE",
    });
    expect(categorize(renamed, [learned])).toMatchObject({
      categoryId: "shopping",
      categorySource: "rule",
      categoryRuleId: "r",
    });
    expect(
      categorize({ ...renamed, accountId: "a2" }, [learned]).categoryId,
    ).toBeUndefined();
    expect(renamed.merchant).toBe("Weekly groceries");
  });
  it("uses built-in merchants with amount direction", () => {
    expect(categorize(transaction(), defaultRules).categoryId).toBe(
      "groceries",
    );
    expect(
      categorize(transaction({ amount: 1000 }), defaultRules).categoryId,
    ).toBeUndefined();
  });
  it("applies user rules before built-ins", () =>
    expect(
      categorize(transaction(), [
        { ...rule, pattern: "WAITROSE", categoryId: "shopping" },
        ...defaultRules,
      ]).categoryId,
    ).toBe("shopping"));
  it("runs the higher-priority user rule before a lower-priority exact rule", () =>
    expect(
      categorize(transaction(), [
        { ...rule, pattern: "WAITROSE" },
        {
          ...rule,
          id: "exact",
          pattern: "WAITROSE",
          match: "exact",
          priority: 1,
          categoryId: "household",
        },
      ]).categoryId,
    ).toBe("shopping"));
  it("supports account, prefix and amount ranges", () => {
    const r = {
      ...rule,
      match: "starts-with" as const,
      pattern: "WAIT",
      accountId: "a1",
      minAmount: 500,
      maxAmount: 1500,
    };
    expect(matches(r, transaction())).toBe(true);
    expect(matches(r, transaction({ accountId: "a2" }))).toBe(false);
    expect(matches(r, transaction({ amount: -1600 }))).toBe(false);
  });
  it("respects linked transfers and explicit transfer rules", () => {
    expect(
      categorize(transaction({ isTransfer: true }), defaultRules).type,
    ).toBe("transfer");
    expect(
      categorize(transaction(), [
        {
          ...rule,
          pattern: "WAITROSE",
          categoryId: undefined,
          type: "transfer",
        },
      ]).isTransfer,
    ).toBe(true);
  });
  it("uses only consistent reviewed merchant history", () => {
    expect(
      categorize(transaction(), [], [transaction({ categoryId: "shopping" })])
        .categoryId,
    ).toBe("shopping");
    expect(
      categorize(
        transaction(),
        [],
        [
          transaction({ categoryId: "shopping" }),
          transaction({ categoryId: "groceries" }),
        ],
      ).categoryId,
    ).toBeUndefined();
  });
  it("avoids archived categories", () =>
    expect(
      categorize(
        transaction(),
        defaultRules,
        [],
        defaultCategories.map((c) => ({
          ...c,
          archived: c.id === "groceries",
        })),
      ).categoryId,
    ).toBeUndefined());
});
describe("duplicate protection", () => {
  it("detects exact PDFs and regenerated statements", () => {
    expect(
      statementDuplicate("abc", [{ sourceFileHash: "abc" } as Statement]),
    ).toBe(true);
    expect(
      statementDuplicate("different", [{ sourceFileHash: "abc" } as Statement]),
    ).toBe(false);
    expect(duplicateStatus(transaction(), [transaction()], true)).toBe(
      "certain",
    );
  });
  it("flags overlapping transactions as uncertain without balance evidence", () =>
    expect(duplicateStatus(transaction(), [transaction()])).toBe("possible"));
  it("recognizes balanced duplicates", () =>
    expect(
      duplicateStatus(transaction({ balanceAfterTransaction: 100 }), [
        transaction({ balanceAfterTransaction: 100 }),
      ]),
    ).toBe("certain"));
  it("preserves two legitimate same-day purchases with distinct balances", async () => {
    const a = transaction({ balanceAfterTransaction: 1000, occurrence: 0 });
    const b = transaction({
      id: "t2",
      balanceAfterTransaction: 0,
      occurrence: 1,
    });
    a.transactionFingerprint = await fingerprint(a);
    b.transactionFingerprint = await fingerprint(b);
    expect(a.transactionFingerprint).not.toBe(b.transactionFingerprint);
    expect(duplicateStatus(b, [a])).toBe("none");
    expect(duplicateStatus(b, [])).toBe("none");
  });
});
