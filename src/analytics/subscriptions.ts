import type { Setting, Transaction } from "../domain/models";
import { normalizeMerchant } from "../domain/normalize";
import { currencyPrecision } from "../domain/money";
import { parseDate, localIsoDate } from "../domain/dates";
import { financialType } from "../domain/transaction-type";
export type SubscriptionStatus =
  "review" | "keep" | "cancel" | "cancelled" | "ignore";
export interface SubscriptionReview {
  status: SubscriptionStatus;
  groupKey: string;
  date: string;
  effectiveDate?: string;
  linkedSeriesIds?: string[];
  amount: number;
}
export interface Subscription {
  key: string;
  merchant: string;
  accountId: string;
  currency: string;
  charges: Transaction[];
  amount: number;
  cadence?: string;
  annual?: number;
  increase: number;
  increasePercent?: number;
  previousMedian?: number;
  priceChangeDate?: string;
  overlap: boolean;
  stale: boolean;
  afterCancellation: boolean;
  cancellationEffectiveDate?: string;
  status: SubscriptionStatus;
  needsReview: boolean;
  known: boolean;
  /** Set when the series started with a trial charge and recently moved to a full price. */
  trial?: TrialConversion;
}
export interface TrialConversion {
  trialAmount: number;
  trialDate: string;
  fullAmount: number;
  fullDate: string;
  fullChargeId: string;
}
export const reviewPrefix = "subscription:";
export function readReview(value?: string): SubscriptionReview | undefined {
  try {
    const r: unknown = JSON.parse(value ?? "null");
    if (!r || typeof r !== "object") return;
    const v = r as Record<string, unknown>;
    if (
      !["review", "keep", "cancel", "cancelled", "ignore"].includes(
        String(v.status),
      ) ||
      typeof v.groupKey !== "string" ||
      typeof v.date !== "string" ||
      parseDate(v.date) !== v.date ||
      (v.effectiveDate !== undefined &&
        (typeof v.effectiveDate !== "string" ||
          parseDate(v.effectiveDate) !== v.effectiveDate)) ||
      (v.linkedSeriesIds !== undefined &&
        (!Array.isArray(v.linkedSeriesIds) ||
          !v.linkedSeriesIds.every(
            (id) => typeof id === "string" && id.length > 0,
          ))) ||
      !Number.isSafeInteger(v.amount) ||
      Number(v.amount) < 0
    )
      return;
    return v as unknown as SubscriptionReview;
  } catch {
    return;
  }
}
/** Earlier cancellations used the day the review was recorded. */
export function cancellationEndDate(review: SubscriptionReview | undefined) {
  return review?.status === "cancelled"
    ? (review.effectiveDate ?? review.date)
    : undefined;
}
const knownService =
  /\b(NETFLIX|SPOTIFY|ADOBE|DISNEY|AUDIBLE|APPLE\.COM\/BILL|APPLE MUSIC|ICLOUD|YOUTUBE PREMIUM|MICROSOFT 365|DROPBOX|AMAZON PRIME|OPENAI|CHATGPT)\b/;
const day = (date: string) => Date.parse(date) / 86400000;
export function subscriptionPriceRise(
  charges: Transaction[],
  currency: string,
) {
  if (charges.length < 4) return { increase: 0, percent: 0 };
  const sorted = charges
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const latest = Math.abs(sorted.at(-1)!.amount);
  const prior = sorted
    .slice(-4, -1)
    .map((t) => Math.abs(t.amount))
    .sort((a, b) => a - b);
  const median = prior[1];
  const delta = latest - median;
  // A repeated charge at the same new price never creates a second rise event.
  const unchanged = latest === Math.abs(sorted.at(-2)!.amount);
  const qualifying =
    !unchanged &&
    delta > 0 &&
    (delta * 100 >= median * 5 || delta >= 10 ** currencyPrecision(currency));
  return {
    increase: qualifying ? delta : 0,
    percent: qualifying && median ? (delta / median) * 100 : 0,
    median,
    date: qualifying ? sorted.at(-1)!.date : undefined,
  };
}
/**
 * A series that began with one or more trial-sized charges (at most one
 * currency unit, such as £0.99) followed within 45 days by its first
 * full-price charge (at least 3 units and 5 times the trial). Free trials with
 * no charge at all leave no statement row, so only paid trials are visible.
 * `charges` must be sorted oldest first.
 */
export function trialConversion(
  charges: Transaction[],
  currency: string,
): TrialConversion | undefined {
  const unit = 10 ** currencyPrecision(currency);
  const first = charges.findIndex((t) => -t.amount > unit);
  if (first < 1) return;
  const trial = charges[first - 1],
    full = charges[first];
  const gap = day(full.date) - day(trial.date);
  if (
    -full.amount < 3 * unit ||
    -full.amount < 5 * Math.max(1, -trial.amount) ||
    gap < 1 ||
    gap > 45
  )
    return;
  return {
    trialAmount: -trial.amount,
    trialDate: trial.date,
    fullAmount: -full.amount,
    fullDate: full.date,
    fullChargeId: full.id,
  };
}
/** Show a trial warning for this long after the first full charge. */
export const trialNoticeDays = 60;
export function detectSubscriptions(
  transactions: Transaction[],
  settings: Setting[],
  currency: string,
  today = localIsoDate(),
): Subscription[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (
      t.currency !== currency ||
      financialType(t) !== "expense" ||
      t.parentId ||
      t.date > today
    )
      continue;
    const merchant = normalizeMerchant(t.merchant || t.description);
    if (!merchant) continue;
    const key = JSON.stringify([t.accountId, currency, merchant, !!t.isDemo]);
    const group = groups.get(key) ?? [];
    group.push(t);
    groups.set(key, group);
  }
  const reviews = new Map(
    settings.map((s) => {
      const review = readReview(s.value);
      return [review?.groupKey, review] as const;
    }),
  );
  const candidates: Subscription[] = [];
  for (const [key, all] of groups) {
    const charges = [...all].sort(
      (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
    );
    const last = charges.at(-1)!;
    const merchant = normalizeMerchant(last.merchant || last.description);
    // Inspect the recent sequence: older plan changes should not conceal a current recurring charge.
    const recent = charges.slice(-6);
    const intervals = recent
      .slice(1)
      .map((t, i) => day(t.date) - day(recent[i].date));
    const pattern = [
      { name: "weekly", min: 5, max: 9, count: 4, yearly: 52 },
      { name: "monthly", min: 24, max: 38, count: 3, yearly: 12 },
      { name: "quarterly", min: 80, max: 100, count: 3, yearly: 4 },
      { name: "yearly", min: 350, max: 380, count: 2, yearly: 1 },
    ].find(
      (p) =>
        recent.length >= p.count &&
        intervals.every((d) => d >= p.min && d <= p.max),
    );
    const amounts = recent.map((t) => -t.amount);
    const largeChanges = amounts
      .slice(1)
      .filter(
        (amount, i) =>
          Math.abs(amount - amounts[i]) >
          Math.max(10 ** currencyPrecision(currency), amounts[i] * 0.35),
      ).length;
    const stable = largeChanges <= 1;
    const known =
      knownService.test(merchant) || last.categoryId === "subscriptions";
    const everydayCategory =
      [
        "groceries",
        "shopping",
        "restaurants",
        "takeaway",
        "transport",
        "travel",
        "childcare",
        "property",
        "cleaning",
        "household",
        "cash-withdrawal",
        "fees",
      ].includes(last.categoryId ?? "") ||
      last.categoryId?.startsWith("property-");
    const review = reviews.get(key);
    const cancellationEffectiveDate = cancellationEndDate(review);
    const converted = trialConversion(charges, currency);
    const trial =
      converted && day(today) - day(converted.fullDate) <= trialNoticeDays
        ? converted
        : undefined;
    // An unexpected debit can break the old cadence of a cancelled bill.
    if (
      !cancellationEffectiveDate &&
      !known &&
      !(trial && !everydayCategory) &&
      (everydayCategory || !(pattern && stable))
    )
      continue;
    const cadence = pattern && stable ? pattern : undefined;
    const amount = -last.amount;
    const rise = subscriptionPriceRise(charges, currency);
    const increase = cadence ? rise.increase : 0;
    const status = review?.status ?? "review";
    const afterCancellation =
      !!cancellationEffectiveDate && last.date > cancellationEffectiveDate;
    const stale = day(today) - day(last.date) > (cadence?.max ?? 45) * 1.5;
    const needsReview =
      status === "review" ||
      status === "cancel" ||
      afterCancellation ||
      (status === "keep" &&
        !!review &&
        amount > review.amount &&
        (amount - review.amount >= 10 ** currencyPrecision(currency) ||
          (amount - review.amount) * 100 >= review.amount * 5));
    candidates.push({
      key,
      merchant,
      accountId: last.accountId,
      currency,
      charges,
      amount,
      cadence: cadence?.name,
      annual:
        cadence && Number.isSafeInteger(amount * cadence.yearly)
          ? amount * cadence.yearly
          : undefined,
      increase,
      increasePercent: increase ? rise.percent : undefined,
      previousMedian: rise.median,
      priceChangeDate: rise.date,
      overlap: false,
      stale,
      afterCancellation,
      cancellationEffectiveDate,
      status,
      needsReview,
      known,
      trial,
    });
  }
  for (const c of candidates)
    c.overlap = candidates.some(
      (other) =>
        other.key !== c.key &&
        other.merchant === c.merchant &&
        other.accountId !== c.accountId &&
        !other.stale &&
        !c.stale &&
        !!other.charges[0].isDemo === !!c.charges[0].isDemo,
    );
  return candidates.sort(
    (a, b) =>
      Number(b.afterCancellation) - Number(a.afterCancellation) ||
      Number(b.needsReview) - Number(a.needsReview) ||
      (b.annual ?? b.amount) - (a.annual ?? a.amount),
  );
}
