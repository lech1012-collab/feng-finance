# Ways to save

"Ways to save" sits in Home's To do card. It looks for savings using only the
data on the device, and compares it with typical UK costs that ship inside the
app (`src/analytics/savings-benchmarks.ts`). Nothing is looked up online, and
nothing is sent anywhere. The "Compare deals" buttons open a regulator or
MoneyHelper page in the browser with `rel="noopener noreferrer"` and pass no
figures.

## What it checks

| Check                                                    | Evidence                                                                            | Figure                                                                                   |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Energy above typical                                     | 12 months of payments to known energy suppliers, net of supplier refunds            | Estimate against Ofgem price-cap rates and typical use for a small, medium or large home |
| Bill went up                                             | A monthly broadband, mobile or energy payment that rose at least 10% and £3         | Rise × 12                                                                                |
| Phone may be paid off                                    | The same mobile payment for 24+ months                                              | 40% of the yearly cost (Ofcom: budget brands 40–50% cheaper)                             |
| Insurance renewal                                        | A yearly insurance payment 300–365 days ago                                         | Amount above the ABI average when it is more than 25% higher                             |
| Insurance above average                                  | Car or home insurance paid yearly or monthly                                        | Amount above the ABI average when it is more than 25% higher                             |
| Card interest, overdraft, late, foreign and account fees | Charges named on statements in the last 12 months                                   | Exact total                                                                              |
| Spare cash                                               | A current account's lowest statement balance over 3 months, if it earns no interest | That balance (rounded down to £100) × average easy access rate                           |

Only GBP accounts are checked, because the benchmarks are UK figures.
"Not for me" hides an item by storing `saving:dismissed:<id>` in settings; a new
rise, renewal year or month of charges gets a new id.

## Benchmarks and when to update them

| Figure                                  | Value                                                                 | Applies to                     | Source                                                                                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Electricity unit rate / standing charge | 32.69p per kWh / 54.77p per day                                       | 1 Jan – 31 Mar 2027            | [Ofgem](https://www.ofgem.gov.uk/news/changes-energy-price-cap-between-1-january-and-31-march-2027)                                                             |
| Gas unit rate / standing charge         | 10.96p per kWh / 29.65p per day                                       | 1 Jan – 31 Mar 2027            | same                                                                                                                                                            |
| Typical use (low / medium / high)       | Electricity 1,600 / 2,500 / 3,800 kWh; gas 6,000 / 9,500 / 14,000 kWh | From 1 Jul 2026                | [Ofgem TDCV decision, 27 May 2026](https://www.ofgem.gov.uk/sites/default/files/2026-05/Review%20of%20typical%20domestic%20consumption%20values%20decision.pdf) |
| Broadband out of contract               | In-contract customers pay £7–£9 a month less                          | Feb 2026                       | [Ofcom](https://www.ofcom.org.uk/phones-and-broadband/bills-and-charges/new-ofcom-research-reveals-how-to-cut-phone-and-internet-bills)                         |
| Budget mobile                           | 40–50% cheaper than average                                           | Feb 2026                       | same                                                                                                                                                            |
| Average motor premium                   | £562                                                                  | Jul–Sep 2026                   | [ABI](https://www.abi.org.uk/media-hub/news-post/motor-insurance-payouts-remain-at-32-billion-for-second-consecutive-quarter)                                   |
| Average buildings and contents premium  | £375                                                                  | Jan–Mar 2026                   | [ABI](https://www.abi.org.uk/news/news-articles/2026/5/home-insurers-pay-out-846-million-to-support-households/)                                                |
| Average easy access savings rate        | 2.54%                                                                 | Start of Nov 2026 (Moneyfacts) | [Plain Savings, reporting Moneyfacts](https://www.plainsavings.co.uk/2026/11/17/savings-rates-edge-up-but-most-accounts-still-trail-inflation/)                 |

The medium home works out at £2,166 a year, which matches Ofgem's published
typical bill; a unit test checks this. Ofgem updates the cap every quarter
(next change 1 April 2027), so the energy rates are the first figures to go
stale.
