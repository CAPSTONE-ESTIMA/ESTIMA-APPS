import { expect, test, type Browser, type Page } from "@playwright/test";
import { openAs, type SeedRole } from "../support/session";

export type CaseKind = "Valid" | "Invalid" | "Boundary" | "Akses role";

/** Kode unik per eksekusi supaya suite bisa dijalankan berulang di database yang sama. */
export const RUN = Date.now().toString(36).slice(-6).toUpperCase();

/**
 * Satu skenario Black Box. ID, jenis, skenario, dan hasil yang diharapkan ikut ke laporan JSON,
 * lalu dirangkum oleh scripts/blackbox-report.mjs.
 */
export function bb(
  id: string,
  kind: CaseKind,
  scenario: string,
  expected: string,
  run: (args: { browser: Browser }) => Promise<void>
) {
  test(
    `${id} ${scenario}`,
    { annotation: [{ type: "kind", description: kind }, { type: "expected", description: expected }] },
    async ({ browser }) => run({ browser })
  );
}

/** Jalankan langkah sebagai satu role, lalu tutup session-nya. */
export async function as(browser: Browser, role: SeedRole, run: (page: Page) => Promise<void>) {
  const { context, page } = await openAs(browser, role);
  try {
    await run(page);
  } finally {
    await context.close();
  }
}

export const dialog = (page: Page) => page.getByRole("dialog");
export const row = (page: Page, code: string) => page.locator("tr", { hasText: code }).first();

/** Isi field berdasarkan id elemen; <select> dipilih berdasarkan value. */
export async function fill(page: Page, values: Record<string, string>) {
  for (const [id, value] of Object.entries(values)) {
    const field = page.locator(`#${id}`);
    if ((await field.evaluate((el) => el.tagName)) === "SELECT") await field.selectOption(value);
    else await field.fill(value);
  }
}

export async function submitDialog(page: Page) {
  await dialog(page).locator('button[type="submit"]').click();
}

export async function expectFeedback(page: Page, text: string | RegExp) {
  await expect(page.getByRole("status").filter({ hasText: text }).first()).toBeVisible();
}

export function isoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(date);
}

export async function projectId(page: Page, code = "PRJ-TEST-01"): Promise<string> {
  await page.goto("/dashboard");
  const value = await page.locator("#workspace-project-switcher option", { hasText: `[${code}]` }).getAttribute("value");
  if (!value) throw new Error(`Proyek ${code} tidak ada di Project Switcher.`);
  return value;
}

export async function switchProject(page: Page, code: string) {
  const id = await projectId(page, code);
  if ((await page.locator("#workspace-project-switcher").inputValue()) === id) return;
  await page.locator("#workspace-project-switcher").selectOption(id);
  await expect(page.locator("#workspace-project-switcher")).toBeEnabled();
  await expect
    .poll(async () => (await page.context().cookies()).find((c) => c.name === "estima_active_project_id")?.value)
    .toBe(id);
}
