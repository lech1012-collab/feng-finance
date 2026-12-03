import { test, expect, type Page } from "./fixtures";
import { accounts, transaction } from "../../src/tests/helpers";

/** Synthetic household: a high energy bill and a year of card interest. */
async function seed(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00Z"));
  const energy = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(2025, 11 + i, 15));
    return transaction({
      id: `energy-${i}`,
      merchant: "BRITISH GAS",
      description: "BRITISH GAS",
      categoryId: "utilities",
      date: d.toISOString().slice(0, 10),
      amount: -26000,
    });
  });
  const interest = ["2026-09-01", "2026-10-01", "2026-11-01"].map((date, i) =>
    transaction({
      id: `interest-${i}`,
      accountId: "a3",
      merchant: "INTEREST CHARGED",
      description: "INTEREST CHARGED",
      categoryId: "fees",
      date,
      amount: -2400,
    }),
  );
  await page.evaluate(
    (data) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("feng-finance");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const write = db.transaction(Object.keys(data), "readwrite");
          for (const [table, rows] of Object.entries(data))
            for (const row of rows) write.objectStore(table).put(row);
          write.oncomplete = () => {
            db.close();
            resolve();
          };
          write.onabort = () => {
            db.close();
            reject(write.error);
          };
        };
      }),
    {
      accounts: [accounts[0], accounts[2]],
      transactions: [...energy, ...interest],
    },
  );
  await page.reload();
}

test("Ways to save lists savings in To do and hands off without figures", async ({
  page,
}) => {
  await seed(page);
  const card = page.locator(".ways-to-save");
  await expect(
    card.getByRole("heading", { name: "Ways to save" }),
  ).toBeVisible();
  const energy = card.getByRole("button", { name: /Energy looks high/ });
  await expect(energy).toContainText(/Could save ≈ £\d+ a year/);
  await expect(
    card.getByRole("button", {
      name: /Card interest.*£72\.00 paid in the last year/,
    }),
  ).toBeVisible();

  await energy.click();
  const sheet = page.getByRole("dialog", { name: "Energy looks high" });
  await expect(sheet).toContainText("Estimate");
  const compare = sheet.getByRole("link", { name: /Compare energy deals/ });
  await expect(compare).toHaveAttribute(
    "href",
    "https://www.ofgem.gov.uk/switch-energy-supplier",
  );
  await expect(compare).toHaveAttribute("rel", /noreferrer/);
  await expect(compare).toHaveAttribute("target", "_blank");
  await expect(sheet).toContainText("doesn’t send any of your figures");

  // A large home is expected to use more, so the suggestion goes away.
  await sheet.getByRole("button", { name: "Large", exact: true }).click();
  await expect(
    card.getByRole("button", { name: /Energy looks high/ }),
  ).toHaveCount(0);

  await card.getByRole("button", { name: /Card interest/ }).click();
  const interest = page.getByRole("dialog", { name: "Card interest" });
  await expect(interest).toContainText("Paid in the last 12 months");
  await interest.getByRole("button", { name: "Not for me" }).click();
  await expect(page.locator(".ways-to-save")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".ways-to-save")).toHaveCount(0);
});
