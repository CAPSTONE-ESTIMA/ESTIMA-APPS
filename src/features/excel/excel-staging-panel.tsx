"use client";

import { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Hash,
  ShieldCheck,
  Table2,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ProjectSummary } from "@/features/project/schema";
import {
  downloadSampleWorkbookForProfile,
  stageSpreadsheetFile,
} from "@/lib/excel-staging";
import {
  PROJECT_SHELL_REFERENCE_PROFILE,
  STANDARD_TEMPLATE_PROFILE,
  isShellProject,
  type ExcelImportProfileItem,
  type ExcelStagingResult,
  type ParsedExcelImportProfileInput,
} from "./schema";

interface ExcelStagingPanelProps {
  activeProject: ProjectSummary;
  profiles: ExcelImportProfileItem[];
  canWrite: boolean;
  onFeedback: (fb: { type: "success" | "error"; text: string } | null) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExcelStagingPanel({
  activeProject,
  profiles,
  canWrite,
  onFeedback,
}: ExcelStagingPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isShell = isShellProject(activeProject);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    profiles[0]?.id ?? (isShell ? "preset-shell" : "preset-standard")
  );
  const [isReading, setIsReading] = useState(false);
  const [staging, setStaging] = useState<ExcelStagingResult | null>(null);
  // File disimpan supaya pengguna bisa ganti sheet tanpa memilih file ulang.
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const activeProfile: ParsedExcelImportProfileInput = useMemo(() => {
    const found = profiles.find((p) => p.id === selectedProfileId);
    if (found) {
      return {
        name: found.name,
        version: found.version,
        sheetName: found.sheetName,
        headerRow: found.headerRow,
        dataStartRow: found.dataStartRow,
        dateFormat: found.dateFormat,
        columnMapping: found.columnMapping,
        layout: found.layout,
      };
    }
    return selectedProfileId === "preset-shell" ? PROJECT_SHELL_REFERENCE_PROFILE : STANDARD_TEMPLATE_PROFILE;
  }, [profiles, selectedProfileId]);

  const mappedColumnsSummary = useMemo(() => {
    const mapped = Object.values(activeProfile.columnMapping).filter((c) => c.trim()).length;
    return { matched: mapped - (staging?.missingFields.length ?? 0), total: mapped };
  }, [staging, activeProfile]);

  function changeProfile(id: string) {
    setSelectedProfileId(id);
    // Preview lama dibuat dengan mapping lain, jadi tidak boleh tetap tampil.
    setStaging(null);
    setStagedFile(null);
    onFeedback(null);
  }

  async function processSelectedFile(file: File | undefined, sheetName?: string) {
    if (!file) return;
    onFeedback(null);
    setIsReading(true);

    try {
      const result = await stageSpreadsheetFile(file, activeProfile, sheetName);
      setStaging(result);
      setStagedFile(file);
      onFeedback({
        type: "success",
        text: `File "${result.fileName}" sheet ${result.sheetUsed} berhasil dipetakan ke area staging (${result.rows.length} baris, SHA-256 terhitung). Data produksi di database belum berubah.`,
      });
    } catch (err) {
      setStaging(null);
      setStagedFile(null);
      const msg = err instanceof Error ? err.message : "Gagal membaca file spreadsheet.";
      onFeedback({ type: "error", text: msg });
    } finally {
      setIsReading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleClearStaging() {
    setStaging(null);
    setStagedFile(null);
    setCopiedHash(false);
    onFeedback(null);
  }

  async function handleCopyChecksum() {
    if (!staging) return;
    try {
      await navigator.clipboard.writeText(staging.checksumSha256);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      // Ignore clipboard failure in non-HTTPS environments
    }
  }

  return (
    <div className="space-y-6">
      {/* Stage 1 & 2 Controls */}
      <div className="grid gap-6 xl:grid-cols-[400px_1fr]">
        {/* Stage 1: Profile & File Upload */}
        <section className="h-fit space-y-4 rounded-md border border-border bg-white p-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Upload className="size-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                Tahap 1–2: Upload ke Area Staging
              </h2>
            </div>
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">
              No Macro Exec
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="stg-profile"
                className="mb-1 block text-xs font-semibold uppercase text-slate-700"
              >
                Pilih Import Profile Mapping
              </label>
              <select
                id="stg-profile"
                value={selectedProfileId}
                disabled={isReading}
                onChange={(e) => changeProfile(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.version}) — Sheet: {p.sheetName}
                  </option>
                ))}
                {isShell && (
                  <option value="preset-shell">
                    Preset: {PROJECT_SHELL_REFERENCE_PROFILE.name} ({PROJECT_SHELL_REFERENCE_PROFILE.version})
                  </option>
                )}
                <option value="preset-standard">
                  Preset: {STANDARD_TEMPLATE_PROFILE.name} ({STANDARD_TEMPLATE_PROFILE.version})
                </option>
              </select>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                Sheet: {activeProfile.sheetName} · Header baris {activeProfile.headerRow} · Data
                mulai baris {activeProfile.dataStartRow}
              </p>
            </div>

            <div className="rounded-md border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center">
              <FileSpreadsheet className="mx-auto mb-2 size-7 text-slate-500" />
              <p className="text-xs font-semibold text-foreground">
                Unggah File Spreadsheet (.xlsx / .xls / .csv)
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Dibaca aman tanpa eksekusi macro (`bookVBA: false`). Tabel produksi belum berubah
                pada tahap ini.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                disabled={!canWrite || isReading}
                onChange={(e) => processSelectedFile(e.target.files?.[0])}
                className="sr-only"
                id="excel-staging-file-input"
              />

              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!canWrite || isReading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="size-3.5" />
                  {isReading ? "Membaca File..." : "Pilih File & Stage"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => downloadSampleWorkbookForProfile(activeProfile)}
                >
                  <Download className="size-3.5" />
                  Contoh .xlsx
                </Button>
              </div>
              {!canWrite && (
                <p className="mt-2 text-[11px] text-amber-700">
                  Mode Read-Only: hanya Project Control / Planner / PM yang dapat mengunggah file.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-md border border-blue-200 bg-blue-50/50 p-3 text-xs text-blue-900">
            <p className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="size-4 text-blue-700" />
              Isolasi Staging Terjamin ({activeProject.code})
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-blue-900/80">
              Pada Tahap 1–2, seluruh baris hanya dipetakan ke tabel preview kanonik di memori
              staging dan dihitung checksum SHA-256-nya. Belum ada data yang masuk ke{" "}
              <code className="font-mono">progress_entries</code>.
            </p>
          </div>
        </section>

        {/* Stage 2: SHA-256 Checksum & Canonical Mapping Preview */}
        <section className="min-w-0 space-y-4">
          {!staging ? (
            <div className="rounded-md border border-border bg-white p-10 text-center">
              <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                <Table2 className="size-6" />
              </div>
              <h3 className="text-base font-semibold text-foreground">
                Area Staging Masih Kosong
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                Pilih file <strong>.xlsx</strong>, <strong>.xls</strong>, atau{" "}
                <strong>.csv</strong> di sebelah kiri untuk menghitung checksum SHA-256 dan melihat
                hasil pemetaan kolom kanonik di staging.
              </p>
            </div>
          ) : (
            <>
              {/* File Metadata & SHA-256 Checksum Card */}
              <div className="rounded-md border border-emerald-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">
                        <CheckCircle2 className="size-3" />
                        Staged (Belum Commit ke Produksi)
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {staging.extension.toUpperCase()}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-foreground">
                      {staging.fileName}{" "}
                      <span className="font-mono text-xs font-normal text-muted-foreground">
                        ({formatBytes(staging.fileSizeBytes)})
                      </span>
                    </h3>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      Worksheet dibaca: <strong className="text-foreground">{staging.sheetUsed}</strong>{" "}
                      · Kolom cocok: {mappedColumnsSummary.matched}/{mappedColumnsSummary.total} ·{" "}
                      Total baris staging:{" "}
                      <strong className="text-foreground">{staging.rows.length}</strong>
                    </p>
                    {staging.skippedRows.nonItem + staging.skippedRows.zeroQty > 0 && (
                      <p className="mt-0.5 text-xs text-muted-foreground" data-testid="staging-skipped">
                        Dilewati: {staging.skippedRows.nonItem} baris judul/subtotal,{" "}
                        {staging.skippedRows.zeroQty} item tanpa progress pada periode ini.
                      </p>
                    )}
                    {staging.missingFields.length > 0 && (
                      <p className="mt-0.5 text-xs text-amber-700">
                        Kolom tidak ditemukan:{" "}
                        {staging.missingFields.map((f) => activeProfile.columnMapping[f]).join(", ")}. Field ini
                        dikosongkan.
                      </p>
                    )}
                  </div>

                  {stagedFile && staging.matchingSheets.length > 1 && (
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      Sheet periode
                      <select
                        value={staging.sheetUsed}
                        disabled={isReading}
                        onChange={(e) => processSelectedFile(stagedFile, e.target.value)}
                        className="h-8 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                      >
                        {staging.matchingSheets.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleClearStaging}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="size-3.5" />
                    Bersihkan Staging
                  </Button>
                </div>

                {/* SHA-256 Box */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <Hash className="size-3.5 shrink-0 text-slate-500" />
                    <span className="text-[11px] font-semibold uppercase text-slate-600">
                      SHA-256:
                    </span>
                    <code className="truncate font-mono text-xs text-foreground">
                      {staging.checksumSha256}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyChecksum}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Copy className="size-3" />
                    {copiedHash ? "Tersalin" : "Salin"}
                  </button>
                </div>
              </div>

              {/* Canonical Preview Table */}
              <div className="overflow-hidden rounded-md border border-border bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Table2 className="size-4 text-primary" />
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Canonical Preview di Staging ({staging.rows.length} baris)
                    </h3>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Menggunakan profil: <strong>{activeProfile.name}</strong>
                  </span>
                </div>

                {staging.rows.length === 0 ? (
                  <p className="p-8 text-center text-sm text-muted-foreground">
                    Tidak ada baris data yang ditemukan mulai baris {activeProfile.dataStartRow} pada
                    worksheet &ldquo;{staging.sheetUsed}&rdquo;.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-border bg-slate-50/70 font-semibold uppercase text-slate-600">
                          <th className="px-3 py-2.5">Baris</th>
                          <th className="px-3 py-2.5">Work Item Code</th>
                          <th className="px-3 py-2.5">Equipment / Tag</th>
                          <th className="px-3 py-2.5">Description</th>
                          <th className="px-3 py-2.5 text-right">Contract Qty</th>
                          <th className="px-3 py-2.5 text-right">Qty Done</th>
                          <th className="px-3 py-2.5">UOM</th>
                          <th className="px-3 py-2.5">Date</th>
                          <th className="px-3 py-2.5">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {staging.rows.map((row) => (
                          <tr key={row.rowNumber} className="hover:bg-slate-50/80">
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-500">
                              #{row.rowNumber}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-foreground">
                              {row.workItemCode || <span className="text-slate-400">—</span>}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-700">
                              {row.equipmentOrTag || "—"}
                            </td>
                            <td className="max-w-[220px] truncate px-3 py-2.5 text-slate-700">
                              <span title={row.description}>{row.description || "—"}</span>
                              {row.section && (
                                <span className="block truncate text-[11px] text-slate-500">{row.section}</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-700">
                              {row.contractQty !== null
                                ? row.contractQty.toLocaleString("id-ID")
                                : "—"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-blue-700">
                              {row.qtyDone !== null ? row.qtyDone.toLocaleString("id-ID") : "—"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-700">
                              {row.uom || "—"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-700">
                              {row.date || "—"}
                            </td>
                            <td className="max-w-[180px] truncate px-3 py-2.5 text-slate-600">
                              {row.remarks || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
