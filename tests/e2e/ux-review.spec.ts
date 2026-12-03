import { loadDemoUi, settingsSection } from "./flows";
import { test, expect, type Page } from "./fixtures";
import { resolve } from "node:path";

/** Fictitious source records reproduce a partially imported household without
 * requiring a real statement or relying on categories/amounts from demo mode. */
async function seedPartialAccounts(page: Page) {
  await page.clock.setFixedTime(new Date("2026-10-07T12:00:00Z"));
  await page.goto("/#/");
  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("feng-finance");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const write = database.transaction(
            ["accounts", "statements", "transactions"],
            "readwrite",
          );
          const stamp = "2026-10-01T12:00:00Z";
          write.objectStore("accounts").put({
            id: "ux-cash",
            institution: "Barclays",
            displayName: "Everyday cash",
            accountType: "current",
            currency: "GBP",
            maskedAccountIdentifier: "•••• 4321",
            createdAt: stamp,
            updatedAt: stamp,
          });
          write.objectStore("accounts").put({
            id: "ux-card",
            institution: "American Express",
            displayName: "Rewards card",
            accountType: "credit",
            currency: "GBP",
            maskedAccountIdentifier: "•••• 1008",
            createdAt: stamp,
            updatedAt: stamp,
          });
          write.objectStore("statements").put({
            id: "ux-card-september",
            institution: "American Express",
            accountId: "ux-card",
            statementPeriodStart: "2026-08-06",
            statementPeriodEnd: "2026-09-05",
            periodSource: "printed",
            openingBalance: 0,
            closingBalance: -135790,
            currency: "GBP",
            sourceFilename: "synthetic-ux-review.pdf",
            sourceFileHash: "synthetic-ux-review",
            importedAt: stamp,
            parserVersion: "test",
            extractionMethod: "embedded-text",
            validationStatus: "reconciled",
            validationDifference: 0,
            transactionCount: 2,
            warnings: [],
          });
          for (const [id, date, amount, merchant, categoryId] of [
            ["ux-aug", "2026-08-12", -100000, "WAITROSE", "groceries"],
            [
              "ux-sep",
              "2026-09-03",
              -35790,
              "PRIME VIDEO RENT / BUY AMZN.UK/BILL",
              "entertainment",
            ],
          ] as const)
            write.objectStore("transactions").put({
              id,
              accountId: "ux-card",
              statementId: "ux-card-september",
              date,
              description: merchant,
              merchant,
              amount,
              currency: "GBP",
              type: "expense",
              categoryId,
              tags: [],
              sourcePage: 1,
              extractionConfidence: 1,
              transactionFingerprint: id,
              occurrence: 0,
              isTransfer: false,
              isReviewed: true,
              createdAt: stamp,
              updatedAt: stamp,
            });
          write.oncomplete = () => {
            database.close();
            resolve();
          };
          write.onerror = () => {
            database.close();
            reject(write.error);
          };
        };
      }),
  );
  await page.reload();
  await page.getByLabel("Selected month").fill("2026-09");
  await expect(
    page.locator(".position-summary .context-help-status-trigger"),
  ).toContainText("Partial or unverified");
}

test("UX trust: partial card imports show debt, unknown cash/income and no invented net", async ({
  page,
  isMobile,
}) => {
  await seedPartialAccounts(page);
  const position = page.locator(".position-metrics");
  await expect(
    position.locator("a").filter({ hasText: /^Cash/ }),
  ).toContainText("Not imported");
  await expect(
    position.locator("a").filter({ hasText: /^Card debt/ }),
  ).toContainText("£1,357.90");
  await expect(
    position.locator("a").filter({ hasText: /^Card debt/ }),
  ).not.toContainText("−£");
  // No invented net worth: it is withheld instead of shown as "Unavailable".
  await expect(position.locator(".position-net-worth")).toHaveCount(0);
  await expect(
    page.locator('.position-summary a[href="#/accounts"]'),
  ).toHaveCount(1);
  const monthly = page.locator(".month-summary");
  await expect(monthly.locator(".month-income")).toContainText(
    "No income source imported",
  );
  await expect(monthly.locator(".month-net")).toContainText("n/a");
  await expect(monthly.locator(".hero-comparison")).toContainText(
    "Not comparable yet",
  );
  await expect(monthly.locator(".hero-comparison")).not.toContainText(
    "vs previous month",
  );
  await expect(monthly.getByText("Partial", { exact: true })).toBeVisible();
  const coverageDetails = monthly.getByRole("button", {
    name: "Partial: This month explained",
  });
  await expect(coverageDetails).toHaveText("Partial");
  await expect(monthly.locator(".section-heading button")).toHaveCount(1);
  await expect(coverageDetails.locator("svg")).toHaveCount(0);
  await coverageDetails.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "This month explained" }),
  ).toContainText("From imported accounts only");
  await page.keyboard.press("Escape");
  await expect(coverageDetails).toBeFocused();
  expect(
    await coverageDetails.evaluate((button) =>
      parseFloat(getComputedStyle(button).outlineWidth),
    ),
  ).toBeGreaterThan(0);
  for (const [trigger, title] of [
    [coverageDetails, "This month explained"],
    [
      page.getByRole("button", {
        name: "Partial or unverified: Your financial position explained",
      }),
      "Your financial position explained",
    ],
  ] as const) {
    if (isMobile) await trigger.tap();
    else await trigger.click();
    const close = page.getByRole("button", { name: `Close ${title}` });
    if (isMobile) await close.tap();
    else await close.click();
    await expect(trigger).toBeFocused();
    await expect
      .poll(() =>
        trigger.evaluate((button) => getComputedStyle(button).outlineStyle),
      )
      .toBe("none");
    await expect(trigger).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  }
  await expect(
    page
      .getByRole("link", { name: /accounts/i })
      .filter({ hasText: /accounts/ })
      .first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Import September", exact: true }),
  ).toBeVisible();
  await page.goto("/#/analysis");
  await page
    .getByRole("group", { name: "Time range", exact: true })
    .getByRole("button", { name: "1 month", exact: true })
    .click();
  await page.getByText("Category trends", { exact: true }).click();
  const category = page
    .locator(".category-trend-summary")
    .getByRole("link", { name: /Entertainment/ });
  await expect(category).toContainText("Not comparable");
  await expect(category).not.toContainText("£0");
});

test("Show more retains previous transactions without duplicate rows", async ({
  page,
}) => {
  await loadDemoUi(page);
  await page.goto("/#/transactions?allDates=1");
  const rows = page.locator(".transaction-list .transaction-row");
  await expect(rows).toHaveCount(60);
  const first = await rows.evaluateAll((list) =>
    list.map((e) => e.getAttribute("href")),
  );
  await page.getByRole("button", { name: "Show more", exact: true }).click();
  await expect.poll(() => rows.count()).toBeGreaterThan(60);
  const expanded = await rows.evaluateAll((list) =>
    list.map((e) => e.getAttribute("href")),
  );
  expect(expanded.slice(0, 60)).toEqual(first);
  expect(new Set(expanded).size).toBe(expanded.length);
});

test("UX trust: missing months are accessible gaps instead of zero-valued cash flow", async ({
  page,
}) => {
  await seedPartialAccounts(page);
  await page
    .getByRole("group", { name: "Trend to show" })
    .getByRole("button", { name: "Cash flow", exact: true })
    .click();
  const homeFlow = page.locator(".flow-card");
  const inspector = homeFlow.getByRole("slider", { name: "Inspect cash flow" });
  await inspector.focus();
  await inspector.press("Home");
  const reading = homeFlow.getByRole("group", {
    name: "Selected cash flow values",
  });
  await expect(reading).toContainText("April 2026");
  await expect(reading).toContainText("No statements");
  await expect(reading).not.toContainText("£0.00");
  await expect(homeFlow.locator('svg pattern[id^="missing-"]')).toHaveCount(1);
  await page.goto("/#/analysis");
  await page
    .getByRole("group", { name: "Time range", exact: true })
    .getByRole("button", { name: "6 months", exact: true })
    .click();
  const chart = page.locator("section.card").filter({
    has: page.getByRole("heading", {
      name: "Income, expenses & net cash flow",
      exact: true,
    }),
  });
  await chart.getByText("View chart values", { exact: true }).click();
  const missingRow = chart.locator("tbody tr").filter({ hasText: /^Apr/ });
  await expect(missingRow).toContainText("No statements");
  await expect(missingRow).not.toContainText("£0.00");
  const partialRow = chart.locator("tbody tr").filter({ hasText: /^Sep/ });
  await expect(partialRow).toContainText("Partial");
  await expect(
    partialRow.getByRole("cell", { name: "Not imported", exact: true }),
  ).toHaveCount(2);
  await expect(partialRow).toContainText("−£357.90");
});

test("UX scope: the analysis period drives the date range and every monthly chart row", async ({
  page,
}) => {
  await seedPartialAccounts(page);
  await page.goto("/#/analysis");
  const chart = page.locator("section.card").filter({
    has: page.getByRole("heading", {
      name: "Income, expenses & net cash flow",
      exact: true,
    }),
  });
  await chart.getByText("View chart values", { exact: true }).click();
  const scopes = [
    ["1", "1 month", "1 to 30 Sep 2026", 1],
    ["3", "3 months", "1 Jul to 30 Sep 2026", 3],
    ["6", "6 months", "1 Apr to 30 Sep 2026", 6],
    ["12", "12 months", "1 Oct 2025 to 30 Sep 2026", 12],
  ] as const;
  for (const [value, label, range, count] of scopes) {
    await page
      .getByRole("group", { name: "Time range", exact: true })
      .getByRole("button", { name: label, exact: true })
      .click();
    await expect(chart.locator(".section-heading")).toContainText(label);
    await expect(
      page.locator("main > p").filter({ hasText: range }),
    ).toBeVisible();
    await expect(chart.locator("tbody tr")).toHaveCount(count);
  }
});

test("UX mobile: Home and transaction controls stay usable at narrow widths and larger text", async ({
  page,
}) => {
  await seedPartialAccounts(page);
  for (const width of [320, 375, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const { scale, font } of [
      { scale: "100%", font: "" },
      { scale: "200%", font: "sans-serif" },
      { scale: "200%", font: "DejaVu Serif, serif" },
    ]) {
      await page.goto("/#/");
      await page.evaluate(
        ({ size, family }) => {
          document.documentElement.style.fontSize = size;
          document.documentElement.style.fontFamily = family;
        },
        { size: scale, family: font },
      );
      await expect(
        page.getByRole("heading", { name: "Home", exact: true }),
      ).toBeVisible();
      await expect
        .poll(
          () =>
            page.evaluate(() => ({
              overflow: Math.max(
                0,
                document.documentElement.scrollWidth - innerWidth,
              ),
              outside: [...document.querySelectorAll("main *")]
                .filter((e) => {
                  if (!e.textContent?.trim() || e.children.length) return false;
                  const r = document.createRange();
                  r.selectNodeContents(e);
                  return r.getBoundingClientRect().right > innerWidth + 1;
                })
                .slice(0, 8)
                .map((e) => ({
                  class: e.getAttribute("class"),
                  text: e.textContent,
                })),
            })),
          {
            message: `Home at ${width}px / ${scale} text / ${font || "default font"}`,
          },
        )
        .toMatchObject({ overflow: 0 });
      for (const control of [
        page.getByRole("button", { name: "Previous month", exact: true }),
        page.getByRole("button", { name: "Next month", exact: true }),
        page.locator(".import-main"),
      ]) {
        const box = await control.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
      await page.goto("/#/transactions?allDates=1");
      await expect(
        page.getByRole("heading", { name: "Transactions", exact: true }),
      ).toBeVisible();
      await expect(page.locator(".count-chip")).toHaveText("2 results");
      await page.evaluate(
        ({ size, family }) => {
          document.documentElement.style.fontSize = size;
          document.documentElement.style.fontFamily = family;
        },
        { size: scale, family: font },
      );
      await expect
        .poll(
          () =>
            page.evaluate(() => ({
              overflow: Math.max(
                0,
                document.documentElement.scrollWidth - innerWidth,
              ),
              outside: [
                ...document.querySelectorAll("main *, .mobile-header *"),
              ]
                .filter((element) => {
                  const rect = element.getBoundingClientRect();
                  return (
                    rect.width > 0 &&
                    rect.right > innerWidth &&
                    !element.closest(".chart-data, .table-scroll")
                  );
                })
                .slice(0, 8)
                .map((element) => ({
                  tag: element.tagName,
                  class: String(element.className),
                  right: element.getBoundingClientRect().right,
                })),
            })),
          {
            message: `Transactions at ${width}px / ${scale} text / ${font || "default font"}`,
          },
        )
        .toMatchObject({ overflow: 0 });
    }
  }
});

test("UX mobile: short drill-down links retain a full touch target", async ({
  page,
}) => {
  await loadDemoUi(page);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [
      "/",
      "/analysis",
      "/categories/groceries",
      "/categories/property",
      "/property",
      "/planning?tab=calendar",
      "/settings",
    ]) {
      await page.goto(`/#${path}`);
      await expect(page.locator("main h1").first()).toBeVisible();
      const targets = page.locator(
        [
          ".mobile-header .brand",
          ".currency-view-notice > a",
          ".section-heading > a",
          ".card > a",
          ".review-link",
          ".totals dt > a",
          ".table-scroll td > a",
          ".v2-report-table a",
          ".planning-v2-object > span > a",
          ".beta-about > p > a",
        ].join(", "),
      );
      const sizes = await targets.evaluateAll((elements) =>
        elements
          .map((element) => {
            const box = element.getBoundingClientRect();
            return {
              width: box.width,
              height: box.height,
              name: element.textContent ?? "Link",
            };
          })
          .filter((box) => box.width > 0 && box.height > 0),
      );
      for (const box of sizes) {
        expect(box.width, box.name).toBeGreaterThanOrEqual(44);
        expect(box.height, box.name).toBeGreaterThanOrEqual(44);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width + 1);
    }
  }
});

test("UX mobile: import close and post-import shortcuts remain easy to tap", async ({
  page,
}) => {
  await page.goto("/#/import");
  await page
    .getByLabel("Select statements", { exact: true })
    .setInputFiles(resolve("tests/fixtures/known-bank-barclays-current.pdf"));
  const confirm = page.getByRole("button", {
    name: "Confirm import",
    exact: true,
  });
  await expect(confirm).toBeEnabled();
  const close = (await page
    .getByRole("link", { name: "Leave review" })
    .boundingBox())!;
  expect(close.width).toBeGreaterThanOrEqual(44);
  expect(close.height).toBeGreaterThanOrEqual(44);
  await confirm.click();
  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  for (const shortcut of await page
    .locator(".first-import-setup a, .import-result a")
    .all()) {
    const box = (await shortcut.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});

test("UX mobile: monthly review steps fit 320px with enlarged text", async ({
  page,
}) => {
  await loadDemoUi(page);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/#/review?month=2026-09");
  await expect(
    page.getByRole("heading", { name: "Review September 2026", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  for (const family of ["", "DejaVu Sans, sans-serif", "DejaVu Serif, serif"]) {
    await page.evaluate((font) => {
      document.documentElement.style.fontFamily = font;
    }, family);
    for (const step of [
      "1. Your month",
      "2. What changed",
      "3. Pots and goals",
      "4. Housekeeping",
    ]) {
      await page.getByRole("button", { name: step, exact: true }).click();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth), {
          message: `${step} with ${family || "system font"}`,
        })
        .toBeLessThanOrEqual(320);
    }
  }
});
