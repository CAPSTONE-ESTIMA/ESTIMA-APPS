import { expect, type Page } from "@playwright/test";
import { getVisibleModules, modules } from "../../src/config/modules";
import { SEED_ACCOUNTS, SEED_ROLES, newTestContext, seedPassword, signInThroughForm } from "../support/session";
import { RUN, as, bb, dialog, expectFeedback, fill, isoDate, row, submitDialog } from "./helpers";

const ADMIN_EMAIL = process.env.ESTIMA_ADMIN_EMAIL ?? "admin@estima.test";
const ADMIN_PASSWORD = () => process.env.ESTIMA_ADMIN_PASSWORD ?? seedPassword();

async function createProject(page: Page, code: string, start: string, end: string, name = `Proyek Uji ${code}`) {
  await page.goto("/projects");
  await page.getByRole("button", { name: /Proyek Baru|Tambah Proyek|Buat Proyek/ }).first().click();
  await fill(page, {
    "project-code": code,
    "project-name": name,
    "project-client": "PT Klien Uji",
    "project-start": start,
    "project-end": end,
  });
  await submitDialog(page);
}

// ---------- UC-01 Autentikasi ----------
bb("BB-01-01", "Valid", "Login dengan email dan password yang benar", "Masuk ke Dashboard", async ({ browser }) => {
  const context = await newTestContext(browser);
  const page = await context.newPage();
  await signInThroughForm(page, SEED_ACCOUNTS.manager, seedPassword());
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await context.close();
});
bb("BB-01-02", "Invalid", "Login dengan password salah", "Ditolak dengan pesan kesalahan tanpa menyebut field mana yang salah", async ({ browser }) => {
  const context = await newTestContext(browser);
  const page = await context.newPage();
  await signInThroughForm(page, SEED_ACCOUNTS.manager, "password-yang-salah");
  await expect(page.locator(".login-alert")).toContainText("Email or password is incorrect");
  await context.close();
});
bb("BB-01-03", "Invalid", "Login dengan field kosong", "Pesan wajib isi muncul di kedua field", async ({ browser }) => {
  const context = await newTestContext(browser);
  const page = await context.newPage();
  await signInThroughForm(page, "", "");
  await expect(page.locator("#email-error")).toBeVisible();
  await expect(page.locator("#password-error")).toBeVisible();
  await context.close();
});
bb("BB-01-04", "Boundary", "Percobaan login melebihi 5 kali per menit dari satu alamat", "Percobaan ke-6 ditolak sementara", async ({ browser }) => {
  const context = await newTestContext(browser);
  const page = await context.newPage();
  const attempt = () =>
    context.request.post("/api/auth/sign-in/email", {
      headers: { origin: "http://localhost:3000" },
      data: { email: SEED_ACCOUNTS.viewer, password: "salah-salah-salah" },
    });
  for (let i = 0; i < 5; i++) expect((await attempt()).status()).toBe(401);
  expect((await attempt()).status()).toBe(429);
  await page.close();
  await context.close();
});
bb("BB-01-05", "Akses role", "Membuka halaman workspace tanpa login", "Diarahkan ke halaman login", async ({ browser }) => {
  const context = await newTestContext(browser);
  const page = await context.newPage();
  for (const path of ["/dashboard", "/projects", "/planning", "/excel-integration/export"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await context.close();
});

// ---------- UC-02 RBAC, administrasi akun, audit ----------
async function asAdmin(browser: Parameters<typeof newTestContext>[0], run: (page: Page) => Promise<void>) {
  const context = await newTestContext(browser);
  const page = await context.newPage();
  await signInThroughForm(page, ADMIN_EMAIL, ADMIN_PASSWORD());
  await expect(page).toHaveURL(/\/dashboard$/);
  await run(page);
  await context.close();
}
bb("BB-02-01", "Valid", "Administrator membuat akun staff baru", "Akun tersimpan dan bisa langsung login", async ({ browser }) => {
  const email = `staff-${RUN.toLowerCase()}@estima.test`;
  await asAdmin(browser, async (page) => {
    await page.goto("/administration");
    await fill(page, { "adm-name": "Staff Uji", "adm-email": email, "adm-pass": seedPassword() });
    await page.locator('form button[type="submit"]').first().click();
    await expectFeedback(page, `Akun ${email} berhasil dibuat`);
  });
  const context = await newTestContext(browser);
  const page = await context.newPage();
  await signInThroughForm(page, email, seedPassword());
  await expect(page).toHaveURL(/\/dashboard$/);
  await context.close();
});
bb("BB-02-02", "Boundary", "Password akun baru 11 karakter (batas minimal 12)", "Ditolak dengan pesan minimal 12 karakter", async ({ browser }) => {
  await asAdmin(browser, async (page) => {
    await page.goto("/administration");
    await fill(page, { "adm-name": "Staff Uji", "adm-email": `pendek-${RUN.toLowerCase()}@estima.test`, "adm-pass": "12345678901" });
    await page.locator('form button[type="submit"]').first().click();
    await expect(page.getByText(/Password minimal 12 karakter/)).toBeVisible();
  });
});
bb("BB-02-03", "Invalid", "Membuat akun dengan email yang sudah terdaftar", "Ditolak, akun lama tidak berubah", async ({ browser }) => {
  await asAdmin(browser, async (page) => {
    await page.goto("/administration");
    await fill(page, { "adm-name": "Duplikat", "adm-email": SEED_ACCOUNTS.viewer, "adm-pass": seedPassword() });
    await page.locator('form button[type="submit"]').first().click();
    await expect(page.getByText(/sudah (terdaftar|digunakan)/i).first()).toBeVisible();
  });
});
bb("BB-02-04", "Akses role", "Setiap role mengetik URL modul di luar Matriks RACI", "Halaman menolak akses untuk semua role", async ({ browser }) => {
  await Promise.all(
    SEED_ROLES.map((role) =>
      as(browser, role, async (page) => {
        const allowed = new Set(getVisibleModules("member", role).map((m) => m.slug));
        for (const { slug } of modules.filter((m) => !allowed.has(m.slug))) {
          await page.goto(`/${slug}`);
          await expect(page.getByRole("heading", { level: 1 }), `${role} membuka /${slug}`).toHaveText("Akses modul ditolak");
        }
      })
    )
  );
});
bb("BB-02-05", "Valid", "Project Manager membuka Audit Trail dan mengunduh CSV", "Daftar event tampil dan CSV terunduh", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    await page.goto("/administration");
    await page.getByRole("button", { name: /Audit Trail/ }).click();
    const link = page.getByRole("link", { name: /CSV/ });
    await expect(link).toBeVisible();
    const response = await page.request.get((await link.getAttribute("href"))!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/csv");
  });
});
bb("BB-02-06", "Akses role", "Mengunduh Audit Trail global sebagai bukan administrator", "Ditolak dengan status 403", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    expect((await page.request.get("/api/audit/export")).status()).toBe(403);
  });
});

// ---------- UC-03 Master proyek ----------
bb("BB-03-01", "Valid", "Project Manager membuat proyek baru", "Proyek tersimpan dan menjadi workspace aktif", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    const code = `BB-${RUN}-A`;
    await createProject(page, code, isoDate(0), isoDate(60));
    await expectFeedback(page, "Proyek baru berhasil ditambahkan");
    await page.reload();
    await expect(row(page, code)).toBeVisible();
    await expect(page.locator("#workspace-project-switcher option:checked")).toContainText(code);
  });
});
bb("BB-03-02", "Invalid", "Tanggal selesai lebih awal dari tanggal mulai", "Ditolak dengan pesan tanggal", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    await createProject(page, `BB-${RUN}-X`, isoDate(10), isoDate(9));
    await expect(dialog(page).getByText(/tidak boleh lebih awal dari Start Date/)).toBeVisible();
  });
});
bb("BB-03-03", "Invalid", "Kode proyek yang sudah dipakai", "Ditolak dengan pesan kode sudah digunakan", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    await createProject(page, "prj-test-01", isoDate(0), isoDate(10));
    await expect(dialog(page).getByText(/Kode proyek sudah digunakan/)).toBeVisible();
  });
});
bb("BB-03-04", "Boundary", "Kode proyek 1 karakter (batas minimal 2)", "Ditolak dengan pesan minimal 2 karakter", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    await createProject(page, "B", isoDate(0), isoDate(10));
    await expect(dialog(page).getByText("Kode proyek minimal 2 karakter.")).toBeVisible();
  });
});
bb("BB-03-05", "Akses role", "Role selain Project Manager membuka daftar proyek", "Tombol buat dan edit proyek tidak tersedia", async ({ browser }) => {
  for (const role of ["supervisor", "viewer"] as const) {
    await as(browser, role, async (page) => {
      await page.goto("/projects");
      await expect(row(page, "PRJ-TEST-01")).toBeVisible();
      await expect(page.getByRole("button", { name: /Proyek Baru|Tambah Proyek|Buat Proyek/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Edit / })).toHaveCount(0);
    });
  }
});

// ---------- UC-04 Konfigurasi proyek ----------
bb("BB-04-01", "Valid", "Menyimpan siklus inspeksi yang sama dengan durasi proyek", "Konfigurasi tersimpan", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    const code = `BB-${RUN}-B`;
    await createProject(page, code, isoDate(0), isoDate(9));
    await expectFeedback(page, "Proyek baru berhasil ditambahkan");
    await page.goto(`/projects/${code}`);
    await page.locator("#cfg-cycle").fill("10");
    await page.getByRole("button", { name: /Simpan Konfigurasi/ }).click();
    await expectFeedback(page, "Konfigurasi dasar proyek berhasil disimpan");
    await page.reload();
    await expect(page.locator("#cfg-cycle")).toHaveValue("10");
  });
});
bb("BB-04-02", "Boundary", "Siklus inspeksi 1 hari lebih panjang dari durasi proyek", "Tidak bisa disimpan dan pesan durasi tampil", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    const code = `BB-${RUN}-C`;
    await createProject(page, code, isoDate(0), isoDate(9));
    await expectFeedback(page, "Proyek baru berhasil ditambahkan");
    await page.goto(`/projects/${code}`);
    await page.locator("#cfg-cycle").fill("11");
    await expect(page.locator("#cfg-cycle-hint")).toContainText("tidak boleh melebihi durasi proyek (10 hari)");
    await page.getByRole("button", { name: /Simpan Konfigurasi/ }).click();
    await page.reload();
    await expect(page.locator("#cfg-cycle")).toHaveValue("7");
  });
});
bb("BB-04-03", "Invalid", "Memendekkan proyek sampai di bawah siklus inspeksi", "Perubahan tanggal ditolak server", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    const code = `BB-${RUN}-D`;
    await createProject(page, code, isoDate(0), isoDate(9));
    await expectFeedback(page, "Proyek baru berhasil ditambahkan");
    await row(page, code).getByRole("button", { name: /^Edit / }).click();
    await fill(page, { "project-end": isoDate(2) });
    await submitDialog(page);
    await expect(dialog(page).getByText(/tidak boleh melebihi durasi proyek \(3 hari\)/)).toBeVisible();
  });
});
bb("BB-04-04", "Valid", "Menonaktifkan modul Punch List di konfigurasi proyek", "Modul hilang dari sidebar proyek itu", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    const code = `BB-${RUN}-E`;
    await createProject(page, code, isoDate(0), isoDate(30));
    await expectFeedback(page, "Proyek baru berhasil ditambahkan");
    await page.goto(`/projects/${code}`);
    await page.getByRole("checkbox", { name: /Punch/ }).uncheck();
    await page.getByRole("button", { name: /Simpan Konfigurasi/ }).click();
    await expectFeedback(page, "Konfigurasi dasar proyek berhasil disimpan");
    await page.goto("/dashboard");
    const nav = page.getByRole("navigation", { name: "Navigasi modul" });
    await expect(nav.locator('a[href="/quality"]')).toBeVisible();
    await expect(nav.locator('a[href="/punchlist"]')).toHaveCount(0);
    await page.goto("/punchlist");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Modul tidak aktif");
  });
});
bb("BB-04-05", "Akses role", "Project Control membuka konfigurasi proyek", "Konfigurasi hanya bisa dibaca", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await page.goto("/projects/PRJ-TEST-01");
    await expect(page.locator("#cfg-cycle")).toBeDisabled();
    await expect(page.getByRole("button", { name: /Simpan Konfigurasi/ })).toHaveCount(0);
  });
});
