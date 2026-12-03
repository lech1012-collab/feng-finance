import { describe, it, expect, vi } from "vitest";
import {
  convertMinor,
  downloadEcbRates,
  workingDayAge,
  projectedReportingTransactions,
  RATE_URL,
} from "./fx";
import { transaction } from "../tests/helpers";
import type { FxRate } from "../domain/models";
const rates: FxRate[] = [
  {
    id: "gbp",
    date: "2026-09-04",
    base: "EUR",
    quote: "GBP",
    rate: "0.8571",
    source: "ecb",
  },
  {
    id: "usd",
    date: "2026-09-04",
    base: "EUR",
    quote: "USD",
    rate: "1.1723",
    source: "ecb",
  },
];
describe("private exact currency conversion", () => {
  it("uses the previous actual working day for Sunday 6 September 2026", () =>
    expect(
      convertMinor(12000, "EUR", "GBP", "2026-09-06", rates),
    ).toMatchObject({ amount: 10285, date: "2026-09-04" }));
  it("crosses through EUR and preserves signs", () =>
    expect(convertMinor(-8571, "GBP", "USD", "2026-09-06", rates)?.amount).toBe(
      -11723,
    ));
  it("finds the latest common quoted date without using a future or mismatched cross rate", () => {
    const history: FxRate[] = [
      ...rates,
      {
        id: "new-gbp",
        date: "2026-09-07",
        base: "EUR",
        quote: "GBP",
        rate: "0.9",
        source: "ecb",
      },
      {
        id: "new-usd",
        date: "2026-09-08",
        base: "EUR",
        quote: "USD",
        rate: "1.2",
        source: "ecb",
      },
    ];
    expect(
      convertMinor(8571, "GBP", "USD", "2026-09-08", history),
    ).toMatchObject({ amount: 11723, date: "2026-09-04" });
    expect(
      convertMinor(10000, "EUR", "GBP", "2026-09-06", history),
    ).toMatchObject({ amount: 8571, date: "2026-09-04" });
    expect(
      convertMinor(10000, "EUR", "GBP", "2026-09-07", history),
    ).toMatchObject({ amount: 9000, date: "2026-09-07" });
    expect(
      convertMinor(10000, "EUR", "GBP", "2026-09-01", history),
    ).toBeUndefined();
  });
  it("keeps originals untouched and reports missing conversions explicitly", () => {
    const source = transaction({
      currency: "EUR",
      amount: -12000,
      date: "2026-09-06",
    });
    const projected = projectedReportingTransactions([source], "GBP", rates);
    expect(source.amount).toBe(-12000);
    expect(source.currency).toBe("EUR");
    expect(projected.transactions[0].amount).toBe(-10285);
    expect(projectedReportingTransactions([source], "GBP", []).missing).toEqual(
      [source],
    );
  });
  it("handles minor-unit precision and manual dated overrides", () => {
    expect(
      convertMinor(100, "JPY", "GBP", "2026-09-06", [
        {
          id: "manual",
          date: "2026-09-01",
          base: "JPY",
          quote: "GBP",
          rate: "0.005",
          source: "manual",
        },
      ])?.amount,
    ).toBe(50);
  });
  it("uses the most recent rate: a manual rate never overrides a newer ECB rate", () => {
    const manual = {
      id: "manual",
      date: "2024-01-02",
      base: "USD",
      quote: "GBP",
      rate: "0.5",
      source: "manual" as const,
    };
    const ecb = (date: string, quote: string, rate: string) => ({
      id: `ecb:${date}:${quote}`,
      date,
      base: "EUR",
      quote,
      rate,
      source: "ecb" as const,
    });
    const rates = [
      manual,
      ecb("2026-10-15", "USD", "1.25"),
      ecb("2026-10-15", "GBP", "0.85"),
    ];
    // $100.00 × (0.85 / 1.25) = £68.00 from the newer official cross rate.
    expect(
      convertMinor(10000, "USD", "GBP", "2026-10-16", rates),
    ).toMatchObject({ amount: 6800, date: "2026-10-15", source: "ecb" });
    // Before any official rate exists, the manual rate still applies.
    expect(
      convertMinor(10000, "USD", "GBP", "2024-06-01", rates),
    ).toMatchObject({ amount: 5000, date: "2024-01-02", source: "manual" });
    // A manual rate entered on or after the newest official rate wins.
    const sameDay = [
      ...rates,
      { ...manual, id: "m2", date: "2026-10-15", rate: "0.7" },
    ];
    expect(
      convertMinor(10000, "USD", "GBP", "2026-10-16", sameDay),
    ).toMatchObject({ amount: 7000, source: "manual" });
  });
  it("counts weekends without treating them as working days", () =>
    expect(workingDayAge("2026-09-04", "2026-09-08")).toBe(2));
  it("requests only the fixed public table, without cookies, body or identifiers", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        "TIME_PERIOD,CURRENCY,CURRENCY_DENOM,OBS_VALUE\n2026-09-04,GBP,EUR,0.8571",
    });
    expect((await downloadEcbRates(fetcher))[0].rate).toBe("0.8571");
    expect(fetcher).toHaveBeenCalledWith(RATE_URL, {
      method: "GET",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      headers: { Accept: "text/csv" },
    });
  });
});
