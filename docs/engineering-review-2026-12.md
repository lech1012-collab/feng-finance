# Engineering review, December 2026 (v2.3.1)

A principal-engineering review of the codebase as of `3aaae84`, covering
financial calculations, import, persistence, privacy, performance and
dead code. All evidence uses synthetic data.

## Initial condition

The codebase was in better shape than a typical rapidly built app. It uses
integer minor units throughout, has strict TypeScript, 1,382 passing unit
tests, 184 passing Chromium browser tests, no `npm audit` findings, no
outbound requests other than the public ECB rate table, and explicit
verification gates on imports. The defects found were consistency problems
between parallel implementations, plus dead code and unnecessary install
weight.

## Issue register

Severity: **H** high, **M** medium, **L** low. Status: **Fixed** (with a
regression test), **Open** (documented, needs a decision or engineering
time).

| #   | Issue                                                                                                                                                                                                                                 | Root cause                                                                                                                     | Sev | Status                                                                                                                                       | Verification                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | Splitting one purchase removed the verified daily balance path for that statement (Balance trend, forecasts), while Home still called the closing balance reconciled.                                                                 | Four separate "statement rows" definitions. `datedBalanceHistory` counted split lines, so the row count and sum checks failed. | H   | Fixed: `statementLedgerRows` / `statementRowsById` used by balances, coverage, planning and evidence.                                        | `statement-ledger-consistency.test.ts` failed before, passes now.                                  |
| 2   | Accounts stored as `credit_card` (older backups, generic profiles) were treated as current accounts by about half the checks: import labels, the import concurrency guard and two (unmounted) balance components.                     | Two spellings of the same account type, checked ad hoc in 29 places.                                                           | M   | Fixed: `isCreditCardType()` everywhere.                                                                                                      | `account-type.test.ts`.                                                                            |
| 3   | "Today" was the UTC date in 15 places but the local date elsewhere. During BST, between 00:00 and 01:00 a statement closing today was future-dated and unverified, and screens disagreed about the current month.                     | `new Date().toISOString().slice(0, 10)` used as a default.                                                                     | M   | Fixed: `localIsoDate()` in `domain/dates`.                                                                                                   | `local-date.test.ts`; analytics suite under `TZ=Europe/London`.                                    |
| 4   | Refund classification was quadratic: about 272 ms per statement on a desktop CPU for a 5-year ledger (7,740 rows), repeated for every file in a batch.                                                                                | `markRefundCandidates` rescanned and re-normalised the whole ledger for every unreviewed credit.                               | M   | Fixed: lazy merchant index, about 11 ms.                                                                                                     | `refund-candidates-index.test.ts` checks results against the original definition and a time bound. |
| 5   | The service worker precached about 5.7 MB of OCR `.wasm` files that were never loaded.                                                                                                                                                | The `.wasm.js` builds embed their binary; the separate `.wasm` files were copied too.                                          | M   | Fixed: precache went from 23,370 KiB to 17,762 KiB.                                                                                          | `v22-pdf-ocr.spec.ts` checks the cache contents and offline OCR.                                   |
| 6   | Dead code: `matchTransfers`, `comparisons`, `comparableMonths`, `statementIsCurrent`, `balanceHistory`, and the unmounted `AccountBalances`, `BalanceChart` and `EncryptedBackup` components (about 1,500 lines with tests).          | Abandoned implementation paths kept alive only by their own tests.                                                             | L   | Fixed: removed.                                                                                                                              | `tsc -b`, full suites.                                                                             |
| 7   | `format:check` failed on `main` (11 files), and CI did not run it.                                                                                                                                                                    | No formatting gate.                                                                                                            | L   | Fixed: formatted, and CI now runs it.                                                                                                        | CI step.                                                                                           |
| 8   | Compact chart labels showed "£1000" for £999.60.                                                                                                                                                                                      | Unit chosen before rounding.                                                                                                   | L   | Fixed.                                                                                                                                       | `polish-formatters.test.ts`.                                                                       |
| 9   | A manual exchange rate takes precedence over any ECB rate, however old. A 2024 manual GBP→USD rate is still used for 2026 transactions even when fresh ECB rates exist. The figure is then flagged as stale, but it is not corrected. | `resolveRate` returns a direct manual rate before considering ECB crosses.                                                     | M   | Open: owner decision needed. Should manual rates act as a permanent override, or should the most recent rate win (with manual winning ties)? | n/a                                                                                                |
| 10  | Refund classification and transfer proposals run after the import transaction commits. If either throws, the statement is saved but the user sees an error, and retrying reports a duplicate.                                         | Post-commit enrichment is outside the audited mutation.                                                                        | M   | Open: move both into the import transaction, or show "saved, follow-up checks failed" with a retry.                                          | n/a                                                                                                |
| 11  | `ensureMonthsOpen` and `importMonthGuardDates` load every transaction for each guarded mutation, sometimes inside loops.                                                                                                              | Payday periods need salary rows; the full table is read each time.                                                             | L   | Open: read only salary rows (indexed by category) or cache per transaction. Measure on an iPhone first.                                      | n/a                                                                                                |
| 12  | There is no ESLint (no hooks, unused-import or floating-promise rules). Type checking is strict, but unused imports are not reported.                                                                                                 | Tooling gap.                                                                                                                   | L   | Open: add `typescript-eslint` with `no-floating-promises`, `react-hooks` and `noUnusedLocals`.                                               | n/a                                                                                                |
| 13  | WebKit browser tests could not run in the review container because its network policy blocks browser downloads.                                                                                                                       | Environment.                                                                                                                   | M   | Open: CI runs WebKit on every push. A physical iPhone pass remains a release gate (docs/iphone-checklist.md).                                | CI                                                                                                 |
| 14  | Two browser tests are intermittent: the keyboard file picker in `polish-safety.spec.ts` (fails 1 in 5 on the original build too) and the backup notice in `beta.spec.ts`.                                                             | Timing in the test; not caused by this review.                                                                                 | L   | Open                                                                                                                                         | Repeated runs against `3aaae84` and the branch.                                                    |

## Areas reviewed without new defects

- **Money:** integer minor units, BigInt formatting, exact proportional
  allocation, and safe-integer guards on every sum.
- **Import:** bank-specific readers with a generic fallback; a
  dates-outside-period guard; hash, fingerprint, source ID and cross-format
  duplicate detection; and statement-level hash idempotency. Concurrency
  checks run inside the import transaction. Overrides stay unverified.
- **Persistence:** five Dexie versions with upgrade tests. Demo and personal
  ledgers are swapped in one transaction. Backups are schema-validated, and
  a safety backup is taken before restore.
- **Security and privacy:** AES-GCM-256 with PBKDF2 at 600,000 iterations
  (iterations bounded on restore). The CSP limits `connect-src` to `self`
  and the ECB. The ECB request carries no credentials or referrer, and there
  is no telemetry or logging of financial data.
- **Cross-screen consistency:** Home, Analysis, category reports, month
  close and balance evidence all derive from `effectiveTransactions` and
  `financialType`. `golden-ledger.test.ts` checks them against
  hand-derived figures.

## Performance (synthetic 5-year ledger, 7,740 rows, 180 statements, Node on a desktop CPU)

| Calculation                            | Time           |
| -------------------------------------- | -------------- |
| `effectiveTransactions`                | 9.6 ms         |
| `markRefundCandidates`, all unreviewed | 272 ms → 11 ms |
| `monthlySeries` (12 months)            | 25 ms          |
| `findTransferProposals` (whole ledger) | 67 ms          |
| `datedBalanceHistory` (12 months)      | 11 ms          |
| `balanceOverview`                      | 32 ms          |
| `coverageMonthlySeries` (12 months)    | 28 ms          |

An iPhone is typically 3 to 5 times slower than this CPU. Only the refund
classifier was worth optimising.
