import { categoryColor } from "../domain/palette";
import type { Category, Transaction } from "../domain/models";
import { monthOffset } from "../domain/dates";
import { safeSum } from "../domain/money";
import { financialType } from "../domain/transaction-type";
import { effectiveTransactions } from "./effective-transactions";
export function cashFlow(transactions: Transaction[], currency: string) {
  const items = effectiveTransactions(transactions).filter(
    (t) => t.currency === currency && financialType(t) !== "transfer",
  );
  const income = safeSum(
    items.filter((t) => t.amount > 0).map((t) => t.amount),
  );
  const expenses = Math.abs(
    safeSum(items.filter((t) => t.amount < 0).map((t) => t.amount)),
  );
  return { income, expenses, net: income - expenses };
}
export function categorySpending(
  transactions: Transaction[],
  categories: Category[],
  currency: string,
) {
  const map = new Map<string, number>();
  for (const t of effectiveTransactions(transactions))
    if (
      t.currency === currency &&
      t.amount < 0 &&
      financialType(t) !== "transfer"
    ) {
      const parent = categories.find((c) => c.id === t.categoryId)?.parentId;
      const key = parent ?? t.categoryId ?? "uncategorized";
      map.set(key, (map.get(key) ?? 0) - t.amount);
    }
  const total = safeSum([...map.values()]);
  return [...map]
    .map(([id, amount]) => ({
      id,
      name: categories.find((c) => c.id === id)?.name ?? "Uncategorised",
      color: categoryColor(id),
      amount,
      percent: total ? (amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}
export function propertyFlow(transactions: Transaction[], currency: string) {
  return cashFlow(
    effectiveTransactions(transactions).filter(
      (t) =>
        t.categoryId === "property-income" ||
        t.categoryId === "property" ||
        t.categoryId?.startsWith("property-"),
    ),
    currency,
  );
}
export function monthlySeries(
  transactions: Transaction[],
  end: string,
  count: number,
  currency: string,
) {
  transactions = effectiveTransactions(transactions);
  return Array.from({ length: count }, (_, i) => {
    const month = monthOffset(end, i - count + 1);
    return {
      month,
      label: new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-GB", {
        month: "short",
        timeZone: "UTC",
      }),
      ...cashFlow(
        transactions.filter((t) => t.date.startsWith(month)),
        currency,
      ),
      property: propertyFlow(
        transactions.filter((t) => t.date.startsWith(month)),
        currency,
      ).net,
    };
  });
}
export function recurring(transactions: Transaction[], currency: string) {
  const groups = new Map<string, Transaction[]>();
  for (const t of effectiveTransactions(transactions))
    if (
      t.currency === currency &&
      t.amount < 0 &&
      financialType(t) !== "transfer"
    )
      groups.set(t.merchant, [...(groups.get(t.merchant) ?? []), t]);
  return [...groups]
    .flatMap(([merchant, items]) => {
      const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
      const intervals = sorted
        .slice(1)
        .map(
          (t, i) =>
            (Date.parse(t.date) - Date.parse(sorted[i].date)) / 86400000,
        );
      const amounts = sorted.map((t) => -t.amount);
      const average = Math.round(safeSum(amounts) / amounts.length);
      return sorted.length >= 3 &&
        intervals.every((d) => d >= 24 && d <= 38) &&
        amounts.every(
          (a) => Math.abs(a - average) <= Math.max(100, average * 0.1),
        )
        ? [
            {
              merchant,
              amount: average,
              occurrences: sorted.length,
              lastDate: sorted.at(-1)!.date,
            },
          ]
        : [];
    })
    .sort((a, b) => b.amount - a.amount);
}
