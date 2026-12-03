import { localToday } from "../analytics/reminders";
import { Link } from "react-router-dom";
import { useMemo } from "react";
import { CreditCard, Wallet } from "lucide-react";
import type { Pot, Transaction } from "../domain/models";
import {
  statementBalanceEvidence,
  statementBalanceDate,
} from "../analytics/statement-balances";
import {
  latestValuation,
  liabilityTypes,
  valuationStale,
} from "../analytics/net-worth";
import { convertMinor, workingDayAge } from "../analytics/fx";
import { monthBounds, monthOffset, formatUkDate } from "../domain/dates";
import { money, safeSum } from "../domain/money";
import { potsOverview } from "../analytics/planning-v2";
import { manualCashBalance } from "../analytics/manual-cash";
import { reportingBalanceHistory } from "../analytics/reporting-balance-history";
import { BalanceTrend, type BalanceTrendProps } from "./BalanceTrend";
import { ContextHelp } from "./ContextHelp";
import { QualifiedFigure } from "./QualifiedFigure";
import type { ReportingUpcomingPayment } from "../analytics/reporting-forecast";
import { leftToSpend, potSavingDue } from "../analytics/left-to-spend";

type PositionSummaryProps = BalanceTrendProps & {
  pots: Pot[];
  historyOnly?: boolean;
  /** Supplied only when the selected month is the current period. */
  leftToSpendContext?: {
    upcoming: ReportingUpcomingPayment[];
    periodStart: string;
    periodEnd: string;
    payday: boolean;
  };
};
export function PositionSummary(props: PositionSummaryProps) {
  return props.historyOnly ? (
    <BalanceTrend {...props} />
  ) : (
    <PositionSnapshot {...props} />
  );
}

function PositionSnapshot({
  accounts,
  statements,
  transactions,
  valuations,
  rates,
  pots,
  month,
  currency,
  period,
  leftToSpendContext,
}: PositionSummaryProps) {
  const today = localToday();
  const end = new Date(
    Date.parse(`${monthBounds(month)[1]}T12:00:00Z`) - 86400000,
  )
    .toISOString()
    .slice(0, 10);
  const asOf = end < today ? end : today;
  const statementRows = new Map<string, Transaction[]>();
  for (const row of transactions) {
    const rows = statementRows.get(row.statementId) ?? [];
    rows.push(row);
    statementRows.set(row.statementId, rows);
  }
  const snapshot = (date: string) =>
    accounts
      .filter((a) => a.includeInNetWorth !== false)
      .map((account) => {
        let native: number | undefined;
        let observed: string | undefined;
        let reliable = false;
        let balanceVerified = false;
        let evidenceReason: string | undefined;
        let source = "Statement";
        if (account.tracking === "manual") {
          const valuation = latestValuation(account, valuations, date);
          const cashWallet =
            account.accountType === "current" ||
            account.accountType === "savings";
          const cashBalance = cashWallet
            ? manualCashBalance(account, valuations, transactions, date)
            : undefined;
          native = valuation
            ? liabilityTypes.has(account.accountType)
              ? -Math.abs(valuation.valueMinor)
              : valuation.valueMinor
            : undefined;
          if (cashWallet) native = cashBalance?.valueMinor;
          observed = cashWallet ? cashBalance?.date : valuation?.date;
          reliable =
            native !== undefined &&
            !!observed &&
            (cashWallet || !valuationStale(account, observed, date)) &&
            !valuation?.note?.startsWith("Estimated");
          source = valuation?.note?.startsWith("Estimated")
            ? "Estimated"
            : "Manual";
          balanceVerified = native !== undefined;
        } else {
          const statement = statements
            .filter(
              (s) =>
                s.accountId === account.id && statementBalanceDate(s) <= date,
            )
            .sort(
              (a, b) =>
                statementBalanceDate(b).localeCompare(
                  statementBalanceDate(a),
                ) || b.importedAt.localeCompare(a.importedAt),
            )[0];
          const evidence =
            statement &&
            statementBalanceEvidence(
              statement,
              statementRows.get(statement.id) ?? [],
              today,
            );
          native = statement?.closingBalance;
          observed = statement && statementBalanceDate(statement);
          balanceVerified = evidence?.status === "reconciled";
          evidenceReason = evidence?.reason;
          reliable =
            evidence?.status === "reconciled" &&
            observed?.slice(0, 7) === date.slice(0, 7);
        }
        const converted =
          native === undefined
            ? undefined
            : convertMinor(native, account.currency, currency, date, rates);
        const staleRate =
          !!converted &&
          account.currency !== currency &&
          workingDayAge(converted.date, date) > 3;
        return {
          account,
          native,
          observed,
          source,
          value: converted?.amount,
          conversion: converted,
          reliable: reliable && !staleRate,
          balanceVerified,
          evidenceReason,
        };
      });
  const items = snapshot(asOf);
  const statementItems = items.filter((i) => i.account.tracking !== "manual");
  const cashItems = items.filter(
    (i) =>
      !liabilityTypes.has(i.account.accountType) &&
      (i.account.tracking !== "manual" ||
        ["current", "savings"].includes(i.account.accountType)),
  );
  const cards = statementItems.filter((i) =>
    liabilityTypes.has(i.account.accountType),
  );
  const knownSum = (subset: typeof items) =>
    subset.length && subset.every((i) => i.value !== undefined)
      ? safeSum(subset.map((i) => i.value!))
      : undefined;
  const cash = knownSum(cashItems);
  const cardDebt = cards.every(
    (i) => i.value !== undefined && i.balanceVerified,
  )
    ? safeSum(cards.map((i) => Math.max(0, -i.value!)))
    : undefined;
  const hasManual = items.some((i) => i.account.tracking === "manual");
  const total =
    (cash === undefined && !hasManual) ||
    items.some((i) => i.account.tracking !== "manual" && !i.balanceVerified)
      ? undefined
      : knownSum(items);
  const complete =
    cash !== undefined && items.length > 0 && items.every((i) => i.reliable);
  const converted = items.some((i) => i.account.currency !== currency);
  const potSummary = potsOverview(
    pots,
    accounts,
    statements,
    transactions,
    currency,
    asOf,
    rates,
    valuations,
  );
  const setAside = potSummary.setAsideMinor;
  // Left to spend is always about today, even while an earlier month is
  // selected, so it reads balances and pots as of today.
  const nowItems =
    leftToSpendContext && asOf !== today ? snapshot(today) : items;
  const nowCards = nowItems.filter(
    (i) =>
      i.account.tracking !== "manual" &&
      liabilityTypes.has(i.account.accountType),
  );
  const nowCardDebt = nowCards.every(
    (i) => i.value !== undefined && i.balanceVerified,
  )
    ? safeSum(nowCards.map((i) => Math.max(0, -i.value!)))
    : undefined;
  const nowPots =
    leftToSpendContext && asOf !== today
      ? potsOverview(
          pots,
          accounts,
          statements,
          transactions,
          currency,
          today,
          rates,
          valuations,
        )
      : potSummary;
  const spendable = leftToSpendContext
    ? leftToSpend({
        today,
        periodEnd: leftToSpendContext.periodEnd,
        cash: nowItems
          .filter((i) => i.account.accountType === "current")
          .map((i) => ({
            value: i.value,
            date: i.observed,
            verified: i.balanceVerified,
          })),
        cardDebt: nowCardDebt,
        upcoming: leftToSpendContext.upcoming.map((p) => ({
          date: p.date,
          amount: p.amount,
          merchant: p.merchant,
        })),
        pots: nowPots.items.map((item) => {
          const { pot, progress } = item;
          const paidIn = pot.linkedAccountId
            ? safeSum(
                transactions
                  .filter(
                    (t) =>
                      t.accountId === pot.linkedAccountId &&
                      t.amount > 0 &&
                      t.currency === pot.currency &&
                      t.date >= leftToSpendContext.periodStart &&
                      t.date <= today,
                  )
                  .map((t) => t.amount),
              )
            : undefined;
          const due = potSavingDue({
            monthlyMinor: progress.monthlyMinor,
            remainingMinor: progress.remainingMinor,
            contributionConfirmed: pot.contributions.some(
              (c) => c.month === today.slice(0, 7),
            ),
            paidInMinor: paidIn,
          });
          return {
            name: pot.name,
            amount:
              due === 0
                ? 0
                : convertMinor(due, pot.currency, currency, today, rates)
                    ?.amount,
          };
        }),
      })
    : undefined;
  const hasCurrentAccount = accounts.some(
    (a) => a.accountType === "current" && a.includeInNetWorth !== false,
  );
  const untilLabel = leftToSpendContext?.payday ? "until payday" : "this month";
  const lastDay = leftToSpendContext
    ? new Date(
        Date.parse(`${leftToSpendContext.periodEnd}T12:00:00Z`) - 86400000,
      )
        .toISOString()
        .slice(0, 10)
    : today;
  const priorDate = new Date(
    Date.parse(`${monthBounds(monthOffset(month, -period))[1]}T12:00:00Z`) -
      86400000,
  )
    .toISOString()
    .slice(0, 10);
  const prior = snapshot(priorDate);
  const chart = useMemo(
    () =>
      reportingBalanceHistory(
        accounts,
        statements,
        transactions,
        valuations,
        rates,
        month,
        currency,
        period,
        today,
      ),
    [
      accounts,
      statements,
      transactions,
      valuations,
      rates,
      month,
      currency,
      period,
      today,
    ],
  );
  const priorPoint = chart.data.find((point) => point.date === priorDate);
  const priorSum =
    prior.length > 0 && prior.every((item) => item.reliable)
      ? knownSum(prior)
      : priorPoint?.complete
        ? (priorPoint.total ?? undefined)
        : undefined;
  const comparable =
    complete && total !== undefined && priorSum !== undefined && priorSum !== 0;
  const primary =
    complete && total !== undefined
      ? "worth"
      : cash !== undefined
        ? "cash"
        : cards.length && cardDebt !== undefined
          ? "debt"
          : "worth";
  const metrics = {
    worth: (
      <div
        key="worth"
        className={
          primary === "worth"
            ? "position-net-worth position-primary"
            : "position-net-worth"
        }
      >
        <div className="position-reading">
          <span>Net worth</span>
          <strong
            className={
              total === undefined || !complete
                ? "metric-unavailable"
                : undefined
            }
          >
            {total === undefined || !complete ? (
              "Unavailable"
            ) : (
              <QualifiedFigure
                amount={money(total, currency)}
                approximate={converted}
              />
            )}
          </strong>
        </div>
      </div>
    ),
    cash: (
      <Link
        key="cash"
        className={primary === "cash" ? "position-primary" : undefined}
        to="/transactions?allDates=1&accountScope=cash"
      >
        <div className="position-reading">
          <span>
            <Wallet aria-hidden="true" size={15} />
            Cash
          </span>
          <strong
            className={cash === undefined ? "metric-unavailable" : undefined}
          >
            {cash === undefined ? (
              "Not imported"
            ) : (
              <QualifiedFigure
                amount={money(cash, currency)}
                approximate={converted}
                partial={!cashItems.every((i) => i.reliable)}
              />
            )}
          </strong>
          {setAside !== undefined && setAside > 0 && (
            <small>
              Set aside {potSummary.converted ? "≈ " : ""}
              {money(setAside, currency)}
              {potSummary.partial ? "*" : ""} · included in cash
            </small>
          )}
        </div>
      </Link>
    ),
    debt: (
      <Link
        key="debt"
        className={primary === "debt" ? "position-primary" : undefined}
        to="/transactions?allDates=1&accountScope=debt"
      >
        <div className="position-reading">
          <span>
            <CreditCard aria-hidden="true" size={15} />
            Card debt
          </span>
          <strong
            className={
              cardDebt === undefined ? "metric-unavailable" : undefined
            }
          >
            {cardDebt === undefined ? (
              "Unknown"
            ) : (
              <QualifiedFigure
                amount={money(cardDebt, currency)}
                approximate={converted}
                partial={!cards.every((i) => i.reliable)}
              />
            )}
          </strong>
        </div>
      </Link>
    ),
  };
  return (
    <section className="card position-summary">
      <div className="section-heading">
        <h2>Where you stand</h2>
        <ContextHelp
          title="Your financial position explained"
          label="Your financial position explained"
          tone={complete ? "help" : "warning"}
          triggerText={complete ? "Verified balances" : "Partial or unverified"}
        >
          <p>
            Cash includes current and savings balances. Card debt shows the
            amount owed on imported liability accounts. Net worth combines all
            included assets and debts.
          </p>
          <p>
            Figures use the latest dated balance available for each account.
            Asterisks mark missing, stale or unverified balances.
          </p>
          {!complete && (
            <p>Missing or stale balances. Net worth is withheld.</p>
          )}
          {setAside !== undefined && setAside > 0 && (
            <p>Pots set aside part of your cash; they do not reduce it.</p>
          )}
          {converted && (
            <p>
              ≈ marks balances converted to {currency} for the selected date.
            </p>
          )}
        </ContextHelp>
      </div>
      <div className="position-metrics">
        {metrics[primary]}
        {primary !== "cash" && metrics.cash}
        {primary !== "debt" && metrics.debt}
        {/* An unavailable net worth is only shown when nothing else can be;
            the card's help explains why it is withheld. */}
        {primary !== "worth" &&
          total !== undefined &&
          complete &&
          metrics.worth}
      </div>
      {spendable && hasCurrentAccount && (
        <div className="left-to-spend">
          <div className="position-reading">
            <span>Left to spend {untilLabel}</span>
            {spendable.available ? (
              <strong>
                <QualifiedFigure
                  amount={money(spendable.value, currency)}
                  approximate={converted}
                />
              </strong>
            ) : (
              <strong className="metric-unavailable">Unavailable</strong>
            )}
            <small>
              {spendable.available
                ? `To ${formatUkDate(lastDay)} · balances from ${formatUkDate(spendable.balanceDate)}`
                : spendable.reason}
            </small>
          </div>
          {spendable.available && (
            <ContextHelp
              title="How Left to spend is worked out"
              label="How Left to spend is worked out"
            >
              <table className="left-to-spend-breakdown">
                <tbody>
                  <tr>
                    <th scope="row">Cash in current accounts</th>
                    <td className="amount">
                      {money(spendable.cash, currency)}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">
                      Bills due by {formatUkDate(lastDay)} (
                      {spendable.billCount})
                    </th>
                    <td className="amount">
                      − {money(spendable.bills, currency)}
                    </td>
                  </tr>
                  {spendable.rule.cards && (
                    <tr>
                      <th scope="row">Owed on credit cards</th>
                      <td className="amount">
                        − {money(spendable.cards, currency)}
                      </td>
                    </tr>
                  )}
                  {spendable.rule.pots && (
                    <tr>
                      <th scope="row">
                        Pot savings still to make ({spendable.potCount})
                      </th>
                      <td className="amount">
                        − {money(spendable.pots, currency)}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <th scope="row">Left to spend</th>
                    <td className="amount">
                      <strong>{money(spendable.value, currency)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p>
                Savings accounts are not counted as spendable. Bills are the
                regular payments Feng expects from your history and confirmed
                recurring charges, excluding any already imported.
              </p>
              <p>
                Balances come from your latest statements, dated{" "}
                {formatUkDate(spendable.balanceDate)}. Spending since then is
                not included until you import it.
              </p>
              {leftToSpendContext?.payday && (
                <p>Payday is estimated from your recent salary payments.</p>
              )}
            </ContextHelp>
          )}
        </div>
      )}
      {comparable && (
        <p className="balance-change">
          {comparable
            ? `${(((total! - priorSum!) / Math.abs(priorSum!)) * 100).toFixed(1)}% vs ${period === 1 ? "last month" : `${period} months ago`} · ${new Date(`${priorDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
            : "No comparable verified balances for this range"}
        </p>
      )}
      <div className="position-footer">
        {items.some((i) => i.observed) && (
          <p className="coverage-note">
            Dated balances ·{" "}
            {formatUkDate(
              items
                .flatMap((i) => (i.observed ? [i.observed] : []))
                .sort()
                .at(-1)!,
            )}
          </p>
        )}
        <Link className="accounts-overview-link" to="/accounts">
          {items.length} {items.length === 1 ? "account" : "accounts"} ›
        </Link>
      </div>
    </section>
  );
}
