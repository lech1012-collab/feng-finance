# Real iPhone Safari checklist

Record iOS version, device, deployment origin and app version. These checks must be done on an actual device; automated WebKit is not a substitute. Use synthetic data first.

- [ ] Open Planning through the main navigation, confirm centred Home navigation, edit a budget with the decimal keyboard, save/reload, switch budget months and forecast horizons, inspect projected dates/assumptions and open a payment's source transactions. Confirm incomplete history withholds balance estimates.

- [ ] Settings → Reminders: change review day, disable/re-enable, reload and verify persistence. Export the generic calendar file; import into the device's calendar, verify 09:00 local time and alert permissions, and test an alert with Feng closed. Check desktop calendar import too. Remove test events afterwards; Feng does not synchronize or remove exported events.

- [ ] Open HTTPS site in Safari; first load has no blocking errors or horizontal overflow at 390 × 844 and larger iPhone sizes.
- [ ] Share → Add to Home Screen → Open as Web App → Add; icon/name appear correctly.
- [ ] Launch icon; app is standalone, correct theme and safe-area top/bottom padding; navigation and import confirmation clear the home indicator.
- [ ] Select a PDF in Files (On My iPhone and iCloud Drive); handle an iCloud file that first needs to download.
- [ ] Select multiple PDFs where the picker supports it; review together and confirm once; one failed file can be retried/skipped without losing completed imports.
- [ ] Import generated Barclays, Amex and Revolut PDFs; compare all rows, signs, counts and balances.
- [ ] Repeat with one ordinary monthly batch and one previously troublesome batch on a physical iPhone. Use a separate test profile with an empty ledger. Keep source PDFs and comparison notes on the device. Before opening Feng, read each printed transaction into a private comparison list with its date, description, signed amount and page. Record opening and closing balances and any printed money-in and money-out totals separately.
- [ ] Select the batch in Files, time the journey through confirmation, and count correct rows that required manual intervention. Compare imported rows one to one, including repeated amounts and blank-date continuation rows. Check debit and credit totals independently. For cards, distinguish the statement issue date from a printed period and transaction amounts from sidebar credit limits. Record counts of missing, extra, incorrect and unnecessarily flagged rows. The target for an ordinary supported batch is zero of each and confirmation in under one minute. Keep exact duplicates, deliberately overlapping periods and genuine exceptions separate when assessing the result.
- [ ] Verify a multiline/page-break transaction, two identical purchases, a refund, a foreign currency reference and credit-card payment.
- [ ] Validation-warning fixture requires explicit override; exact duplicate requires separate override; unchecked possible duplicates remain visible.
- [ ] Scan fixture starts local OCR, keeps scrolling responsive, requires amount verification and reconciles.
- [ ] Portrait and landscape, scrolling, large text/200% zoom, keyboard, date/select controls, touch targets and VoiceOver labels remain usable.
- [ ] Dashboard month navigation, categories → Analyse, Uncategorized → Transactions, search/filters, transaction edits/rules, manual transfers and Property analysis work.
- [ ] Wait for Offline ready; enable airplane mode; force-close and relaunch; historical dashboard/transactions/edits/analysis work.
- [ ] Import a digital PDF and scanned PDF in airplane mode (files must already be local).
- [ ] Export backup in airplane mode; save to Files; reopen JSON; export CSV and inspect decimal amounts.
- [ ] Restore valid backup after explicit replace warning; counts/categories/rules/transfer links survive. Invalid/future backup leaves data intact.
- [ ] Delete demo preserves separate synthetic imports; erasing all local data requires the exact text ERASE.
- [ ] Load a previous app release, deploy an updated release; the update banner appears on Home; ignore safely, then finish review and tap Reload; database contents persist.
- [ ] Import a large statement and inspect responsiveness/memory; measure typical digital monthly workflow against the one-minute goal.
- [ ] Restore a 20,000-row synthetic backup; search/filter monthly pages, analysis and backup remain responsive. Record timings rather than assuming simulator results apply.
- [ ] Safari Web Inspector network check: no financial data leaves the device; imports work disconnected.
- [ ] Export a backup, restart device, confirm data remains; test browser storage/persistence settings. Do not treat this as guaranteed retention.

Only after those checks, test private real statements from ignored `private-fixtures/`, compare each transaction and closing balance locally and record layout differences using synthetic reproductions. Do not share real financial screenshots or traces.

## Beta introduction and recovery

- [ ] On a fresh Safari profile, the first notice explains beta accuracy, local data/developer access, financial-advice limits and demo-first use. Escape/back does not bypass it. Both choices remain reachable at 320px and 200% text.
- [ ] Explore with demo data loads fictitious accounts. Import my statements opens Files from the same tap; cancellation retains the current screen. The notice does not repeat after successful acknowledgement and relaunch.
- [ ] Protected-storage permission is requested after acknowledgement. About and feedback shows Protected or the browser-clearing warning accurately; denying permission does not prevent backup or use.
- [ ] In a Safari tab, installation help says Share → Add to Home Screen → Add. Not now suppresses the banner for seven days; Don't show again persists. No more than three banner appearances occur. Installed mode suppresses it. In another iOS browser, Copy link helps open Safari.
- [ ] Import a fictitious statement in a Safari tab. The separate-storage warning explains exporting and restoring in the installed app, rather than promising shared data. An import older than seven days without a backup prompts Save backup; saving suppresses the reminder.
- [ ] On desktop, a browser-provided install prompt is retained until Settings → Install help. Clicking Install Feng invokes it; browsers without the event still show manual guidance.
- [ ] On an update, the banner remains hidden during import, sorting, editing and open dialogs. Return Home and explicitly Reload. What's new appears once, with at most five release points and Please test; dismissing preserves records.
- [ ] Upgrade a previous schema containing fictitious transactions, a receipt and a PIN. Settings → Restore previous data previews the local safety snapshot and requires confirmation. Restore replaces subsequent edits and reinstates the prior records and lock credentials. The database remains at the newer additive schema. Verify expiry after 14 days on an expendable profile.
- [ ] Send feedback opens a warning before any form/email. Its technical details omit statements, merchant names, figures and account identifiers. Optional copied diagnostics replace every cell's text, dates and amounts with placeholders. Keeping raw diagnostics is off by default and disabling it clears retained diagnostics.

## Version 1.1 appearance and review

- [ ] With no saved theme, follows System. Settings → Appearance → Light and Dark each persist through relaunch; System follows the device preference.
- [ ] Home, Import, Analyse and transaction details have readable, non-overlapping controls at the device's default and enlarged text sizes.
- [ ] Import is reachable from the bottom navigation; confirmation remains above the home indicator and the last editable field can scroll fully into view.
- [ ] The review starts with extraction exceptions; All transactions reveals editable rows without obscuring the confirmation button.
- [ ] A private personal-rules JSON can be selected from Files, previewed and applied; the expected categories/transfers appear in existing transactions and after the next import.
- [ ] After importing statements, Home selects their latest closing-balance or activity month. Import an October card statement containing only September purchases: Home shows its October closing debt, while September spending remains available through the month selector.
- [ ] Check Barclaycard issue-date-only and Amex date-exception statements: reconciled card debt stays visible and dated, monthly history stays incomplete, and charts show only verified closing points where daily coverage cannot be established. Older statement balances are labeled; a known unverified balance shows its reported amount and reason.

## Direct sorting gestures

- [ ] Swiping a transaction sideways opens category choices; scrolling the list vertically does not.
- [ ] Dragging the transaction card onto a visible tile saves once; dropping elsewhere or interrupting the touch saves nothing.
- [ ] Category tiles can also be tapped, including after searching, with no separate Save action.
- [ ] Every manual choice becomes a default automatically; matching uncategorized records use the same account and amount direction. Undo restores the records and learned rule.
- [ ] The next uncategorized card appears after a choice; completing the queue returns to the list.
- [ ] Month-selector swipes work without triggering Safari navigation from the middle of the screen.
- [ ] VoiceOver can open the sheet, choose a tile, Undo and close it; focus remains within the modal while open.

- Open Subscription review from Home; swipe a charge left to plan cancellation and right to keep it. Scroll vertically without changing status.
- Open All detected to reverse a decision. Mark a fictitious service cancelled, reload, and confirm its state persists under Cancellation plans.
- Inspect source charges and check category/amounts are unchanged. Confirm the provider separately before marking a real cancellation.

- Confirm Import · Transactions · Home · Analyse · Planning, with Home central and Settings in the header. Data colors remain consistent across section accents in dark and light modes.
- Tap a Home category, swipe its month selector, switch six/twelve-month history, and tap a chart bar or month tile to inspect matching transactions.
- Verify partial coverage is labelled, income ratios identify their denominator, and unavailable historical statistics do not show a misleading zero.
- Check Shopping and Property overviews at enlarged text size, including subcategories, standard deviation and the source transaction links.

- [ ] Home Import statement and the Import tab each open Files in one tap; cancelling keeps the current screen.
- [ ] Selecting multiple PDFs processes every statement into one review, with issues first, duplicates skipped and one confirmation returning Home.
- [ ] Compare Cash and positive Card debt to source statements. A missing account leaves Net position unavailable; no income source leaves income unknown. Check balance-range changes and historical gaps.
- [ ] Tap Uncategorized on Home, sort one row, then confirm it disappears from the all-dates queue. Repeat via the detailed editor; Undo returns it.
- [ ] Main category filter buttons work comfortably by touch and every transaction has a readable status label.
- [ ] Home balance and cash-flow chart tooltips work by touch. Expense bars are below zero. Missing balance months show gaps.
- [ ] Analyse category selection shows category plots, average/deviation and percentage of income.

## UX review release

- [ ] Check 320px and 375px widths, portrait/landscape, and 150–200% text size. The sticky import footer stays above the bottom navigation and home indicator.
- [ ] Tap a missing-month placeholder: it says No statements, without presenting zero income or spending.
- [ ] Change Analyse between 1/3/6/12 months, YTD and custom. Cards, charts and transaction evidence share the displayed dates.
- [ ] Skip a sorting item; it stays uncategorized and is deferred until the next sorting session. The last Skip closes the sheet.
- [ ] Swipes beginning inside the leftmost 20px preserve the Safari back gesture. Vertical scrolling does not categorize a transaction.
- [ ] Generate a backup, save the download in Files, inspect the restore preview, then cancel without changing records. Full erasure stays disabled until ERASE is typed.
- [ ] Switch account currency in Settings. If other accounts are hidden, their currency and count remain visible in the scope notice.
- [ ] On desktop, drag a selected batch to a suggested category, scroll the category rail during a drag, cancel with Escape, and verify Undo restores all changed records/defaults.

## Remaining UX review checks (1.9.2)

- [ ] Cash-flow spending bars visibly extend below zero; income remains above it. Check 12-month labels and missing months in both themes.
- [ ] Categorize one of seven pending payments, then Undo. All seven return and queue progress includes them; a previously skipped item remains deferred.
- [ ] Type in category search and use keyboard Undo: only the text changes. Detail navigation waits for any category save.
- [ ] Restore preview counts and labels stay separate at 320px and 200% text. Invalid, incompatible or inconsistent backups explain recovery without exposing their contents or changing local records.
- [ ] Change bank or statement dates in an otherwise reconciled import. The statement header asks for a new parse and confirmation remains unavailable until review succeeds.
- [ ] On desktop, hover/focus/select a transaction: Select and Categorize remain beside its amount without covering it. Dragging disables those actions.

## Final-polish candidate: physical checks still required

The seven browser setups and the screenshots in `FINAL-POLISH-REPORT.md` are automated evidence, not a substitute for this list. Record the device, iOS version, date and result for each check.

- [ ] At default and enlarged text, enter DD/MM/YYYY or eight UK-order digits in filters, a manual transaction and a planning due date. The full date stays visible. Invalid edits must not save the old date.
- [ ] Open the named calendar action in iPhone Safari and installed mode, choose a date, and confirm the visible UK date and saved date agree.
- [ ] With VoiceOver, complete Import → Home → sorting → Undo. Check focus trapping, announcements and restoration to the triggering object.
- [ ] Verify the real keyboard and home indicator do not hide the final date field, transaction row, toast Undo or sheet footer.
- [ ] Compare a small iPhone, a large iPhone and a desktop; record any chart, light-theme or 200%-text issue.
- [ ] Review a recurring same-bill/separate-bills choice and Undo without changing original imported amounts.

## Release-review journeys for 2.3.1

Record results separately for Safari and the installed PWA. Use disposable
profiles and fictitious statements for recovery, migration and deletion checks.

- [ ] Import the synthetic September planning statement into a fresh profile.
      Repeat after exploring the demo in a second profile. Cancel Files once and
      check that the demo is still open. After confirmation and reload, both
      personal profiles show one account, three transactions, £3,000 income, £122
      spending, +£2,878 net cash flow and £9,636 cash for September. Compare
      Activity, outstanding tasks, category totals and the same forecast horizon.
- [ ] Upgrade a disposable profile containing demo and personal records. Check
      each ledger's source statements, rules, attachments and history. Switch back
      twice while offline and verify both ledgers retain their edits.
- [ ] Select four clean Files together. Identify all four receipts before
      confirming. Repeat with an ambiguous transaction. Open its correction in one
      tap, type with the decimal keyboard, background Feng, and resume. Record
      separately what survives ordinary navigation and an actual iOS process eviction.
- [ ] With Larger Text and VoiceOver, navigate all five named tabs. Test the
      external keyboard, focus after closing a sheet, landscape and the home indicator.
- [ ] Resolve one matched card repayment, Undo, decline and confirm the
      resulting review counts. Check that the confirmed pair contributes zero to
      income and spending.
- [ ] Open Forecast from a historical month. Read its future start and end
      dates. Change horizon, return to Calendar and verify the historical month.
- [ ] Export an encrypted backup and locate its named file in Files. Follow
      the restore link on a disposable fresh install. Cancel a preview, try a
      wrong password, then explicitly replace the destination and verify totals.
      Check device lock and Face ID after backgrounding. Import a reminder into
      Calendar and observe the alert while Feng is closed.

## Chart inspection

- On Home, tap a month in Cash flow and drag horizontally. The readout stays
  above the plot, with a visible vertical selection line and highlighted bars.
- Lift your finger and move away: the selected month remains visible.
- Start a vertical swipe over the plot: the page scrolls and the selected month
  stays unchanged. Check diagonal swipes and pinch zoom in iPhone Safari.
- Tap Partial in the readout, close its explanation and resume inspection.
- In a category, inspect several months and tap the month above the plot to
  open its transactions. Verify income share and missing-data wording.
- Inspect a balance date, including a gap. Its value stays above the chart;
  missing or unverified dates do not become zero or joined line segments.
- Repeat in light/dark appearance, portrait/landscape and enlarged text.
- With an external keyboard or VoiceOver, verify the named adjustable chart,
  arrow keys, Home/End and access to the values table/source links.
