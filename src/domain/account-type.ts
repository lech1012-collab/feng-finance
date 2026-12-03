import type { Account } from "./models";

/** Older backups and generic layout profiles may use "credit_card"; imports
 * and the account editor use "credit". Both are the same card liability, so
 * every balance, transfer and presentation decision must use this check. */
export function isCreditCardType(
  accountType: Account["accountType"] | undefined,
): boolean {
  return accountType === "credit" || accountType === "credit_card";
}
