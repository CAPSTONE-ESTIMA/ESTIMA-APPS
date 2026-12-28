import { expect, type Page } from "@playwright/test";
import * as XLSX from "xlsx";
import { RUN, as, bb, expectFeedback, isoDate, row } from "./helpers";

const HEADER = ["TAG NO", "Equipment No", "Description", "Contract Qty", "Qty Done", "UOM", "Date", "Remarks"];

function workbook(rows: [string, number][]) {
  const wb = XLSX.utils.book_new();
  const data = rows.map(([code, qty]) => [code, "TAG-UJI", "Baris uji import", "", qty, "m2", isoDate(0), "Uji black box"]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADER, ...data]), "Progress");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
async function upload(page: Page, name: string, rows: [string, number][]) {
  await page.goto("/excel-integration");
  await page.locator("#stg-profile").selectOption("preset-standard");
  await page.locator("#excel-staging-file-input").setInputFiles({
    name, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: workbook(rows),
  });
}
async function quantities(page: Page, code: string) {
  await page.goto("/planning");
  const cells = row(page, code).locator("td");
  return { approved: await cells.nth(2).innerText(), pending: Number(await cells.nth(3).innerText()) };
}

bb("BB-15-01", "Valid", "Import workbook 5 tahap sampai commit", "Progress masuk berstatus Diajukan", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    const before = await quantities(page, "WI-INS-202");
    const file = `import-valid-${RUN}.xlsx`;
    await upload(page, file, [["WI-INS-202", 3]]);
    await expectFeedback(page, /lulus validasi Tahap 3–4 \(1 baris Valid/);
    await page.locator("#commit-period-label").fill(`UJI-${RUN}`);
    await page.locator("#commit-evidence-url").fill("https://drive.google.com/file/d/contoh-uji/view");
    await page.getByRole("button", { name: "Commit Atomik (1 Baris)" }).click();
    await expectFeedback(page, /Commit Atomik Tahap 5 berhasil: 1 entri progress/);
    await expect(row(page, file)).toContainText(/Submitted \(Diajukan\)/i);
    expect(await quantities(page, "WI-INS-202")).toEqual({ approved: before.approved, pending: before.pending + 3 });
  });
});
bb("BB-15-02", "Invalid", "Import berisi Work Item yang tidak dikenal", "Baris ditandai Invalid dan commit ditahan", async ({ browser }) => {
  await as(browser, "project_control", async (page) => {
    const before = await quantities(page, "WI-INS-202");
    await upload(page, `import-invalid-${RUN}.xlsx`, [["WI-INS-202", 1], [`WI-TIDAK-ADA-${RUN}`, 1]]);
    await expectFeedback(page, /1 baris Invalid.*Commit ditahan/);
    await expect(page.getByText(new RegExp(`Work Item \\[WI-TIDAK-ADA-${RUN}\\] tidak ditemukan`)).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Commit Batch Ditahan" })).toBeDisabled();
    expect(await quantities(page, "WI-INS-202")).toEqual(before);
  });
});
