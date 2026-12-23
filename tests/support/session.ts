import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { config } from "dotenv";
import { randomInt } from "node:crypto";

config({ path: ".env.local", quiet: true });

/** Akun uji dari `npm run db:seed`; kata sandinya dibaca dari ESTIMA_SEED_PASSWORD. */
export const SEED_ACCOUNTS = {
  management: "management@estima.test",
  manager: "manager@estima.test",
  project_control: "projectcontrol@estima.test",
  supervisor: "supervisor@estima.test",
  inspector: "inspector@estima.test",
  warehouse: "warehouse@estima.test",
  planner: "planner@estima.test",
  viewer: "viewer@estima.test",
} as const;

export type SeedRole = keyof typeof SEED_ACCOUNTS;
export const SEED_ROLES = Object.keys(SEED_ACCOUNTS) as SeedRole[];

export function seedPassword(): string {
  const password = process.env.ESTIMA_SEED_PASSWORD;
  if (!password) throw new Error("Set ESTIMA_SEED_PASSWORD (kata sandi yang dipakai saat npm run db:seed).");
  return password;
}

/** Context baru dengan IP acak dari rentang uji, supaya tes tidak saling menghabiskan kuota rate limit login. */
export function newTestContext(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: "http://localhost:3000",
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${randomInt(254)}.${randomInt(1, 255)}` },
  });
}

/** Login lewat form seperti pengguna. */
export async function signInThroughForm(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign In to Project Console" }).click();
}

export async function openAs(browser: Browser, role: SeedRole): Promise<{ context: BrowserContext; page: Page }> {
  const context = await newTestContext(browser);
  const response = await context.request.post("/api/auth/sign-in/email", {
    headers: { origin: "http://localhost:3000" },
    data: { email: SEED_ACCOUNTS[role], password: seedPassword() },
  });
  expect(response.ok(), `login ${role}`).toBe(true);
  return { context, page: await context.newPage() };
}
