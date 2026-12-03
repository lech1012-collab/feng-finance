import { describe, expect, it } from "vitest";
import { cancelLink } from "./cancel-links";
import { detectSubscriptions, trialConversion } from "./subscriptions";
import { deeperInsights } from "./deeper";
import { accounts, transaction } from "../tests/helpers";

describe("cancel links", () => {
  it("matches common services from raw or normalised statement text", () => {
    expect(cancelLink("NETFLIX.COM")?.service).toBe("Netflix");
    expect(cancelLink("Spotify P1A2B3")?.service).toBe("Spotify");
    expect(cancelLink("DISNEY PLUS")?.service).toBe("Disney+");
    expect(cancelLink("AMAZON PRIME*AB12")?.service).toBe("Amazon Prime");
    expect(cancelLink("NOW TV")?.service).toBe("NOW");
  });
  it("sends store-billed services to the store that bills them", () => {
    expect(cancelLink("APPLE.COM/BILL")?.service).toBe("Apple");
    expect(cancelLink("GOOGLE *YouTube Premium")?.service).toBe("Google Play");
  });
  it("only links to https pages and has no link for unknown merchants", () => {
    expect(cancelLink("CORNER SHOP")).toBeUndefined();
    for (const name of ["NETFLIX", "APPLE.COM/BILL", "AUDIBLE", "ADOBE"])
      expect(cancelLink(name)?.url).toMatch(/^https:\/\//);
  });
});

const charge = (
  id: string,
  date: string,
  amount: number,
  merchant = "STREAMCO",
) =>
  transaction({
    id,
    transactionFingerprint: id,
    date,
    merchant,
    description: merchant,
    amount: -amount,
    categoryId: "entertainment",
  });

describe("trial conversions", () => {
  it("finds the first full charge after a paid trial", () => {
    expect(
      trialConversion(
        [charge("a", "2026-10-20", 99), charge("b", "2026-11-20", 1099)],
        "GBP",
      ),
    ).toEqual({
      trialAmount: 99,
      trialDate: "2026-10-20",
      fullAmount: 1099,
      fullDate: "2026-11-20",
      fullChargeId: "b",
    });
  });
  it("ignores small top-ups, long gaps and series without a trial", () => {
    // Full charge too small relative to the trial.
    expect(
      trialConversion(
        [charge("a", "2026-10-20", 99), charge("b", "2026-11-20", 299)],
        "GBP",
      ),
    ).toBeUndefined();
    // More than 45 days between trial and full price.
    expect(
      trialConversion(
        [charge("a", "2026-08-01", 99), charge("b", "2026-11-20", 1099)],
        "GBP",
      ),
    ).toBeUndefined();
    // No trial charge first.
    expect(
      trialConversion(
        [charge("a", "2026-10-20", 1099), charge("b", "2026-11-20", 1099)],
        "GBP",
      ),
    ).toBeUndefined();
  });
  it("lists a recent conversion as a subscription and raises one insight", () => {
    const rows = [
      charge("a", "2026-10-20", 99),
      charge("b", "2026-11-20", 1099),
    ];
    const [s] = detectSubscriptions(rows, [], "GBP", "2026-11-25");
    expect(s.trial?.fullAmount).toBe(1099);
    expect(s.needsReview).toBe(true);
    const insights = deeperInsights(
      rows,
      accounts,
      [],
      [],
      [],
      "2026-11",
      "GBP",
      "2026-11-25",
    );
    expect(
      insights.items.filter((i) => i.id.startsWith("trial-")),
    ).toHaveLength(1);
    expect(insights.items.find((i) => i.id.startsWith("trial-"))?.title).toBe(
      "Streamco: trial has ended",
    );
  });
  it("stops flagging the trial 60 days after the full charge", () => {
    const rows = [
      charge("a", "2026-06-20", 99),
      charge("b", "2026-07-20", 1099),
    ];
    expect(detectSubscriptions(rows, [], "GBP", "2026-11-25")).toEqual([]);
  });
});
