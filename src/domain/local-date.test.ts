import { expect, it } from "vitest";
import { localIsoDate } from "./dates";

it("uses the device calendar date rather than the UTC date", () => {
  // 00:30 local time on 2 July. In London this is 23:30 UTC on 1 July.
  expect(localIsoDate(new Date(2026, 6, 2, 0, 30))).toBe("2026-07-02");
  expect(localIsoDate(new Date(2026, 0, 1, 0, 0))).toBe("2026-01-01");
  expect(localIsoDate(new Date(2025, 11, 31, 23, 59))).toBe("2025-12-31");
});
