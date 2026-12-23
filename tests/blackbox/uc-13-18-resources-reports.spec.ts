import { expect, test, type Page } from "@playwright/test";
import { RUN, as, bb, dialog, expectFeedback, fill, isoDate, projectId, row, submitDialog, switchProject } from "./helpers";

// ---------- UC-13 Manpower ----------
async function openTimesheet(page: Page) {
  await page.goto("/manpower");
  await page.getByRole("button", { name: /Timesheet & Rekap Manhour/ }).click();
}
async function fillTimesheet(page: Page, regular: string, overtime: string) {
  const person = await page.locator("#ts-person option", { hasText: "ERS-007" }).first().getAttribute("value");
  await fill(page, { "ts-person": person!, "ts-date": isoDate(0), "ts-reg": regular, "ts-ot": overtime });
}
bb("BB-13-01", "Valid", "Mendaftarkan personel baru", "Personel tampil di register", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await page.goto("/manpower");
    await page.getByRole("button", { name: "Tambah Personel", exact: true }).click();
    await fill(page, { "mp-code": `EMP-${RUN}`, "mp-name": "Personel Uji", "mp-pos": "Scaffolder", "mp-crew": "Crew Uji" });
    await submitDialog(page);
    await expectFeedback(page, "Personel baru berhasil didaftarkan");
    await expect(row(page, `EMP-${RUN}`)).toBeVisible();
  });
});
bb("BB-13-02", "Boundary", "Timesheet total 24,5 jam lalu tepat 24 jam sehari", "24,5 jam tidak bisa disimpan, 24 jam tersimpan", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openTimesheet(page);
    const submit = page.locator('form button[type="submit"]').first();
    await fillTimesheet(page, "16", "8.5");
    await expect(submit).toBeDisabled();
    await fillTimesheet(page, "16", "8");
    await submit.click();
    await expectFeedback(page, /[Tt]imesheet/);
  });
});
bb("BB-13-03", "Invalid", "Timesheet 0 jam", "Tidak bisa disimpan", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openTimesheet(page);
    await fillTimesheet(page, "0", "0");
    await expect(page.locator('form button[type="submit"]').first()).toBeDisabled();
  });
});

// ---------- UC-14 Material ----------
const available = async (page: Page, code: string) => {
  const text = await page.locator("#tx-material").locator("xpath=following-sibling::p").innerText();
  expect(text, code).toContain("Saldo tersedia");
  return {
    stock: Number(/Saldo tersedia: ([\d.,]+)/.exec(text)![1].replace(/\./g, "").replace(",", ".")),
    issued: Number(/Issued aktif: ([\d.,]+)/.exec(text)![1].replace(/\./g, "").replace(",", ".")),
  };
};
/** Tombol aksi mutasi (berikon), dibedakan dari filter riwayat yang teksnya sama. */
const movementButton = (page: Page, name: string) =>
  page.locator("button:has(svg)").filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) });
async function openTransaction(page: Page, button: string, code: string) {
  await page.goto("/materials");
  await movementButton(page, button).first().click();
  const value = await page.locator("#tx-material option", { hasText: code }).getAttribute("value");
  await page.locator("#tx-material").selectOption(value!);
  return available(page, code);
}
bb("BB-14-01", "Valid", "Supervisor mengajukan permintaan material", "Permintaan tercatat, saldo stok tidak berubah", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    const before = await openTransaction(page, "Ajukan Permintaan", "MAT-006");
    await page.locator("#tx-work-item").selectOption({ index: 1 });
    await page.locator("#tx-qty").fill("5");
    await submitDialog(page);
    await expect(dialog(page)).toHaveCount(0);
    expect(await openTransaction(page, "Ajukan Permintaan", "MAT-006")).toEqual(before);
  });
});
bb("BB-14-02", "Boundary", "Issue 1 unit di atas saldo lalu tepat sebesar saldo", "Melebihi saldo ditolak, tepat saldo diterima dan stok menjadi 0", async ({ browser }) => {
  await as(browser, "warehouse", async (page) => {
    const { stock } = await openTransaction(page, "Issue", "MAT-005");
    await page.locator("#tx-qty").fill(String(stock + 1));
    await expect(dialog(page).locator('button[type="submit"]')).toBeDisabled();
    await page.locator("#tx-qty").fill(String(stock));
    await submitDialog(page);
    await expect(dialog(page)).toHaveCount(0);
    expect((await openTransaction(page, "Issue", "MAT-005")).stock).toBe(0);
  });
});
bb("BB-14-03", "Invalid", "Return melebihi qty issued aktif", "Ditolak", async ({ browser }) => {
  await as(browser, "warehouse", async (page) => {
    const { issued } = await openTransaction(page, "Return", "MAT-008");
    await page.locator("#tx-qty").fill(String(issued + 1));
    await expect(dialog(page).locator('button[type="submit"]')).toBeDisabled();
  });
});
bb("BB-14-04", "Akses role", "Warehouse mengelola register stok material", "Warehouse bisa menambah material", async ({ browser }) => {
  await as(browser, "warehouse", async (page) => {
    await page.goto("/materials");
    await page.getByRole("button", { name: "Tambah Material" }).click({ timeout: 5_000 });
    await fill(page, { "mat-code": `MAT-${RUN}`, "mat-name": "Material Uji", "mat-wh": "WH-Main" });
    await submitDialog(page);
    await expectFeedback(page, "Material baru berhasil ditambahkan");
  });
});
bb("BB-14-05", "Akses role", "Supervisor membuka mutasi gudang", "Tidak ada tombol Issue dan Return", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await page.goto("/materials");
    await expect(page.getByRole("button", { name: "Ajukan Permintaan" })).toBeVisible();
    await expect(movementButton(page, "Issue")).toHaveCount(0);
    await expect(movementButton(page, "Return")).toHaveCount(0);
  });
});

// ---------- UC-15 Import Excel ----------
test.describe("UC-15", () => {
  test.skip(true, "Import Excel 5 tahap (SCRUM-71 sampai SCRUM-74) belum ada di branch ini.");
  bb("BB-15-01", "Valid", "Import workbook 5 tahap sampai commit", "Progress masuk berstatus Diajukan", async () => {});
  bb("BB-15-02", "Invalid", "Import berisi Work Item yang tidak dikenal", "Baris ditandai Invalid dan commit ditahan", async () => {});
});

// ---------- UC-16 Export Excel ----------
bb("BB-16-01", "Valid", "Mengunduh keempat template laporan progress", "Setiap file .xlsx terunduh dan tercatat di riwayat export", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    const id = await projectId(page);
    for (const template of ["weekly", "monthly", "weighted", "full"]) {
      const response = await page.request.get(`/api/reports/progress?projectId=${id}&template=${template}`);
      expect(response.status(), template).toBe(200);
      expect((await response.body()).subarray(0, 2).toString(), template).toBe("PK");
    }
    await page.goto("/excel-integration/export");
    await expect(page.getByText("Riwayat export")).toBeVisible();
    await expect(page.getByText("Putri Project Control").nth(1)).toBeVisible();
  });
});
bb("BB-16-02", "Valid", "Mengunduh contoh workbook import dari tombol halaman", "File berisi kode proyek aktif terunduh", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await page.goto("/excel-integration/export");
    const download = page.waitForEvent("download");
    await page.getByTestId("import-sample-xlsx").click();
    expect((await download).suggestedFilename()).toMatch(/PRJ-TEST-01.*\.xlsx$/);
  });
});
bb("BB-16-03", "Invalid", "Meminta template yang tidak dikenal", "Ditolak dengan status 400", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    const id = await projectId(page);
    expect((await page.request.get(`/api/reports/progress?projectId=${id}&template=harian`)).status()).toBe(400);
  });
});
bb("BB-16-04", "Akses role", "Supervisor memanggil URL export langsung", "Ditolak dengan status 403", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    const id = await projectId(page);
    expect((await page.request.get(`/api/reports/progress?projectId=${id}&template=full`)).status()).toBe(403);
    expect((await page.request.get(`/api/excel/sample-workbook?projectId=${id}`)).status()).toBe(403);
  });
});

// ---------- UC-17 Dashboard ----------
bb("BB-17-01", "Valid", "Membuka Dashboard proyek aktif", "Approved Actual vs Planned dan Pending Review tampil terpisah", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await page.goto("/dashboard");
    for (const title of ["Approved Actual vs Planned", "Pending Review", "Manhour", "POB", "Pending inspeksi", "Punch List terbuka"]) {
      await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    }
  });
});
bb("BB-17-02", "Akses role", "Management membuka Dashboard", "Ringkasan lintas proyek tampil untuk kedua proyek", async ({ browser }) => {
  await as(browser, "management", async (page) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Progress per proyek" })).toBeVisible();
    await expect(row(page, "PRJ-TEST-01")).toBeVisible();
    await expect(row(page, "PRJ-TEST-02")).toBeVisible();
  });
});
bb("BB-17-03", "Invalid", "Mencari data yang tidak ada di Semua Modul", "Pesan tidak ditemukan, halaman tidak error", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await page.goto("/dashboard");
    await page.getByRole("searchbox").last().fill("zzz-tidak-ada");
    await expect(page.getByText(/[Tt]idak ada/).first()).toBeVisible();
  });
});

// ---------- UC-18 Reports & rekap biaya ----------
bb("BB-18-01", "Valid", "Membuka rekap biaya proyek dengan tarif terisi", "Biaya manpower dan material tampil dalam Rupiah", async ({ browser }) => {
  await as(browser, "management", async (page) => {
    await switchProject(page, "PRJ-TEST-01");
    await page.goto("/reports");
    await expect(page.locator('section[aria-labelledby="cost-recap-heading"]')).toContainText(/Rp\s?\d/);
  });
});
bb("BB-18-02", "Boundary", "Membuka rekap biaya proyek yang tarifnya kosong", "Tertulis Belum tersedia, bukan Rp0", async ({ browser }) => {
  await as(browser, "management", async (page) => {
    await switchProject(page, "PRJ-TEST-02");
    await page.goto("/reports");
    const recap = page.locator('section[aria-labelledby="cost-recap-heading"]');
    await expect(recap).toContainText("Belum tersedia");
    await expect(recap).not.toContainText(/Rp\s?0\b/);
  });
});
bb("BB-18-03", "Valid", "Mengunduh Scaffold Register Report", "CSV terunduh dengan ScaffTag yang sama seperti di layar", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await page.goto("/reports");
    const download = page.waitForEvent("download");
    await page.locator("div", { hasText: /^Scaffold Register Report/ }).last().locator("xpath=ancestor::div[.//button][1]").getByRole("button").first().click();
    const stream = await (await download).createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).toString("utf8")).toMatch(/SCF-001.*(GREEN|YELLOW|RED|NONE)/);
  });
});
