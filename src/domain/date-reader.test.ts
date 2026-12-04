import { describe, expect, it } from "vitest";
import { DATE_RE, DATE_SOURCE, isYearlessDate, parseDate } from "./dates";
import { identifyPeriod } from "../parsers/period";
import { readDate } from "../import/generic/tokens";
import type { TextRow } from "./models";

// Every made-up example a statement could print for 3 November 2026.
const novemberThird = [
  "2026-11-03",
  "03/11/2026",
  "3/11/2026",
  "03/11/26",
  "03.11.2026",
  "03.11.26",
  "03-11-2026",
  "3 Nov 2026",
  "03 Nov 2026",
  "3 nov 2026",
  "3 NOV 2026",
  "3 Nov 26",
  "3 Nov. 2026",
  "3 November 2026",
  "3rd November 2026",
  "3rd Nov 2026",
  "3 Nov, 2026",
  "3-Nov-2026",
  "03-Nov-26",
  "Nov 3 2026",
  "Nov 3, 2026",
  "Nov. 3, 2026",
  "NOV 3, 2026",
  "November 3, 2026",
  "November 3rd, 2026",
  "November 3 2026",
  "Nov 3, 26",
  " Nov 3, 2026 ",
  "Nov  3,  2026",
];
const otherMonths: [string, string][] = [
  ["Jan 1, 2027", "2027-01-01"],
  ["February 28, 2027", "2027-02-28"],
  ["Feb 29, 2028", "2028-02-29"],
  ["Mar 15, 2026", "2026-03-15"],
  ["March 15th, 2026", "2026-03-15"],
  ["Apr 2, 2026", "2026-04-02"],
  ["May 31, 2026", "2026-05-31"],
  ["June 1, 2026", "2026-06-01"],
  ["Jun 1, 2026", "2026-06-01"],
  ["July 4, 2026", "2026-07-04"],
  ["Jul 4, 2026", "2026-07-04"],
  ["Aug 21, 2026", "2026-08-21"],
  ["Sep 1, 2026", "2026-09-01"],
  ["Sept 1, 2026", "2026-09-01"],
  ["1 Sept 2026", "2026-09-01"],
  ["September 1st, 2026", "2026-09-01"],
  ["Oct 22, 2026", "2026-10-22"],
  ["22nd October 2026", "2026-10-22"],
  ["Dec 31, 2026", "2026-12-31"],
  ["31st Dec 2026", "2026-12-31"],
  ["2nd Feb 2026", "2026-02-02"],
  ["21st Feb 2026", "2026-02-21"],
  ["23rd Feb 2026", "2026-02-23"],
];
const notDates = [
  "31 Feb 2026",
  "Feb 30, 2026",
  "Sep 31, 2026",
  "Nov 3, 1850",
  "2026-13-01",
  "09/31/2026",
  "3 Decimal 2026",
  "Ju 3, 2026",
  "32 Nov 2026",
  "",
];
// Text often found beside dates in statements that must never be read as one.
const notDateCells = [
  "04-00-75",
  "20-00-00",
  "12345678",
  "£1,234.56",
  "Card ending 1234",
  "3 items",
  "Mayfair",
  "Reference: 03 NOV",
  "Nov",
  "3",
  "2026",
];

describe("one shared statement date reader", () => {
  it.each(novemberThird)("reads %j as 3 November 2026", (raw) => {
    expect(parseDate(raw)).toBe("2026-11-03");
    expect(DATE_RE.test(raw.trim())).toBe(true);
  });
  it.each(otherMonths)("reads %j", (raw, expected) => {
    expect(parseDate(raw)).toBe(expected);
    expect(DATE_RE.test(raw)).toBe(true);
  });
  it.each(notDates)("refuses the impossible date %j", (raw) => {
    expect(() => parseDate(raw)).toThrow();
  });
  it.each(notDateCells)("never treats %j as a date cell", (raw) => {
    expect(DATE_RE.test(raw)).toBe(false);
  });
  it("reads numeric dates day first and never guesses month first", () => {
    expect(parseDate("04/11/2026")).toBe("2026-11-04");
    expect(parseDate("11/04/2026")).toBe("2026-04-11");
    expect(() => parseDate("11/30/2026")).toThrow();
  });
  it("places yearless dates using the statement end without guessing", () => {
    expect(parseDate("Nov 3", "2026-11-30")).toBe("2026-11-03");
    expect(parseDate("3rd Nov", "2026-11-30")).toBe("2026-11-03");
    expect(parseDate("Dec 30", "2027-01-05")).toBe("2026-12-30");
    expect(() => parseDate("Nov 3")).toThrow("year required");
    expect(isYearlessDate("Nov 3")).toBe(true);
    expect(isYearlessDate("3-Nov")).toBe(true);
    expect(isYearlessDate("Nov 3, 2026")).toBe(false);
    expect(isYearlessDate("3 items")).toBe(false);
  });
  it("has no capturing groups, so readers can embed it", () => {
    expect(
      new RegExp(`(${DATE_SOURCE})`, "i").exec("Nov 3, 2026"),
    ).toHaveLength(2);
  });
  it("lets the general reader place month-first dates inside a period", () => {
    const period = { start: "2026-11-01", end: "2026-12-03" };
    expect(readDate("Nov 29, 2026", period)).toBe("2026-11-29");
    expect(readDate("Dec 3", period)).toBe("2026-12-03");
    expect(readDate("3rd Nov", period)).toBe("2026-11-03");
  });
});

const header = (text: string, y = 100): TextRow => ({
  page: 1,
  y,
  text,
  items: [
    {
      text,
      x: 40,
      y,
      width: 200,
      height: 8,
      page: 1,
      confidence: 1,
      parseSource: "text",
    },
  ] as TextRow["items"],
});
describe("statement periods in every date style", () => {
  it.each([
    "Statement period: 1 November 2026 to 30 November 2026",
    "Statement period: 01/11/2026 - 30/11/2026",
    "Statement period: November 1, 2026 to November 30, 2026",
    "Statement period: Nov 1, 2026 - Nov 30, 2026",
    "Statement period: 1st November 2026 to 30th November 2026",
    "Statement period: 1-Nov-2026 to 30-Nov-2026",
    "Statement period: 2026-11-01 to 2026-11-30",
    "Statement period: 1 to 30 November 2026",
  ])("reads %j", (text) => {
    expect(identifyPeriod([header(text)])).toEqual({
      start: "2026-11-01",
      end: "2026-11-30",
    });
  });
  it("reads a range that crosses the year", () => {
    expect(
      identifyPeriod([
        header("Statement period: Dec 15, 2026 to Jan 14, 2027"),
      ]),
    ).toEqual({ start: "2026-12-15", end: "2027-01-14" });
  });
});
