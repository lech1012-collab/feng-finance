/**
 * Typical UK costs used by "Ways to save". Every figure is a published
 * benchmark with its source and the date it applies to. They ship inside the
 * app and are only compared on this device; nothing is looked up online.
 * Update them when the source publishes a new figure (see docs/ways-to-save.md).
 * All money is in integer pence.
 */
export type HomeSize = "small" | "medium" | "large";

/**
 * Ofgem price cap, 1 January to 31 March 2027, Direct Debit, dual fuel
 * (Ofgem, 25 November 2026). Rates are in hundredths of a penny so totals stay
 * whole: 32.69p per kWh is 3269. Usage is Ofgem's typical domestic consumption
 * values from 1 July 2026 (decision of 27 May 2026): low, medium and high.
 * The medium home works out at Ofgem's published £2,166 a year.
 */
export const ENERGY_CAP = {
  asOf: "Jan–Mar 2027",
  source: "Ofgem energy price cap",
  sourceUrl:
    "https://www.ofgem.gov.uk/news/changes-energy-price-cap-between-1-january-and-31-march-2027",
  electricityUnitRate: 3269,
  electricityStandingCharge: 5477,
  gasUnitRate: 1096,
  gasStandingCharge: 2965,
  usage: {
    small: { electricityKwh: 1600, gasKwh: 6000 },
    medium: { electricityKwh: 2500, gasKwh: 9500 },
    large: { electricityKwh: 3800, gasKwh: 14000 },
  } satisfies Record<HomeSize, { electricityKwh: number; gasKwh: number }>,
};

/** Typical yearly gas and electricity bill in pence for a home size under the cap. */
export function typicalEnergyYear(size: HomeSize) {
  const usage = ENERGY_CAP.usage[size];
  const hundredths =
    usage.electricityKwh * ENERGY_CAP.electricityUnitRate +
    365 * ENERGY_CAP.electricityStandingCharge +
    usage.gasKwh * ENERGY_CAP.gasUnitRate +
    365 * ENERGY_CAP.gasStandingCharge;
  return Math.round(hundredths / 100);
}

/** Ofcom (26 Feb 2026): in-contract broadband customers spend £7 to £9 a
 * month less than out-of-contract customers. The lower end is used. */
export const BROADBAND_OUT_OF_CONTRACT = {
  monthlyExtra: 700,
  asOf: "Feb 2026",
  source: "Ofcom pricing research",
  sourceUrl:
    "https://www.ofcom.org.uk/phones-and-broadband/bills-and-charges/new-ofcom-research-reveals-how-to-cut-phone-and-internet-bills",
};

/** Ofcom (26 Feb 2026): budget mobile brands are 40% to 50% cheaper than
 * average prices. The lower end is used. */
export const MOBILE_BUDGET = {
  percentCheaper: 40,
  asOf: "Feb 2026",
  source: "Ofcom pricing research",
  sourceUrl:
    "https://www.ofcom.org.uk/phones-and-broadband/bills-and-charges/new-ofcom-research-reveals-how-to-cut-phone-and-internet-bills",
};

/** Association of British Insurers average premiums paid. */
export const INSURANCE_AVERAGES = {
  car: {
    yearly: 56200,
    asOf: "Jul–Sep 2026",
    source: "ABI average motor premium",
    sourceUrl:
      "https://www.abi.org.uk/media-hub/news-post/motor-insurance-payouts-remain-at-32-billion-for-second-consecutive-quarter",
  },
  home: {
    yearly: 37500,
    asOf: "Jan–Mar 2026",
    source: "ABI average buildings and contents premium",
    sourceUrl:
      "https://www.abi.org.uk/news/news-articles/2026/5/home-insurers-pay-out-846-million-to-support-households/",
  },
};

/** Moneyfacts average easy access savings rate, start of November 2026, in
 * hundredths of a percent (2.54% is 254). */
export const EASY_ACCESS_RATE = {
  basisPoints: 254,
  asOf: "Nov 2026",
  source: "Moneyfacts average easy access rate",
  sourceUrl:
    "https://www.plainsavings.co.uk/2026/11/17/savings-rates-edge-up-but-most-accounts-still-trail-inflation/",
};

/** Neutral pages that list regulator-accredited comparison sites or explain
 * how to switch. Opening one passes no figures from Feng. */
export const COMPARE_LINKS = {
  energy: {
    label: "Compare energy deals",
    url: "https://www.ofgem.gov.uk/switch-energy-supplier",
    host: "Ofgem",
  },
  broadband: {
    label: "Compare broadband deals",
    url: "https://www.ofcom.org.uk/phones-and-broadband/saving-money/price-comparison",
    host: "Ofcom",
  },
  mobile: {
    label: "Compare mobile deals",
    url: "https://www.ofcom.org.uk/phones-and-broadband/saving-money/price-comparison",
    host: "Ofcom",
  },
  carInsurance: {
    label: "How to get a better car insurance deal",
    url: "https://www.moneyhelper.org.uk/en/everyday-money/insurance/car-insurance-what-you-need-to-know",
    host: "MoneyHelper",
  },
  homeInsurance: {
    label: "How to get a better home insurance deal",
    url: "https://www.moneyhelper.org.uk/en/everyday-money/insurance/home-insurance-how-to-get-the-best-deal",
    host: "MoneyHelper",
  },
  insurance: {
    label: "How to shop around for insurance",
    url: "https://www.moneyhelper.org.uk/en/everyday-money/insurance/car-insurance-what-you-need-to-know",
    host: "MoneyHelper",
  },
  cardInterest: {
    label: "How balance transfers work",
    url: "https://www.moneyhelper.org.uk/en/everyday-money/credit/deciding-whether-to-transfer-your-credit-card-balance",
    host: "MoneyHelper",
  },
  overdraft: {
    label: "How overdraft charges work",
    url: "https://www.moneyhelper.org.uk/en/blog/savings/what-the-changes-to-overdraft-fees-mean-for-you",
    host: "MoneyHelper",
  },
  bankFees: {
    label: "How to choose a bank account",
    url: "https://www.moneyhelper.org.uk/en/everyday-money/banking/how-to-choose-the-right-bank-account",
    host: "MoneyHelper",
  },
  savings: {
    label: "How easy access savings work",
    url: "https://www.moneyhelper.org.uk/en/savings/types-of-savings/instant-access-savings-accounts",
    host: "MoneyHelper",
  },
} as const;
export type CompareLinkKey = keyof typeof COMPARE_LINKS;
