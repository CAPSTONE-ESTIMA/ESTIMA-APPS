// Ubah laporan JSON Playwright dari suite Black Box menjadi tabel Markdown.
//
//   PLAYWRIGHT_JSON_OUTPUT_NAME=blackbox.json npm run test:blackbox -- --reporter=json
//   node scripts/blackbox-report.mjs blackbox.json docs/testing/black-box-hasil.md
import { readFileSync, writeFileSync } from "node:fs";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Pemakaian: node scripts/blackbox-report.mjs <laporan.json> <hasil.md>");

const USE_CASES = {
  "01": "Autentikasi pengguna", "02": "RBAC, akun, dan audit trail", "03": "Master proyek", "04": "Konfigurasi proyek",
  "05": "WBS dan Work Item", "06": "Perencanaan aktivitas", "07": "Pengajuan progress", "08": "Review progress",
  "09": "Scaffolding", 10: "Insulation", 11: "QA/QC", 12: "Punch List", 13: "Manpower", 14: "Material dan mutasi gudang",
  15: "Import Excel", 16: "Export Excel", 17: "Dashboard", 18: "Reports dan rekap biaya",
};
const RESULT = {
  expected: ["Sesuai harapan", "Lulus"],
  unexpected: ["Tidak sesuai harapan", "Gagal"],
  flaky: ["Tidak konsisten", "Gagal"],
  skipped: ["Belum dapat diuji", "Tertunda"],
};

const report = JSON.parse(readFileSync(input, "utf8"));
const specs = [];
const collect = (suite) => {
  specs.push(...(suite.specs ?? []));
  (suite.suites ?? []).forEach(collect);
};
report.suites.forEach(collect);

const cases = specs
  .map((spec) => {
    const [id, ...title] = spec.title.split(" ");
    const [run] = spec.tests;
    const note = (type) => run.annotations.find((a) => a.type === type)?.description ?? "";
    return { id, scenario: title.join(" "), kind: note("kind"), expected: note("expected"), status: run.status };
  })
  .sort((a, b) => a.id.localeCompare(b.id));

const count = (status) => cases.filter((c) => c.status === status).length;
const tanggal = new Date(report.stats.startTime).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" });
const lines = [
  "# Hasil Black Box Testing ESTIMA",
  "",
  "Berkas ini dibuat oleh `scripts/blackbox-report.mjs`. Jangan diubah manual.",
  "",
  `Waktu eksekusi: ${tanggal} WIB`,
  "",
  "| Skenario | Lulus | Gagal | Tertunda |",
  "| ---: | ---: | ---: | ---: |",
  `| ${cases.length} | ${count("expected")} | ${count("unexpected") + count("flaky")} | ${count("skipped")} |`,
];
for (const uc of [...new Set(cases.map((c) => c.id.split("-")[1]))]) {
  lines.push("", `## UC-${uc} ${USE_CASES[uc] ?? ""}`, "", "| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |", "| --- | --- | --- | --- | --- | --- |");
  for (const c of cases.filter((item) => item.id.split("-")[1] === uc)) {
    const [actual, status] = RESULT[c.status];
    lines.push(`| ${c.id} | ${c.kind} | ${c.scenario} | ${c.expected} | ${actual} | ${status} |`);
  }
}
writeFileSync(output, `${lines.join("\n")}\n`);
console.log(`${cases.length} skenario ditulis ke ${output}`);
