import { expect, type Page } from "@playwright/test";
import { RUN, as, bb, dialog, expectFeedback, fill, isoDate, row, submitDialog } from "./helpers";

const EVIDENCE = "https://example.com/evidence.jpg";

// ---------- UC-05 WBS & Work Item ----------
async function addNode(page: Page, code: string, parent?: string) {
  await page.goto("/wbs");
  if (parent) {
    const value = await page.locator("#wbs-parent option", { hasText: parent }).first().getAttribute("value");
    await page.locator("#wbs-parent").selectOption(value!);
  }
  await fill(page, { "wbs-code": code, "wbs-name": `Node uji ${code}` });
  await page.getByRole("button", { name: "Tambah Node WBS" }).click();
}
async function addWorkItem(page: Page, code: string, contractQty: string) {
  await page.goto("/wbs");
  await page.getByRole("button", { name: /Work Items Kontrak/ }).click();
  const parent = await page.locator("#wi-wbs option", { hasText: "WP-SCF-01" }).first().getAttribute("value");
  await fill(page, { "wi-wbs": parent!, "wi-code": code, "wi-desc": `Work item uji ${code}`, "wi-contract": contractQty, "wi-wf": "1" });
  await page.locator('form button[type="submit"]').first().click();
}
bb("BB-05-01", "Valid", "Menambah node WBS dan sub-node", "Node tersimpan di bawah induknya", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await addNode(page, `BB${RUN}1`);
    await expect(row(page, `BB${RUN}1`)).toBeVisible();
    await addNode(page, `BB${RUN}2`, `BB${RUN}1`);
    await expect(row(page, `BB${RUN}2`)).toContainText(`Induk: BB${RUN}1`);
  });
});
bb("BB-05-02", "Invalid", "Kode WBS yang sudah ada di proyek", "Ditolak dengan pesan kode sudah digunakan", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await addNode(page, "WP-SCF-01");
    await expect(page.getByText(/sudah (digunakan|terdaftar|ada)/i).first()).toBeVisible();
  });
});
bb("BB-05-03", "Valid", "Menambah Work Item kontrak", "Work Item tersimpan", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await addWorkItem(page, `WI-${RUN}`, "100");
    await expect(row(page, `WI-${RUN}`)).toBeVisible();
  });
});
bb("BB-05-04", "Boundary", "Contract Qty bernilai 0", "Ditolak, Work Item tidak tersimpan", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await addWorkItem(page, `WI-${RUN}-0`, "0");
    await page.waitForTimeout(500);
    await page.goto("/wbs");
    await page.getByRole("button", { name: /Work Items Kontrak/ }).click();
    await expect(page.getByText(`WI-${RUN}-0`)).toHaveCount(0);
  });
});
bb("BB-05-05", "Invalid", "Menghapus node yang masih punya sub-node atau Work Item", "Penghapusan tidak tersedia", async ({ browser }) => {
  await as(browser, "manager", async (page) => {
    await page.goto("/wbs");
    await expect(page.getByRole("button", { name: "Hapus A100" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Hapus A100" })).toBeDisabled();
  });
});

// ---------- UC-06 Planning ----------
async function addActivity(page: Page, code: string, start: string, finish: string) {
  await page.goto("/planning");
  await page.getByRole("button", { name: "Tambah Aktivitas", exact: true }).click();
  await fill(page, {
    "pln-code": code, "pln-name": `Aktivitas uji ${code}`, "pln-area": "Unit 100", "pln-wp": "WP-SCF-01",
    "pln-weight": "5", "pln-pstart": start, "pln-pfin": finish,
  });
  await submitDialog(page);
}
bb("BB-06-01", "Valid", "Menambah aktivitas rencana", "Aktivitas tampil di master schedule", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await addActivity(page, `ACT-${RUN}`, isoDate(0), isoDate(7));
    await expectFeedback(page, "Aktivitas baru berhasil ditambahkan");
    await expect(row(page, `ACT-${RUN}`)).toBeVisible();
  });
});
bb("BB-06-02", "Invalid", "Planned finish lebih awal dari planned start", "Ditolak dengan pesan tanggal", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await addActivity(page, `ACT-${RUN}-X`, isoDate(7), isoDate(0));
    await expect(dialog(page).getByText(/finish.*(sebelum|lebih awal|setelah)|tidak boleh/i).first()).toBeVisible();
  });
});

// ---------- UC-07 Pengajuan progress ----------
async function openSubmit(page: Page, item: string) {
  await page.goto("/planning");
  await row(page, item).getByRole("button", { name: "Ajukan" }).click();
  await expect(dialog(page)).toBeVisible();
}
async function fillProgress(page: Page, qty: string, evidence = EVIDENCE) {
  const form = dialog(page);
  await form.locator('[name="qtyThisPeriod"]').fill(qty);
  await form.locator('[name="evidenceUrl"]').fill(evidence);
}
bb("BB-07-01", "Valid", "Supervisor mengajukan progress dengan evidence", "Tercatat sebagai Pending, Approved tidak berubah", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await page.goto("/planning");
    const cells = row(page, "WI-INS-202").locator("td");
    const approved = await cells.nth(2).innerText();
    const pending = Number(await cells.nth(3).innerText());
    await openSubmit(page, "WI-INS-202");
    await fillProgress(page, "2");
    await submitDialog(page);
    await expectFeedback(page, /WI-INS-202 \(2 m2\) diajukan/);
    await expect(cells.nth(3)).toHaveText(String(pending + 2));
    await expect(cells.nth(2)).toHaveText(approved);
  });
});
bb("BB-07-02", "Boundary", "Qty periode ini 0", "Ditolak dengan pesan harus lebih besar dari 0", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openSubmit(page, "WI-INS-202");
    await fillProgress(page, "0");
    await submitDialog(page);
    await expect(dialog(page).getByText("Qty periode ini harus lebih besar dari 0.")).toBeVisible();
  });
});
bb("BB-07-03", "Invalid", "Pengajuan tanpa tautan evidence", "Ditolak sesuai calculation rule", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await openSubmit(page, "WI-INS-202");
    await fillProgress(page, "1", "");
    await submitDialog(page);
    await expect(dialog(page).getByText(/evidence wajib diisi/)).toBeVisible();
  });
});
bb("BB-07-04", "Boundary", "Qty tepat menghabiskan sisa Contract Qty, lalu 0,01 di atasnya", "Tepat sisa diterima tanpa klasifikasi, di atasnya wajib klasifikasi overrun", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    // WI-SCF-103: contract 260, approved 91, pending 26, sisa 143.
    await openSubmit(page, "WI-SCF-103");
    await fillProgress(page, "143");
    await expect(dialog(page).locator('[name="overrunClassification"]')).toHaveCount(0);
    await fillProgress(page, "143.01");
    await expect(dialog(page).locator('[name="overrunClassification"]')).toBeVisible();
    await submitDialog(page);
    await expect(dialog(page).getByText(/Pilih klasifikasi overrun/)).toBeVisible();
  });
});
bb("BB-07-05", "Invalid", "Work Item berstatus On Hold", "Tombol Ajukan tidak aktif", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await page.goto("/planning");
    await expect(row(page, "WI-CLD-302").getByRole("button", { name: "Ajukan" })).toBeDisabled();
  });
});

// ---------- UC-08 Review progress ----------
const queueItem = (page: Page, item: string) => page.locator("li", { hasText: item }).filter({ hasText: "Qty diajukan" }).first();
bb("BB-08-01", "Valid", "Project Control menyetujui pengajuan", "Qty pindah dari Pending ke Approved Actual", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await page.goto("/planning");
    const cells = row(page, "WI-SCF-102").locator("td");
    const approved = Number(await cells.nth(2).innerText());
    const pending = Number(await cells.nth(3).innerText());
    const text = await queueItem(page, "WI-SCF-102").innerText();
    const qty = Number(/Qty diajukan: ([\d.]+)/.exec(text)![1]);
    await queueItem(page, "WI-SCF-102").getByRole("button", { name: "Setujui" }).click();
    await expect(cells.nth(2)).toHaveText(String(approved + qty));
    await expect(cells.nth(3)).toHaveText(String(pending - qty));
  });
});
bb("BB-08-02", "Boundary", "Mengembalikan pengajuan dengan catatan 2 lalu 3 karakter", "2 karakter tidak bisa dikirim, 3 karakter diterima", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    await page.goto("/planning");
    const entry = queueItem(page, "WI-INS-103");
    await entry.getByRole("button", { name: "Kembalikan" }).click();
    await entry.locator("textarea").fill("ab");
    await expect(entry.getByRole("button", { name: "Kirim Pengembalian" })).toBeDisabled();
    await entry.locator("textarea").fill("abc");
    await entry.getByRole("button", { name: "Kirim Pengembalian" }).click();
    await expect(queueItem(page, "WI-INS-103")).toHaveCount(0);
  });
});
bb("BB-08-03", "Akses role", "Supervisor membuka antrian review", "Antrian terlihat tanpa tombol keputusan", async ({ browser }) => {
  await as(browser, "supervisor", async (page) => {
    await page.goto("/planning");
    await expect(page.getByText(/Hanya .* yang dapat memutuskan/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Setujui" })).toHaveCount(0);
  });
});
