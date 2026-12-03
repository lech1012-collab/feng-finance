import { expect, it } from "vitest";
import type { Transaction } from "../domain/models";
import { normalizeMerchant } from "../domain/normalize";
import {
  markRefundCandidates,
  refundCandidates,
} from "./effective-transactions";
import { syntheticHistory } from "../tests/synthetic-history";

/** The original quadratic definition, kept as an executable specification. */
function specification(credit: Transaction, transactions: Transaction[]) {
  if (credit.amount <= 0) return [];
  const key = (t: Transaction) =>
    normalizeMerchant(t.sourceMerchant ?? t.merchant ?? t.description);
  const merchant = key(credit);
  if (!merchant) return [];
  const already = new Map<string, number>();
  for (const refund of transactions) {
    if (refund.id === credit.id || refund.kind !== "refund") continue;
    for (const a of refund.refundAllocations ?? [])
      already.set(
        a.transactionId,
        (already.get(a.transactionId) ?? 0) + a.amount,
      );
  }
  return transactions
    .filter((p) => {
      const age = (Date.parse(credit.date) - Date.parse(p.date)) / 86400000;
      return (
        p.amount < 0 &&
        !p.parentId &&
        !p.isTransfer &&
        !p.transferPairId &&
        p.currency === credit.currency &&
        !!p.isDemo === !!credit.isDemo &&
        age >= 0 &&
        age <= 90 &&
        key(p) === merchant &&
        -p.amount - (already.get(p.id) ?? 0) >= credit.amount
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

it("finds the same refund candidates as the specification over two years", () => {
  const { transactions } = syntheticHistory(2, 60);
  // Allocate every other refund to its newest candidate purchase.
  let toggle = false;
  const ledger = transactions.map((t) => {
    if (t.kind !== "refund" || !(toggle = !toggle)) return t;
    const target = specification(t, transactions)[0];
    return target
      ? {
          ...t,
          refundAllocations: [{ transactionId: target.id, amount: t.amount }],
        }
      : t;
  });
  const credits = ledger.filter((t) => t.amount > 0);
  expect(credits.length).toBeGreaterThan(50);
  for (const credit of credits)
    expect(refundCandidates(credit, ledger).map((t) => t.id)).toEqual(
      specification(credit, ledger).map((t) => t.id),
    );
});

it("classifies thousands of unreviewed credits without a quadratic scan", () => {
  const { transactions } = syntheticHistory(5, 120);
  const unreviewed = transactions.map((t) => ({ ...t, isReviewed: false }));
  const started = performance.now();
  const classified = markRefundCandidates(unreviewed);
  // Previously ~270 ms on a desktop CPU for this ledger; an iPhone is slower.
  expect(performance.now() - started).toBeLessThan(150);
  expect(classified.filter((t) => t.kind === "refund").length).toBeGreaterThan(
    0,
  );
});
