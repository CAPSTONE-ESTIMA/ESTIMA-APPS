import { expect, test } from "@playwright/test";
import { getVisibleModules } from "../../src/config/modules";
import {
  SEED_ACCOUNTS,
  SEED_ROLES,
  newTestContext,
  seedPassword,
  signInThroughForm,
} from "../support/session";

/** Smoke test (SCRUM-83): tiap role login lewat form lalu membuka semua modul dari sidebar. */
for (const role of SEED_ROLES) {
  test(`${role}: login dan buka semua modul yang diizinkan`, async ({ browser }) => {
    const context = await newTestContext(browser);
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await signInThroughForm(page, SEED_ACCOUNTS[role], seedPassword());
    await expect(page).toHaveURL(/\/dashboard$/);

    const visible = getVisibleModules("member", role);
    const sidebar = page.getByRole("navigation", { name: "Navigasi modul" });
    for (const appModule of visible) {
      const link = sidebar.locator(`a[href="/${appModule.slug}"]`);
      await expect(link, `menu ${appModule.name}`).toBeVisible();
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/${appModule.slug}$`));
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await expect(page.getByText(/Application error|Internal Server Error/)).toHaveCount(0);
    }
    expect(pageErrors).toEqual([]);
    await context.close();
  });
}
