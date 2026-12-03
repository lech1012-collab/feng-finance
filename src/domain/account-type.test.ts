import { describe, expect, it } from "vitest";
import { isCreditCardType } from "./account-type";
import { findTransferProposals } from "../transfers/engine";
import { accounts, transaction } from "../tests/helpers";

describe("credit card account types", () => {
  it("treats both stored spellings as the same liability", () => {
    expect(isCreditCardType("credit")).toBe(true);
    expect(isCreditCardType("credit_card")).toBe(true);
    for (const type of ["current", "savings", "loan", "mortgage"] as const)
      expect(isCreditCardType(type)).toBe(false);
    expect(isCreditCardType(undefined)).toBe(false);
  });

  it("classifies a repayment to a legacy credit_card account as a card repayment", () => {
    const card = { ...accounts[2], accountType: "credit_card" as const };
    const proposals = findTransferProposals(
      [
        transaction({ id: "out", amount: -25000, description: "AMEX" }),
        transaction({
          id: "in",
          accountId: card.id,
          amount: 25000,
          description: "PAYMENT RECEIVED",
        }),
      ],
      [accounts[0], card],
    );
    expect(proposals.map((p) => p.pairKind)).toEqual(["card_repayment"]);
  });
});
