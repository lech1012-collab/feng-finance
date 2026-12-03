import { useLiveQuery } from "dexie-react-hooks";
import { Link, useSearchParams } from "react-router-dom";
import { db } from "../storage/database";
import { localToday } from "../analytics/reminders";
import {
  seasonalYearReview,
  yearInReview,
  yearPeriod,
  type YearBasis,
} from "../analytics/year-review";
import { categoryColor } from "../domain/palette";
import { formatUkDate, monthLabel } from "../domain/dates";
import { money } from "../domain/money";
import { ContextHelp } from "../components/ContextHelp";
import { SegmentedControl } from "../components/UIPrimitives";
import "./year-review.css";

/** The year an unparameterised link opens: the seasonal one, else this year. */
function defaultYear(basis: YearBasis, today: string) {
  const seasonal = seasonalYearReview(today);
  if (seasonal?.basis === basis) return seasonal.year;
  const year = Number(today.slice(0, 4));
  return basis === "tax" && today.slice(5) < "04-06" ? year - 1 : year;
}

export default function YearReview({ currency }: { currency: string }) {
  const today = localToday();
  const [params, setParams] = useSearchParams();
  const basis: YearBasis = params.get("basis") === "tax" ? "tax" : "calendar";
  const requested = Number(params.get("year"));
  const year =
    Number.isSafeInteger(requested) && requested >= 2000 && requested <= 2100
      ? requested
      : defaultYear(basis, today);
  const data = useLiveQuery(
    async () => ({
      transactions: await db.transactions.toArray(),
      categories: await db.categories.toArray(),
      accounts: await db.accounts.toArray(),
      statements: await db.statements.toArray(),
      valuations: await db.valuations.toArray(),
      settings: await db.settings.toArray(),
      rates: await db.fxRates.toArray(),
    }),
    [],
  );
  if (!data) return <p role="status">Preparing your year…</p>;
  const firstYear = data.transactions.reduce(
    (min, t) => Math.min(min, Number(t.date.slice(0, 4))),
    Number(today.slice(0, 4)),
  );
  const years: number[] = [];
  for (
    let y = Number(today.slice(0, 4));
    y >= Math.max(2000, firstYear - 1);
    y--
  )
    years.push(y);
  const review = yearInReview({
    ...data,
    currency,
    period: yearPeriod(basis, year),
    today,
  });
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) next.set(key, value);
    setParams(next, { replace: true });
  };
  const approx = review.converted;
  const partial = review.months.complete < review.months.total;
  return (
    <div className="year-review">
      <Link className="back-link" to="/analysis">
        <span aria-hidden="true">‹ </span>Analyse
      </Link>
      <div className="page-heading">
        <div className="context-help-heading">
          <h1>
            {review.period.label}
            {review.inProgress ? " so far" : ""}
          </h1>
          <ContextHelp title="How your year is counted">
            <p>
              Money in and out use the same rules as monthly cash flow:
              transfers between your accounts and card repayments are left out,
              and refunds reduce the purchase they refund.
            </p>
            <p>
              Recurring charges are the payments to subscriptions and bills Feng
              detected, excluding any you chose to ignore.
            </p>
            <p>
              Net worth change appears only when every included account, in
              every currency, has a verified balance at both the start and the
              end of the period.
            </p>
            <p>Everything is calculated on this device.</p>
          </ContextHelp>
        </div>
      </div>
      <div className="year-review-controls">
        <SegmentedControl
          label="Year type"
          value={basis}
          onChange={(value) =>
            set({ basis: value, year: String(defaultYear(value, today)) })
          }
          options={[
            { value: "calendar", label: "Calendar year" },
            { value: "tax", label: "UK tax year" },
          ]}
        />
        <label>
          <span className="sr-only">Year</span>
          <select value={year} onChange={(e) => set({ year: e.target.value })}>
            {years.map((y) => (
              <option key={y} value={y}>
                {yearPeriod(basis, y).label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted">
        {formatUkDate(review.period.from)} to {formatUkDate(review.through)}
        {partial
          ? ` · ${review.months.complete} of ${review.months.total} month${review.months.total === 1 ? "" : "s"} fully covered by verified statements`
          : " · every month fully covered by verified statements"}
      </p>
      {!review.hasData ? (
        <section className="card">
          <p>
            No transactions in this period yet. Import statements from{" "}
            {review.period.label} to see your year.
          </p>
        </section>
      ) : (
        <>
          <section className="card year-review-totals">
            <div>
              <small>Money in</small>
              <strong className="amount">
                {money(review.income, currency, false, approx)}
              </strong>
            </div>
            <div>
              <small>Money out</small>
              <strong className="amount">
                {money(review.expenses, currency, false, approx)}
              </strong>
            </div>
            <div>
              <small>{review.net >= 0 ? "Left over" : "Overspent"}</small>
              <strong className="amount">
                {money(Math.abs(review.net), currency, false, approx)}
              </strong>
            </div>
            {review.missingRates > 0 && (
              <p className="muted">
                {review.missingRates} foreign transaction
                {review.missingRates === 1 ? " needs" : "s need"} an exchange
                rate and {review.missingRates === 1 ? "is" : "are"} not
                included.{" "}
                <Link to="/settings?section=currency#global-currency">
                  Review exchange rates
                </Link>
              </p>
            )}
          </section>
          {review.topCategories.length > 0 && (
            <section className="card categories-card">
              <h2>Where it went</h2>
              {review.topCategories.map((c) => (
                <div className="category-row" key={c.id}>
                  <div className="category-meta">
                    <span>{c.name}</span>
                    <strong>
                      {money(c.amount, currency, false, approx)}{" "}
                      <small>{Math.round(c.percent)}%</small>
                    </strong>
                  </div>
                  <div className="bar-track">
                    <div
                      style={{
                        width: `${Math.min(100, c.percent)}%`,
                        background: categoryColor(c.id),
                      }}
                    />
                  </div>
                </div>
              ))}
            </section>
          )}
          <section className="card year-review-facts">
            {review.biggestMonth && (
              <div>
                <small>Biggest month for spending</small>
                <strong>{monthLabel(review.biggestMonth.month)}</strong>
                <span className="amount">
                  {money(review.biggestMonth.expenses, currency, false, approx)}{" "}
                  out
                </span>
              </div>
            )}
            <div>
              <small>Subscriptions and bills</small>
              <strong className="amount">
                {review.recurring.total === undefined
                  ? "Rates needed"
                  : money(
                      review.recurring.total,
                      currency,
                      false,
                      review.recurring.converted,
                    )}
              </strong>
              <span>
                across {review.recurring.count} recurring charge
                {review.recurring.count === 1 ? "" : "s"} ·{" "}
                <Link to="/subscriptions?view=all">Review them</Link>
              </span>
            </div>
            {review.netWorth && (
              <div>
                <small>Net worth change</small>
                <strong className="amount">
                  {money(review.netWorth.change, currency, true)}
                </strong>
                <span className="amount">
                  {money(review.netWorth.start, currency)} to{" "}
                  {money(review.netWorth.end, currency)}
                </span>
              </div>
            )}
          </section>
          <p className="muted">
            Want more detail?{" "}
            <Link to="/analysis?view=reports">Build a report</Link> for any date
            range, grouped by category, merchant or tag.
          </p>
        </>
      )}
    </div>
  );
}
