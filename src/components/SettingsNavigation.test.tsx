import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { SettingsNavigation } from "./SettingsNavigation";

afterEach(cleanup);

it("orders Settings groups according to the release layout and keeps advanced tools reachable", () => {
  render(
    <MemoryRouter>
      <SettingsNavigation />
    </MemoryRouter>,
  );
  const menu = screen.getByRole("navigation", { name: "Settings sections" });
  expect(
    within(menu)
      .getAllByRole("heading")
      .map((heading) => heading.textContent),
  ).toEqual([
    "Preferences",
    "Organising money",
    "Statements",
    "Privacy and backup",
    "Help",
    "Danger zone",
  ]);
  expect(
    within(menu).queryByRole("link", { name: "Accounts" }),
  ).not.toBeInTheDocument();
  expect(
    within(menu).queryByRole("link", { name: "Tags" }),
  ).not.toBeInTheDocument();
  const organising = screen.getByRole("region", { name: "Organising money" });
  expect(
    within(organising)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Categories", "Rules", "Transfer matching", "Reports"]);
  const statements = screen.getByRole("region", { name: "Statements" });
  expect(
    within(statements)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Import layouts", "Statement history", "Import diagnostics"]);
  const backup = screen.getByRole("region", { name: "Privacy and backup" });
  expect(
    within(backup)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual([
    "App lock",
    "Device storage",
    "Backup and restore",
    "Export",
    "Recent changes",
  ]);
});
