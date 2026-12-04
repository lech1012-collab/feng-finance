const monthNames = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DAY = "\\d{1,2}(?:st|nd|rd|th)?";
const YEAR = "(?:\\d{4}|\\d{2})";
/**
 * The one description of a printed statement date, shared by every import
 * reader (bank readers, the statement-period finder and the general reader).
 * Use it with the "i" flag. It has no capturing groups, so callers can embed it.
 *
 * Accepted: 2026-11-03, 03/11/2026, 03.11.26, 03-11-2026, 3 Nov 2026,
 * 3rd November 2026, 3-Nov-2026, 3 Nov, Nov 3 2026, Nov 3, 2026,
 * November 3rd, 2026 and Nov 3. Numeric dates are always day/month (UK)
 * here; a statement proven to be month-first is handled by its reader.
 * Dashed numeric dates need a four-digit year, so sort codes never match.
 */
export const DATE_SOURCE =
  `(?:\\d{4}-\\d{2}-\\d{2}` +
  `|\\d{1,2}[/.]\\d{1,2}[/.]${YEAR}` +
  `|\\d{1,2}-\\d{1,2}-\\d{4}` +
  `|${DAY}(?:\\s+|-)${MONTH}(?:(?:,?\\s+|-)${YEAR})?` +
  `|${MONTH}\\s+${DAY}(?:,?\\s+${YEAR})?)`;
/** A whole text cell that is a statement date. */
export const DATE_RE = new RegExp(`^${DATE_SOURCE}$`, "i");

function monthNumber(name: string) {
  const text = name.toLowerCase().replace(/\.$/, "");
  if (text.length < 3) return 0;
  return monthNames.findIndex((full) => full.startsWith(text)) + 1;
}
/** Splits a written-month date into day, month name and optional year. */
function namedDate(raw: string) {
  const text = raw
    .replace(/(\d)(?:st|nd|rd|th)\b/gi, "$1")
    .replace(/[,-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const dayFirst = text.match(/^(\d{1,2}) ([A-Za-z]+\.?)(?: (\d{4}|\d{2}))?$/);
  if (dayFirst)
    return { day: dayFirst[1], month: dayFirst[2], year: dayFirst[3] };
  const monthFirst = text.match(
    /^([A-Za-z]+\.?) (\d{1,2})(?: (\d{4}|\d{2}))?$/,
  );
  if (monthFirst)
    return { day: monthFirst[2], month: monthFirst[1], year: monthFirst[3] };
  return undefined;
}
/** True for a written-month date printed without a year, such as "3 Nov". */
export function isYearlessDate(raw: string) {
  const named = namedDate(raw.normalize("NFKC").trim());
  return !!named && !named.year && !!monthNumber(named.month);
}
export function isoDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    year < 1900 ||
    year > 2200
  )
    throw new Error("Invalid statement date.");
  return date.toISOString().slice(0, 10);
}
const fullYear = (year: string) => (+year < 100 ? 2000 + +year : +year);
export function parseDate(raw: string, referenceEnd?: string) {
  const text = raw.normalize("NFKC").trim().replace(/\s+/g, " ");
  let m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return isoDate(+m[1], +m[2], +m[3]);
  m =
    text.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})$/) ??
    text.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (m) return isoDate(fullYear(m[3]), +m[2], +m[1]);
  const named = namedDate(text);
  if (named) {
    const month = monthNumber(named.month);
    if (!month) throw new Error("Unsupported date format.");
    let year = named.year
      ? fullYear(named.year)
      : Number(referenceEnd?.slice(0, 4));
    if (!year) throw new Error("Statement year required.");
    let date = isoDate(year, month, +named.day);
    if (!named.year && referenceEnd && date > referenceEnd)
      date = isoDate(--year, month, +named.day);
    return date;
  }
  throw new Error("Unsupported date format.");
}
export function requestedMonth(value: string | null, fallback: string) {
  return value && /^(?:19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(value)
    ? value
    : fallback;
}
export function monthOffset(month: string, offset: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 7);
}
export function monthBounds(month: string): [string, string] {
  return [`${month}-01`, `${monthOffset(month, 1)}-01`];
}
export function monthLabel(month: string) {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function dayDistance(a: string, b: string) {
  return (
    Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) /
    86400000
  );
}
export function formatUkDate(iso: string, includeWeekday = false) {
  const date = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return date
    .toLocaleDateString("en-GB", {
      ...(includeWeekday ? { weekday: "short" as const } : {}),
      day: "numeric",
      month: "short",
      ...(date.getUTCFullYear() !== new Date().getFullYear()
        ? { year: "numeric" as const }
        : {}),
      timeZone: "UTC",
    })
    .replace(/\bSept\b/g, "Sep");
}
export function formatDateRange(from: string, to: string) {
  const start = new Date(`${from.slice(0, 10)}T12:00:00Z`);
  const end = new Date(`${to.slice(0, 10)}T12:00:00Z`);
  if (![start, end].every((d) => Number.isFinite(d.getTime())))
    return "Dates unavailable";
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();
  const first = start.toLocaleDateString("en-GB", {
    day: "numeric",
    ...(sameMonth ? {} : { month: "short" as const }),
    ...(sameYear ? {} : { year: "numeric" as const }),
    timeZone: "UTC",
  });
  const last = end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${first} to ${last}`.replace(/\bSept\b/g, "Sep");
}

export function formatLocalDateTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Build date unavailable";
  return date
    .toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
    .replace(/\bSept\b/g, "Sep");
}

/** The calendar date on this device. Financial "today" checks (future-dated
 * balances, month in progress) must follow the user's clock, not UTC: during
 * British Summer Time UTC is still on the previous day until 01:00. */
export function localIsoDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
