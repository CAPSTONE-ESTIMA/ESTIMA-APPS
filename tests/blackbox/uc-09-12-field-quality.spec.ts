import { expect, type Page } from "@playwright/test";
import { RUN, as, bb, dialog, expectFeedback, fill, isoDate, row, submitDialog } from "./helpers";

// ---------- UC-09 Scaffolding ----------
async function openScaffold(page: Page, values: Record<string, string>) {
  await page.goto("/scaffolding");
  await page.getByRole("button", { name: "Tambah Scaffold" }).click();
  await fill(page, { "scf-area": "Unit 100", "scf-location": "EL +5.000", "scf-requester": "Supervisor Uji", "scf-len": "4", "scf-wid": "2", "scf-hei": "6", ...values });
}
bb("BB-09-01", "Valid", "Menambah scaffold 4 x 2 x 6 m dengan tanggal inspeksi terakhir", "Volume 48 m³ dan inspeksi berikutnya 7 hari kemudian", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openScaffold(page, { "scf-code": `SCF-${RUN}`, "scf-last-insp": isoDate(0) });
    await submitDialog(page);
    await expectFeedback(page, "Unit scaffold baru berhasil disimpan");
    await expect(row(page, `SCF-${RUN}`)).toContainText("48 m³");
    await expect(row(page, `SCF-${RUN}`)).toContainText(isoDate(7));
  });
});
bb("BB-09-02", "Boundary", "Panjang scaffold 0 m", "Ditolak dengan pesan panjang harus > 0", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openScaffold(page, { "scf-code": `SCF-${RUN}-0`, "scf-len": "0" });
    await submitDialog(page);
    await expect(dialog(page).getByText("Panjang harus > 0")).toBeVisible();
  });
});
bb("BB-09-03", "Invalid", "Scaffold ID yang sudah terdaftar", "Ditolak dengan pesan kode sudah digunakan", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openScaffold(page, { "scf-code": "SCF-001" });
    await submitDialog(page);
    await expect(dialog(page).getByText(/sudah (digunakan|terdaftar|ada)/i)).toBeVisible();
  });
});
bb("BB-09-04", "Valid", "Mengubah lifecycle ke Ready for Use", "ScaffTag otomatis menjadi GREEN", async ({ browser }) => {
  await as(browser, "inspector", async (page) => {
    await page.goto("/scaffolding");
    await row(page, "SCF-017").locator("select").first().selectOption("ready_for_use");
    await expectFeedback(page, /SCF-017.*GREEN/);
    await expect(row(page, "SCF-017").getByTitle("Green — Ready for Use")).toBeVisible();
  });
});
bb("BB-09-05", "Akses role", "Supervisor mencari tombol hapus scaffold", "Hapus hanya tersedia untuk Project Manager", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await page.goto("/scaffolding");
    await expect(page.getByRole("button", { name: /^Hapus/ })).toHaveCount(0);
  });
  await as(browser, "manager", async (page) => {
    await page.goto("/scaffolding");
    await expect(page.getByRole("button", { name: /^Hapus/ }).first()).toBeVisible();
  });
});

// ---------- UC-10 Insulation ----------
async function openInsulation(page: Page, values: Record<string, string>) {
  await page.goto("/insulation");
  await page.getByRole("button", { name: "Tambah Work Item", exact: true }).click();
  await fill(page, { "ins-category": "vessel", "ins-area": "Unit 100", "ins-wp": "WP-INS-01", "ins-equip": "V-999", "ins-mat": "Rockwool", "ins-thick": "50", "ins-clad": "Aluminium 0.7 mm", "ins-qty": "12", ...values });
}
bb("BB-10-01", "Valid", "Menambah item insulasi vessel", "Item tampil di register", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openInsulation(page, { "ins-code": `INS-${RUN}` });
    await submitDialog(page);
    await expectFeedback(page, "Work item insulasi baru berhasil disimpan");
    await expect(row(page, `INS-${RUN}`)).toBeVisible();
  });
});
bb("BB-10-02", "Invalid", "Kategori pipa tanpa diameter luar", "Ditolak dengan pesan OD pipa wajib", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openInsulation(page, { "ins-code": `INS-${RUN}-X`, "ins-category": "piping" });
    await submitDialog(page);
    await expect(dialog(page).getByText(/OD pipa \(mm\) wajib/)).toBeVisible();
  });
});
bb("BB-10-03", "Boundary", "Ketebalan 1001 mm lalu 1000 mm (batas maksimal 1000)", "1001 ditolak, 1000 diterima", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openInsulation(page, { "ins-code": `INS-${RUN}-T`, "ins-thick": "1001" });
    await submitDialog(page);
    await expect(dialog(page).getByText("Ketebalan maksimal 1000 mm.")).toBeVisible();
    await fill(page, { "ins-thick": "1000" });
    await submitDialog(page);
    await expectFeedback(page, "Work item insulasi baru berhasil disimpan");
  });
});

// ---------- UC-11 QA/QC ----------
async function openQa(page: Page, values: Record<string, string>) {
  await page.goto("/quality");
  await page.getByRole("button", { name: "Tambah RFI / NCR" }).click();
  await fill(page, { "qa-title": "Inspeksi uji black box", "qa-ref": "SCF-001", "qa-area": "Unit 100", "qa-insp": "Inspector Uji", "qa-date": isoDate(0), ...values });
}
bb("BB-11-01", "Valid", "Inspector mencatat RFI untuk scaffold", "RFI tampil dengan ScaffTag unit yang dirujuk", async ({ browser }) => {
  await as(browser, "inspector", async (page) => {
    await openQa(page, { "qa-code": `RFI-${RUN}` });
    await submitDialog(page);
    await expectFeedback(page, "Dokumen QA/QC baru berhasil disimpan");
    await expect(row(page, `RFI-${RUN}`)).toContainText(/SCF-001\s*(GREEN|YELLOW|RED|NONE)/);
  });
});
bb("BB-11-02", "Boundary", "Judul inspeksi 2 karakter (batas minimal 3)", "Ditolak dengan pesan minimal 3 karakter", async ({ browser }) => {
  await as(browser, "inspector", async (page) => {
    await openQa(page, { "qa-code": `RFI-${RUN}-X`, "qa-title": "ab" });
    await submitDialog(page);
    await expect(dialog(page).getByText(/Judul inspeksi \/ NCR minimal 3 karakter/)).toBeVisible();
  });
});
bb("BB-11-03", "Valid", "Mengubah hasil inspeksi Pending menjadi Passed", "Hasil tersimpan setelah halaman dimuat ulang", async ({ browser }) => {
  await as(browser, "inspector", async (page) => {
    await page.goto("/quality");
    await row(page, "QI-007").locator("select").first().selectOption("passed");
    await expect(page.getByRole("status").first()).toBeVisible();
    await page.reload();
    await expect(row(page, "QI-007").locator("select").first()).toHaveValue("passed");
  });
});

// ---------- UC-12 Punch List ----------
async function openPunch(page: Page, values: Record<string, string>) {
  await page.goto("/punchlist");
  await page.getByRole("button", { name: "Tambah Punch Item" }).click();
  await fill(page, { "pl-area": "Unit 100", "pl-ref": "INS-001", "pl-desc": "Sealant cladding retak", "pl-pic": "Supervisor Uji", "pl-due": isoDate(3), ...values });
}
bb("BB-12-01", "Valid", "Temuan dicatat Inspector, dikerjakan Supervisor, diverifikasi Inspector", "Status akhir Closed setelah verifikasi", async ({ browser }) => {
  const code = `PL-${RUN}`;
  await as(browser, "inspector", async (page) => {
    await openPunch(page, { "pl-code": code });
    const assignee = await page.locator("#pl-assignee option", { hasText: "Sutrisno" }).getAttribute("value");
    await fill(page, { "pl-assignee": assignee!, "pl-status": "assigned" });
    await submitDialog(page);
    await expectFeedback(page, "Punch item baru berhasil disimpan");
  });
  await as(browser, "supervisor", async (page) => {
    await page.goto("/punchlist");
    await page.getByTestId(`punch-rework-${code}`).click();
    await page.locator("#punch-note").fill("Sealant sudah diaplikasikan ulang.");
    await page.getByTestId("punch-note-submit-rework").click();
    await expectFeedback(page, `Rework ${code} dikirim`);
  });
  await as(browser, "inspector", async (page) => {
    await page.goto("/punchlist");
    await page.getByTestId(`punch-verify-${code}`).click();
    await dialog(page).getByRole("button", { name: "Close (Verified)" }).click();
    await expectFeedback(page, `Punch ${code} diverifikasi & closed`);
    await expect(page.getByTestId(`punch-closed-${code}`)).toBeVisible();
  });
});
bb("BB-12-02", "Boundary", "Deskripsi temuan 4 karakter (batas minimal 5)", "Ditolak dengan pesan minimal 5 karakter", async ({ browser }) => {
  await as(browser, "inspector", async (page) => {
    await openPunch(page, { "pl-code": `PL-${RUN}-X`, "pl-desc": "abcd" });
    await submitDialog(page);
    await expect(dialog(page).getByText("Deskripsi temuan minimal 5 karakter.")).toBeVisible();
  });
});
bb("BB-12-03", "Invalid", "Menutup temuan langsung dari pilihan status", "Pilihan Closed tidak tersedia tanpa verifikasi", async ({ browser }) => {
  await as(browser, "inspector", async (page) => {
    await page.goto("/punchlist");
    await expect(page.getByLabel("Ubah status PL-011").locator('option[value="closed"]')).toHaveCount(0);
  });
});
bb("BB-12-04", "Akses role", "Supervisor membuka Punch List", "Tidak ada tombol tambah maupun verifikasi", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await page.goto("/punchlist");
    await expect(row(page, "PL-001")).toBeVisible();
    await expect(page.getByRole("button", { name: "Tambah Punch Item" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Verifikasi" })).toHaveCount(0);
  });
});
