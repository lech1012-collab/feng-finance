import type {
  Account,
  Setting,
  Statement,
  Transaction,
} from "../domain/models";
import { isCreditCardType } from "../domain/account-type";
import { normalizeDescription, normalizeMerchant } from "../domain/normalize";
import { financialType } from "../domain/transaction-type";
import { displayMerchant, displayAccountName } from "../domain/presentation";
import { formatUkDate } from "../domain/dates";
import { money } from "../domain/money";
import {
  statementBalanceDate,
  statementLedgerRows,
} from "./statement-balances";
import {
  BROADBAND_OUT_OF_CONTRACT,
  EASY_ACCESS_RATE,
  ENERGY_CAP,
  INSURANCE_AVERAGES,
  MOBILE_BUDGET,
  typicalEnergyYear,
  type CompareLinkKey,
  type HomeSize,
} from "./savings-benchmarks";

/**
 * "Ways to save": opportunities found on this device from the person's own
 * rows, compared with typical UK costs that ship inside the app. Nothing here
 * reads or sends anything over the network.
 *
 * Benchmarks are UK figures in pounds, so only GBP accounts are considered.
 */
export type SavingKind =
  | "energy-high"
  | "bill-rise"
  | "mobile-paid-off"
  | "insurance-high"
  | "insurance-renewal"
  | "card-interest"
  | "overdraft"
  | "penalty-fees"
  | "foreign-fees"
  | "account-fees"
  | "idle-cash";

export interface SavingSource {
  label: string;
  url: string;
  asOf: string;
}

export interface SavingSuggestion {
  /** Stable key for "Not for me"; a new rise or a new year gets a new key. */
  id: string;
  kind: SavingKind;
  title: string;
  detail: string;
  /** Estimated or exact yearly amount in pence, when one can be given. */
  yearly?: number;
  /** True when the yearly figure is the person's own charges, not an estimate. */
  exact: boolean;
  /** How the figure was worked out, in plain words. */
  basis: string;
  source?: SavingSource;
  link?: CompareLinkKey;
  /** Transactions search for the rows behind it. */
  search?: string;
  /** Renewal date for reminders, ISO. */
  due?: string;
}

export const HOME_SIZE_KEY = "saving:home-size";
export const DISMISSED_PREFIX = "saving:dismissed:";

export function readHomeSize(settings: Setting[]): HomeSize {
  const value = settings.find((s) => s.key === HOME_SIZE_KEY)?.value;
  return value === "small" || value === "large" ? value : "medium";
}

export type BillType = "energy" | "broadband" | "mobile" | "insurance";

const billPatterns: [BillType, RegExp][] = [
  [
    "energy",
    /\b(?:OCTOPUS ENERGY|BRITISH GAS|EDF(?: ENERGY)?|E\.?ON(?: NEXT)?|EON NEXT|OVO(?: ENERGY)?|SCOTTISH ?POWER|SO ENERGY|UTILITA|OUTFOX THE MARKET|CO-?OP ENERGY|SHELL ENERGY|GOOD ENERGY|ECOTRICITY|BULB ENERGY|SSE ENERGY)\b/,
  ],
  [
    "broadband",
    /^BT\b|\b(?:BT BROADBAND|BT GROUP|BRITISH TELECOM|SKY DIGITAL|SKY UK|SKY BROADBAND|VIRGIN MEDIA|TALK ?TALK|PLUSNET|HYPEROPTIC|COMMUNITY FIBRE|NOW BROADBAND|ZEN INTERNET|YOUFIBRE|VODAFONE BROADBAND|SHELL BROADBAND|KCOM)\b/,
  ],
  [
    "mobile",
    /^EE\b|\b(?:EE LIMITED|EE LTD|O2|TELEFONICA|VODAFONE|THREE\.CO\.UK|THREE MOBILE|HUTCHISON|H3G|GIFFGAFF|TESCO MOBILE|SKY MOBILE|ID MOBILE|SMARTY|VOXI|LEBARA|LYCAMOBILE|ASDA MOBILE|VIRGIN MOBILE)\b/,
  ],
  [
    "insurance",
    /\b(?:INSURANCE|INSURE|AVIVA|DIRECT LINE|ADMIRAL|LV=|LIVERPOOL VICTORIA|CHURCHILL|HASTINGS DIRECT|AXA|ESURE|SAGA|AGEAS|ZURICH|NFU MUTUAL|BY MILES|MARMALADE|SHEILAS WHEELS|ELEPHANT)\b/,
  ],
];

const text = (t: Transaction) =>
  normalizeDescription(`${t.merchant || ""} ${t.description || ""}`);

export function billType(t: Transaction): BillType | undefined {
  const value = text(t);
  const found = billPatterns.find(([, pattern]) => pattern.test(value));
  if (found) return found[0];
  if (t.categoryId === "insurance") return "insurance";
}

function insuranceKind(t: Transaction) {
  const value = text(t);
  if (/\b(?:MOTOR|CAR|VEHICLE)\b/.test(value)) return "car" as const;
  if (/\b(?:HOME|HOUSE|BUILDINGS|CONTENTS)\b/.test(value))
    return "home" as const;
}

const interestPattern =
  /\b(?:INTEREST|INT(?:EREST)? CHARGED?|PURCHASE INT|CASH INT)\b/;
const overdraftPattern =
  /\b(?:OVERDRAFT|O\/D|OD (?:INTEREST|FEE|CHARGE)|UNARRANGED|ARRANGED OD|DEBIT INTEREST)\b/;
const penaltyPattern =
  /\b(?:LATE (?:PAYMENT )?FEE|LATE PAYMENT CHARGE|OVER ?LIMIT|CASH (?:ADVANCE |HANDLING |TRANSACTION )?FEE|RETURNED (?:PAYMENT|DIRECT DEBIT) (?:FEE|CHARGE)|UNPAID (?:ITEM|DIRECT DEBIT) (?:FEE|CHARGE))\b/;
const foreignPattern =
  /\b(?:NON[- ]?STERLING|FOREIGN (?:TRANSACTION |USAGE |EXCHANGE |CURRENCY )?(?:FEE|CHARGE)|FX FEE|CURRENCY CONVERSION FEE|NON-?GBP (?:FEE|CHARGE)|COMMISSION FOREIGN)\b/;
const accountFeePattern =
  /\b(?:MONTHLY (?:ACCOUNT )?FEE|ACCOUNT FEE|MONTHLY MAINTENANCE|PACKAGED ACCOUNT|ACCOUNT CHARGE|MONTHLY PLAN FEE|PLAN FEE)\b/;

const DAY = 86_400_000;
const stamp = (date: string) => Date.parse(`${date}T00:00:00Z`);
const daysBetween = (a: string, b: string) =>
  Math.round((stamp(b) - stamp(a)) / DAY);
const addDays = (date: string, days: number) =>
  new Date(stamp(date) + days * DAY).toISOString().slice(0, 10);
const monthsSpan = (first: string, last: string) =>
  (Number(last.slice(0, 4)) - Number(first.slice(0, 4))) * 12 +
  Number(last.slice(5, 7)) -
  Number(first.slice(5, 7)) +
  1;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};
const gbp = (minor: number) => money(minor, "GBP");
/** Whole pounds for estimates, so a guess never looks precise to the penny. */
const pounds = (minor: number) =>
  money(Math.round(minor / 100) * 100, "GBP").replace(/\.00$/, "");

const typeLabel: Record<BillType, string> = {
  energy: "Energy",
  broadband: "Broadband",
  mobile: "Mobile",
  insurance: "Insurance",
};

interface Input {
  transactions: Transaction[];
  accounts: Account[];
  statements: Statement[];
  settings: Setting[];
  today: string;
}

/** Ledger rows usable as evidence: GBP, not split lines, not future, not transfers. */
function usable(
  transactions: Transaction[],
  accounts: Account[],
  today: string,
) {
  const gbpAccounts = new Set(
    accounts.filter((a) => a.currency === "GBP").map((a) => a.id),
  );
  return transactions.filter(
    (t) =>
      t.currency === "GBP" &&
      gbpAccounts.has(t.accountId) &&
      !t.parentId &&
      t.date <= today &&
      financialType(t) !== "transfer",
  );
}

/** Groups a provider's bill payments on one account. */
function billGroups(rows: Transaction[]) {
  const groups = new Map<
    string,
    { type: BillType; merchant: string; accountId: string; rows: Transaction[] }
  >();
  for (const t of rows) {
    const type = billType(t);
    if (!type) continue;
    const merchant = normalizeMerchant(t.merchant || t.description);
    const key = JSON.stringify([type, t.accountId, merchant]);
    const group = groups.get(key) ?? {
      type,
      merchant,
      accountId: t.accountId,
      rows: [],
    };
    group.rows.push(t);
    groups.set(key, group);
  }
  for (const group of groups.values())
    group.rows.sort(
      (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
    );
  return [...groups.values()];
}

function energySuggestion(
  rows: Transaction[],
  today: string,
  size: HomeSize,
): SavingSuggestion | undefined {
  const from = addDays(today, -365);
  const energy = rows.filter((t) => t.date > from && billType(t) === "energy");
  const debits = energy.filter((t) => t.amount < 0);
  if (debits.length < 3) return;
  // Only a bill that is still being paid is a cost worth cutting.
  if (daysBetween(debits.at(-1)!.date, today) > 45) return;
  const months = monthsSpan(debits[0].date, debits.at(-1)!.date);
  // Too short a run says little about a year of gas and electricity.
  if (months < 3) return;
  // Credits from the supplier (refunds of overpayment) reduce the real cost.
  const net = -sum(energy.map((t) => t.amount));
  const monthly = Math.round(net / months);
  const typicalYear = typicalEnergyYear(size);
  const typical = Math.round(typicalYear / 12);
  const above = monthly - typical;
  if (above < 1000 || monthly * 100 < typical * 115) return;
  const sizeLabel = { small: "small", medium: "medium-sized", large: "large" }[
    size
  ];
  return {
    id: `energy-high:${size}`,
    kind: "energy-high",
    title: "Energy looks high",
    detail: `You pay about ${pounds(monthly)} a month. A ${sizeLabel} home on the price cap pays about ${pounds(typical)}.`,
    yearly: above * 12,
    exact: false,
    basis: `Your energy payments over the last ${months} months, against Ofgem’s typical use for a ${sizeLabel} home (${ENERGY_CAP.usage[size].electricityKwh.toLocaleString("en-GB")} kWh electricity, ${ENERGY_CAP.usage[size].gasKwh.toLocaleString("en-GB")} kWh gas a year) at price cap rates. Homes with no gas, electric heating or more people can use more.`,
    source: {
      label: ENERGY_CAP.source,
      url: ENERGY_CAP.sourceUrl,
      asOf: ENERGY_CAP.asOf,
    },
    link: "energy",
    search: debits.at(-1)!.merchant || debits.at(-1)!.description,
  };
}

function riseSuggestion(
  group: ReturnType<typeof billGroups>[number],
  today: string,
): SavingSuggestion | undefined {
  const debits = group.rows.filter((t) => t.amount < 0);
  if (debits.length < 4) return;
  const latest = debits.at(-1)!;
  if (daysBetween(latest.date, today) > 45) return;
  const recent = debits.slice(-4);
  const gaps = recent
    .slice(1)
    .map((t, i) => daysBetween(recent[i].date, t.date));
  // Monthly bills only: the yearly figure is twelve times the rise.
  if (!gaps.every((gap) => gap >= 24 && gap <= 38)) return;
  const before = median(recent.slice(0, 3).map((t) => -t.amount));
  const now = -latest.amount;
  const rise = now - before;
  if (rise < 300 || rise * 100 < before * 10) return;
  const name = displayMerchant(latest);
  const reason =
    group.type === "broadband"
      ? `A jump like this often means a deal ended. Ofcom finds customers in contract pay ${pounds(BROADBAND_OUT_OF_CONTRACT.monthlyExtra)}–£9 a month less than those out of contract.`
      : group.type === "mobile"
        ? "A jump like this often means a deal ended. A new deal or a SIM-only plan usually costs less."
        : group.type === "energy"
          ? "A rise can mean a fixed deal ended and you moved to the standard rate. It can also follow the price cap or higher use."
          : "A rise usually means the policy renewed at a higher price. Shopping around at renewal often costs less.";
  return {
    id: `bill-rise:${group.accountId}:${group.merchant}:${latest.date}`,
    kind: "bill-rise",
    title: `${name} went up`,
    detail: `${typeLabel[group.type]} rose from ${gbp(before)} to ${gbp(now)} a month on ${formatUkDate(latest.date)}. ${reason}`,
    yearly: rise * 12,
    exact: false,
    basis: `The latest payment against the usual one before it, times twelve. That is what the rise costs over a year if it stays.`,
    source:
      group.type === "broadband"
        ? {
            label: BROADBAND_OUT_OF_CONTRACT.source,
            url: BROADBAND_OUT_OF_CONTRACT.sourceUrl,
            asOf: BROADBAND_OUT_OF_CONTRACT.asOf,
          }
        : undefined,
    link:
      group.type === "insurance"
        ? insuranceKind(latest) === "home"
          ? "homeInsurance"
          : insuranceKind(latest) === "car"
            ? "carInsurance"
            : "insurance"
        : group.type,
    search: latest.merchant || latest.description,
  };
}

function paidOffSuggestion(
  group: ReturnType<typeof billGroups>[number],
  today: string,
): SavingSuggestion | undefined {
  if (group.type !== "mobile") return;
  const debits = group.rows.filter((t) => t.amount < 0);
  const latest = debits.at(-1);
  if (!latest || daysBetween(latest.date, today) > 45) return;
  const amount = -latest.amount;
  if (amount < 1500) return;
  // The same price, paid monthly, for more than two years.
  const steady: Transaction[] = [];
  for (const t of [...debits].reverse()) {
    if (Math.abs(-t.amount - amount) * 100 > amount * 10) break;
    steady.unshift(t);
  }
  if (steady.length < 24 || daysBetween(steady[0].date, latest.date) < 700)
    return;
  const months = monthsSpan(steady[0].date, latest.date);
  const saving = Math.round((amount * 12 * MOBILE_BUDGET.percentCheaper) / 100);
  const name = displayMerchant(latest);
  return {
    id: `mobile-paid-off:${group.accountId}:${group.merchant}`,
    kind: "mobile-paid-off",
    title: `${name} could cost less`,
    detail: `You’ve paid about ${gbp(amount)} a month for ${months} months. Phone contracts usually run 24 months, so you may be out of contract or still paying for a phone that’s paid off.`,
    yearly: saving,
    exact: false,
    basis: `Ofcom finds budget mobile brands are 40% to 50% cheaper than average prices. The estimate uses 40% of what you pay now.`,
    source: {
      label: MOBILE_BUDGET.source,
      url: MOBILE_BUDGET.sourceUrl,
      asOf: MOBILE_BUDGET.asOf,
    },
    link: "mobile",
    search: latest.merchant || latest.description,
  };
}

function insuranceSuggestions(
  group: ReturnType<typeof billGroups>[number],
  today: string,
): SavingSuggestion[] {
  if (group.type !== "insurance") return [];
  const debits = group.rows.filter((t) => t.amount < 0);
  const latest = debits.at(-1);
  if (!latest) return [];
  const kind = insuranceKind(latest);
  const name = displayMerchant(latest);
  const link: CompareLinkKey =
    kind === "car"
      ? "carInsurance"
      : kind === "home"
        ? "homeInsurance"
        : "insurance";
  const out: SavingSuggestion[] = [];
  const since = daysBetween(latest.date, today);
  const previous = debits.at(-2);
  // A single yearly payment: nothing else from this insurer in the prior 300 days.
  const yearlyPayment =
    -latest.amount >= 5000 &&
    (!previous || daysBetween(previous.date, latest.date) >= 300);
  const recentMonthly = debits.filter((t) => daysBetween(t.date, today) <= 100);
  const monthlyPlan =
    recentMonthly.length >= 3 &&
    recentMonthly.slice(1).every((t, i) => {
      const gap = daysBetween(recentMonthly[i].date, t.date);
      return gap >= 24 && gap <= 38;
    });
  let yearlyCost: number | undefined;
  if (yearlyPayment && since <= 365) yearlyCost = -latest.amount;
  else if (monthlyPlan) yearlyCost = -latest.amount * 12;
  if (yearlyPayment && since >= 300 && since <= 365) {
    const due = addDays(latest.date, 365);
    const average = kind ? INSURANCE_AVERAGES[kind] : undefined;
    out.push({
      id: `insurance-renewal:${group.accountId}:${group.merchant}:${due.slice(0, 7)}`,
      kind: "insurance-renewal",
      title: `${name} renews soon`,
      detail: `You paid ${gbp(-latest.amount)} on ${formatUkDate(latest.date)}, so it probably renews around ${formatUkDate(due)}. Compare quotes a few weeks before rather than letting it roll over.`,
      yearly:
        average && -latest.amount * 100 > average.yearly * 125
          ? -latest.amount - average.yearly
          : undefined,
      exact: false,
      basis: average
        ? `Last year’s payment, against the ABI average ${kind} premium of ${pounds(average.yearly)}. Premiums depend heavily on you, your home or car, so treat this as a prompt to check.`
        : "Last year’s payment date plus one year.",
      source: average
        ? { label: average.source, url: average.sourceUrl, asOf: average.asOf }
        : undefined,
      link,
      search: latest.merchant || latest.description,
      due,
    });
    return out;
  }
  if (kind && yearlyCost !== undefined) {
    const average = INSURANCE_AVERAGES[kind];
    if (
      yearlyCost * 100 > average.yearly * 125 &&
      yearlyCost - average.yearly >= 5000
    )
      out.push({
        id: `insurance-high:${group.accountId}:${group.merchant}:${today.slice(0, 4)}`,
        kind: "insurance-high",
        title: `${name} looks high`,
        detail: `You pay about ${pounds(yearlyCost)} a year. The average ${kind} insurance premium is ${pounds(average.yearly)}.`,
        yearly: yearlyCost - average.yearly,
        exact: false,
        basis: `Your ${monthlyPlan ? "monthly payments times twelve" : "yearly payment"}, against the ABI average. Premiums depend heavily on you, your home or car, so treat this as a prompt to compare at renewal.`,
        source: {
          label: average.source,
          url: average.sourceUrl,
          asOf: average.asOf,
        },
        link,
        search: latest.merchant || latest.description,
      });
  }
  return out;
}

/** Charges the person paid to their own banks in the last 12 months. */
function chargeSuggestions(
  rows: Transaction[],
  accounts: Account[],
  statements: Statement[],
  today: string,
): SavingSuggestion[] {
  const from = addDays(today, -365);
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const recent = rows.filter((t) => t.date > from && t.amount < 0);
  const buckets: Record<
    | "card-interest"
    | "overdraft"
    | "penalty-fees"
    | "foreign-fees"
    | "account-fees",
    Transaction[]
  > = {
    "card-interest": [],
    overdraft: [],
    "penalty-fees": [],
    "foreign-fees": [],
    "account-fees": [],
  };
  for (const t of recent) {
    const account = byId.get(t.accountId);
    if (!account) continue;
    const value = text(t);
    const card = isCreditCardType(account.accountType);
    if (card && interestPattern.test(value)) buckets["card-interest"].push(t);
    else if (
      !card &&
      (overdraftPattern.test(value) ||
        (interestPattern.test(value) && account.accountType === "current"))
    )
      buckets.overdraft.push(t);
    else if (penaltyPattern.test(value)) buckets["penalty-fees"].push(t);
    else if (foreignPattern.test(value)) buckets["foreign-fees"].push(t);
    else if (!card && accountFeePattern.test(value))
      buckets["account-fees"].push(t);
  }
  const out: SavingSuggestion[] = [];
  const total = (list: Transaction[]) => -sum(list.map((t) => t.amount));
  const names = (list: Transaction[]) =>
    [...new Set(list.map((t) => byId.get(t.accountId)!))]
      .map((a) => displayAccountName(a))
      .join(", ");
  const savingsBalance = sum(
    accounts
      .filter((a) => a.accountType === "savings" && a.currency === "GBP")
      .map((a) => latestBalance(a, statements, today) ?? 0)
      .filter((b) => b > 0),
  );
  const card = buckets["card-interest"];
  if (total(card) >= 500)
    out.push({
      id: `card-interest:${today.slice(0, 7)}`,
      kind: "card-interest",
      title: "Card interest",
      detail: `You paid ${gbp(total(card))} interest on ${names(card)} in the last 12 months.${savingsBalance > 0 ? ` You hold about ${pounds(savingsBalance)} in savings, which usually earns less than a card charges.` : ""} Paying in full each month, or moving the balance to a 0% card, avoids it.`,
      yearly: total(card),
      exact: true,
      basis: `The interest charges on your card statements over the last 12 months.`,
      link: "cardInterest",
      search: "interest",
    });
  const od = buckets.overdraft;
  if (total(od) >= 500)
    out.push({
      id: `overdraft:${today.slice(0, 7)}`,
      kind: "overdraft",
      title: "Overdraft charges",
      detail: `You paid ${gbp(total(od))} in overdraft interest or fees on ${names(od)} in the last 12 months. A small buffer, or moving a payment date to just after payday, can avoid it.`,
      yearly: total(od),
      exact: true,
      basis:
        "Overdraft interest and fees on your statements over the last 12 months.",
      link: "overdraft",
      search: "overdraft",
    });
  const penalty = buckets["penalty-fees"];
  if (total(penalty) >= 500)
    out.push({
      id: `penalty-fees:${today.slice(0, 7)}`,
      kind: "penalty-fees",
      title: "Late and cash fees",
      detail: `You paid ${gbp(total(penalty))} in late payment, over-limit or cash fees in the last 12 months. A Direct Debit for at least the minimum payment stops late fees.`,
      yearly: total(penalty),
      exact: true,
      basis: "Fees named on your statements over the last 12 months.",
      link: "cardInterest",
    });
  const foreign = buckets["foreign-fees"];
  if (total(foreign) >= 500)
    out.push({
      id: `foreign-fees:${today.slice(0, 7)}`,
      kind: "foreign-fees",
      title: "Fees for spending abroad",
      detail: `You paid ${gbp(total(foreign))} in foreign transaction fees in the last 12 months. Some cards and accounts charge none for spending in other currencies.`,
      yearly: total(foreign),
      exact: true,
      basis: "Non-sterling fees on your statements over the last 12 months.",
      link: "bankFees",
    });
  const fees = buckets["account-fees"];
  if (total(fees) >= 500)
    out.push({
      id: `account-fees:${today.slice(0, 7)}`,
      kind: "account-fees",
      title: "Account fees",
      detail: `You paid ${gbp(total(fees))} in account fees in the last 12 months. If you don’t use the extras a paid account comes with, a free account costs nothing.`,
      yearly: total(fees),
      exact: true,
      basis: "Account fees on your statements over the last 12 months.",
      link: "bankFees",
    });
  return out;
}

function latestBalance(
  account: Account,
  statements: Statement[],
  today: string,
) {
  const latest = statements
    .filter(
      (s) =>
        s.accountId === account.id &&
        s.closingBalance !== undefined &&
        statementBalanceDate(s) <= today,
    )
    .sort((a, b) =>
      statementBalanceDate(b).localeCompare(statementBalanceDate(a)),
    )[0];
  return latest?.closingBalance;
}

/**
 * The lowest the balance reached from `from` to `today`, rebuilt from each
 * statement's opening balance and every ledger row on it, transfers included.
 * Within a day, money out is applied before money in, so the floor is never
 * overstated. Undefined when the statements leave any part of the window
 * unaccounted for, because an untouched balance cannot then be shown.
 */
function lowestBalance(
  own: Statement[],
  transactions: Transaction[],
  accountId: string,
  from: string,
  today: string,
) {
  if (!own.length || own[0].statementPeriodStart > from) return;
  let covered = own[0].statementPeriodStart;
  let floor = Infinity;
  for (const statement of own) {
    // A gap of more than a few days between statements is unknown history.
    if (daysBetween(covered, statement.statementPeriodStart) > 3) return;
    if (
      statement.openingBalance === undefined ||
      statement.closingBalance === undefined
    )
      return;
    const rows = statementLedgerRows(
      transactions.filter(
        (t) => t.accountId === accountId && t.statementId === statement.id,
      ),
    ).sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);
    let balance = statement.openingBalance;
    if (statement.statementPeriodStart >= from)
      floor = Math.min(floor, balance);
    for (const row of rows) {
      balance += row.amount;
      if (row.date >= from) floor = Math.min(floor, balance);
    }
    // Rows must add up to the printed closing balance, or the history is incomplete.
    if (balance !== statement.closingBalance) return;
    floor = Math.min(floor, balance);
    covered = statement.statementPeriodEnd;
  }
  // The latest statement must reach close to today.
  if (daysBetween(covered, today) > 45) return;
  return Number.isFinite(floor) ? floor : undefined;
}

/** The lowest a current account has been over the last three months: money
 * that sat there untouched and could have earned interest elsewhere. */
function idleCashSuggestions(
  rows: Transaction[],
  accounts: Account[],
  statements: Statement[],
  today: string,
): SavingSuggestion[] {
  const from = addDays(today, -92);
  const yearAgo = addDays(today, -365);
  const out: SavingSuggestion[] = [];
  for (const account of accounts) {
    if (account.accountType !== "current" || account.currency !== "GBP")
      continue;
    const own = statements
      .filter(
        (s) =>
          s.accountId === account.id &&
          s.statementPeriodEnd >= from &&
          statementBalanceDate(s) <= today,
      )
      .sort((a, b) =>
        a.statementPeriodStart.localeCompare(b.statementPeriodStart),
      );
    const floor = lowestBalance(own, rows, account.id, from, today);
    if (floor === undefined) continue;
    const idle = floor - (floor % 10000);
    if (idle < 100000) continue;
    // An account that already pays interest is not idle money.
    const earns = rows.some(
      (t) =>
        t.accountId === account.id &&
        t.date > yearAgo &&
        t.amount > 0 &&
        (t.categoryId === "interest" || interestPattern.test(text(t))),
    );
    if (earns) continue;
    const yearly = Math.round((idle * EASY_ACCESS_RATE.basisPoints) / 10000);
    const name = displayAccountName(account);
    out.push({
      id: `idle-cash:${account.id}:${today.slice(0, 7)}`,
      kind: "idle-cash",
      title: `Spare cash in ${name}`,
      detail: `${name} never dropped below ${pounds(floor)} in the last three months and pays no interest. Moving ${pounds(idle)} to easy access savings could earn about ${pounds(yearly)} a year.`,
      yearly,
      exact: false,
      basis: `The lowest balance on your statements over the last three months, at the average easy access rate of ${(EASY_ACCESS_RATE.basisPoints / 100).toFixed(2)}%. Keep enough for bills and emergencies before moving any.`,
      source: {
        label: EASY_ACCESS_RATE.source,
        url: EASY_ACCESS_RATE.sourceUrl,
        asOf: EASY_ACCESS_RATE.asOf,
      },
      link: "savings",
    });
  }
  return out;
}

export function waysToSave({
  transactions,
  accounts,
  statements,
  settings,
  today,
}: Input): SavingSuggestion[] {
  const rows = usable(transactions, accounts, today);
  const size = readHomeSize(settings);
  const groups = billGroups(rows);
  const found: SavingSuggestion[] = [];
  const energy = energySuggestion(rows, today, size);
  if (energy) found.push(energy);
  for (const group of groups) {
    const insurance = insuranceSuggestions(group, today);
    const rise = riseSuggestion(group, today);
    // An insurer's renewal or price check already covers a rise in its premium.
    if (rise && !(group.type === "insurance" && insurance.length))
      found.push(rise);
    const paidOff = paidOffSuggestion(group, today);
    if (paidOff) found.push(paidOff);
    found.push(...insurance);
  }
  found.push(...chargeSuggestions(rows, accounts, statements, today));
  found.push(
    ...idleCashSuggestions(
      transactions.filter((t) => t.currency === "GBP" && t.date <= today),
      accounts,
      statements,
      today,
    ),
  );
  const dismissed = new Set(
    settings
      .filter((s) => s.key.startsWith(DISMISSED_PREFIX))
      .map((s) => s.key.slice(DISMISSED_PREFIX.length)),
  );
  return found
    .filter((s) => !dismissed.has(s.id))
    .sort(
      (a, b) =>
        (b.yearly ?? 0) - (a.yearly ?? 0) ||
        (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
        a.id.localeCompare(b.id),
    );
}
