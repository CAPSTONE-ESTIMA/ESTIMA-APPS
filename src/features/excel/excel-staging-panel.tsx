"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  DatabaseZap,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Hash,
  History,
  Loader2,
  Lock,
  ShieldCheck,
  Table2,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OverrunPolicy, ProjectSummary } from "@/features/project/schema";
import {
  downloadSampleWorkbookForProfile,
  downloadValidationTestWorkbookForProfile,
  stageSpreadsheetFile,
} from "@/lib/excel-staging";
import {
  EXCEL_OVERRUN_CLASSIFICATION_LABELS,
  excelOverrunClassificationValues,
  validateStagedImportRows,
  type ExcelOverrunClassification,
  type ExcelRowValidationStatus,
} from "@/lib/excel-validation";
import {
  PROJECT_SHELL_REFERENCE_PROFILE,
  STANDARD_TEMPLATE_PROFILE,
  isShellProject,
  type ExcelImportBatchItem,
  type ExcelImportProfileItem,
  type ExcelStagingResult,
  type ExcelWorkItemBaseline,
  type ParsedExcelImportProfileInput,
} from "./schema";
import { commitExcelImportBatchAction } from "./actions";

interface ExcelStagingPanelProps {
  activeProject: ProjectSummary;
  profiles: ExcelImportProfileItem[];
  batches: ExcelImportBatchItem[];
  workItems: ExcelWorkItemBaseline[];
  overrunPolicy: OverrunPolicy;
  canWrite: boolean;
  onFeedback: (fb: { type: "success" | "error"; text: string } | null) => void;
}

type ValidationFilterKey = "all" | ExcelRowValidationStatus;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getDefaultPeriodLabel(): string {
  const now = new Date();
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000) + 1;
  const week = Math.max(1, Math.min(53, Math.ceil(dayOfYear / 7)));
  return `W${String(week).padStart(2, "0")}-${now.getUTCFullYear()}`;
}

function formatUtcTimestamp(iso: string): string {
  return iso.replace("T", " ").slice(0, 19) + " UTC";
}

export function ExcelStagingPanel({
  activeProject,
  profiles,
  batches,
  workItems,
  overrunPolicy,
  canWrite,
  onFeedback,
}: ExcelStagingPanelProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isCommitting, startCommitTransition] = useTransition();

  const isShell = isShellProject(activeProject);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    profiles[0]?.id ?? (isShell ? "preset-shell" : "preset-standard")
  );
  const [isReading, setIsReading] = useState(false);
  const [staging, setStaging] = useState<ExcelStagingResult | null>(null);
  // File disimpan supaya pengguna bisa ganti sheet tanpa memilih file ulang.
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  // Stage 3, 4 & 5 state
  const [statusFilter, setStatusFilter] = useState<ValidationFilterKey>("all");
  const [classificationsByRow, setClassificationsByRow] = useState<
    Record<number, ExcelOverrunClassification>
  >({});
  const [periodLabel, setPeriodLabel] = useState<string>(() => getDefaultPeriodLabel());
  const [evidenceUrl, setEvidenceUrl] = useState<string>("");
  const [lastCommittedSummary, setLastCommittedSummary] = useState<{
    batchId: string;
    fileName: string;
    periodLabel: string;
    insertedCount: number;
  } | null>(null);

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

  const validation = useMemo(() => {
    if (!staging) return null;
    return validateStagedImportRows(staging.rows, workItems, {
      overrunPolicy,
      classificationsByRow,
    });
  }, [staging, workItems, overrunPolicy, classificationsByRow]);

  const filteredValidatedRows = useMemo(() => {
    if (!validation) return [];
    if (statusFilter === "all") return validation.rows;
    return validation.rows.filter((r) => r.status === statusFilter);
  }, [validation, statusFilter]);

  const sectionByRow = useMemo(
    () => new Map(staging?.rows.map((r) => [r.rowNumber, r.section])),
    [staging]
  );

  function changeProfile(id: string) {
    setSelectedProfileId(id);
    // Preview lama dibuat dengan mapping lain, jadi tidak boleh tetap tampil.
    setStaging(null);
    setStagedFile(null);
    setClassificationsByRow({});
    setStatusFilter("all");
    onFeedback(null);
  }

  async function processSelectedFile(file: File | undefined, sheetName?: string) {
    if (!file) return;
    onFeedback(null);
    setLastCommittedSummary(null);
    setIsReading(true);

    try {
      const result = await stageSpreadsheetFile(file, activeProfile, sheetName);
      const initialValidation = validateStagedImportRows(result.rows, workItems, {
        overrunPolicy,
      });

      setStaging(result);
      setStagedFile(file);
      setClassificationsByRow({});
      setStatusFilter("all");

      onFeedback({
        type: initialValidation.invalidCount > 0 ? "error" : "success",
        text:
          initialValidation.invalidCount > 0
            ? `File "${result.fileName}" dipetakan ke staging (${result.rows.length} baris): terdeteksi ${initialValidation.invalidCount} baris Invalid & ${initialValidation.warningCount} baris Warning. Commit ditahan.`
            : initialValidation.warningCount > 0
            ? `File "${result.fileName}" dipetakan ke staging: 0 Invalid, ${initialValidation.warningCount} Warning. Pilih klasifikasi overrun sebelum commit.`
            : `File "${result.fileName}" lulus validasi Tahap 3–4 (${initialValidation.validCount} baris Valid, SHA-256 terverifikasi). Siap Commit Atomik Tahap 5.`,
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
    setClassificationsByRow({});
    setStatusFilter("all");
    onFeedback(null);
  }

  function handleClassifyRow(rowNumber: number, next: ExcelOverrunClassification) {
    setClassificationsByRow((prev) => ({
      ...prev,
      [rowNumber]: next,
    }));
  }

  function handleBulkClassifyOverruns(next: Exclude<ExcelOverrunClassification, "none">) {
    if (!validation) return;
    const updates: Record<number, ExcelOverrunClassification> = { ...classificationsByRow };
    for (const row of validation.rows) {
      if (row.requiresOverrunClassification && !row.isOverrunClassified) {
        updates[row.rowNumber] = next;
      }
    }
    setClassificationsByRow(updates);
  }

  function handleAtomicCommit() {
    if (!staging || !validation || !validation.canCommit) return;
    const trimmedPeriod = periodLabel.trim();
    if (trimmedPeriod.length < 2) {
      onFeedback({
        type: "error",
        text: "Label periode wajib diisi minimal 2 karakter (mis. W52-2026) sebelum commit.",
      });
      return;
    }

    onFeedback(null);
    startCommitTransition(async () => {
      const res = await commitExcelImportBatchAction(activeProject.id, {
        profileId: selectedProfileId.startsWith("preset-") ? null : selectedProfileId,
        profileName: `${activeProfile.name} (${activeProfile.version})`,
        periodLabel: trimmedPeriod,
        fileName: staging.fileName,
        checksumSha256: staging.checksumSha256,
        evidenceUrl: evidenceUrl.trim() || null,
        rows: staging.rows.map((r) => ({
          rowNumber: r.rowNumber,
          workItemCode: r.workItemCode,
          equipmentOrTag: r.equipmentOrTag,
          description: r.description,
          contractQty: r.contractQty,
          qtyDone: r.qtyDone,
          rawQtyDone: r.rawQtyDone,
          uom: r.uom,
          date: r.date,
          remarks: r.remarks,
          overrunClassification: classificationsByRow[r.rowNumber] ?? "none",
        })),
      });

      if (!res.ok) {
        onFeedback({ type: "error", text: res.error });
        return;
      }

      const committedFile = staging.fileName;
      setLastCommittedSummary({
        batchId: res.batchId,
        fileName: committedFile,
        periodLabel: trimmedPeriod,
        insertedCount: res.insertedCount,
      });
      setStaging(null);
      setStagedFile(null);
      setClassificationsByRow({});
      setStatusFilter("all");
      setEvidenceUrl("");

      onFeedback({
        type: "success",
        text: `Commit Atomik Tahap 5 berhasil: ${res.insertedCount} entri progress dari "${committedFile}" disimpan berstatus Diajukan (submitted) & dicatat sebagai excel_import.committed di Audit Trail.`,
      });
      router.refresh();
    });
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

  const trimmedPeriodValid = periodLabel.trim().length >= 2;
  const readyForStage5 = Boolean(validation?.canCommit && trimmedPeriodValid);

  return (
    <div className="space-y-6">
      {/* 5-Stage Controlled Import Stepper */}
      <div className="grid gap-2 rounded-md border border-border bg-white p-3.5 sm:grid-cols-5">
        {[
          {
            step: "Tahap 1",
            title: "Upload & SHA-256",
            done: Boolean(staging || lastCommittedSummary),
            active: !staging && !lastCommittedSummary,
          },
          {
            step: "Tahap 2",
            title: "Mapping & Staging",
            done: Boolean(staging || lastCommittedSummary),
            active: false,
          },
          {
            step: "Tahap 3",
            title: "Validasi Baris",
            done: Boolean((validation && validation.invalidCount === 0) || lastCommittedSummary),
            active: Boolean(validation && validation.invalidCount > 0),
          },
          {
            step: "Tahap 4",
            title: "Preview & Commit Gate",
            done: Boolean(validation?.canCommit || lastCommittedSummary),
            active: Boolean(validation && !validation.canCommit),
          },
          {
            step: "Tahap 5",
            title: "Commit Atomik & Audit",
            done: Boolean(lastCommittedSummary),
            active: Boolean(validation?.canCommit),
          },
        ].map((s) => (
          <div
            key={s.step}
            className={cn(
              "rounded border px-3 py-2 text-xs transition-colors",
              s.done
                ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                : s.active
                ? "border-blue-300 bg-blue-50/70 text-blue-950"
                : "border-slate-200 bg-slate-50/60 text-slate-500"
            )}
          >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider">
              {s.step}
            </p>
            <p className="mt-0.5 truncate font-semibold">{s.title}</p>
          </div>
        ))}
      </div>

      {/* Post-Commit Quick Navigation Banner */}
      {lastCommittedSummary && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-300 bg-emerald-50/70 p-4 text-xs text-emerald-950">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
            <div>
              <p className="font-semibold">
                Batch &ldquo;{lastCommittedSummary.fileName}&rdquo; ({lastCommittedSummary.periodLabel}
                ) berhasil di-commit secara atomik!
              </p>
              <p className="mt-0.5 text-emerald-900/85">
                Sebanyak <strong>{lastCommittedSummary.insertedCount} entri progress</strong> telah
                masuk ke <code className="font-mono">progress_entries</code> dengan status{" "}
                <strong>Diajukan (submitted)</strong> (menunggu review, belum mengubah Approved
                Actual) dan event <code className="font-mono">excel_import.committed</code> telah
                tercatat di <code className="font-mono">audit_logs</code>.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" className="h-8 text-xs">
              <Link href="/planning">
                Buka Antrian Review Progress <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 bg-white text-xs">
              <Link href="/administration">
                Cek Audit Trail <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </section>
      )}

      {/* Warning when active project has 0 Work Items in WBS */}
      {workItems.length === 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                Proyek {activeProject.code} belum memiliki Work Item di WBS
              </p>
              <p className="mt-0.5 text-amber-900/80">
                Pada Tahap 3, setiap baris Excel dicocokkan ke daftar Work Item kontrak proyek aktif.
                Tambahkan minimal 1 Work Item di modul WBS agar baris dapat divalidasi sebagai Valid.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="h-8 bg-white text-xs">
            <Link href="/wbs">
              Buka WBS &amp; Work Items <ArrowUpRight className="size-3.5" />
            </Link>
          </Button>
        </section>
      )}

      {/* Stage 1–5 Main Grid */}
      <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
        {/* Left Column: Stage 1–2 Upload & Sample Generators */}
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
                disabled={isReading || isCommitting}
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
                sebelum klik Commit Tahap 5.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                disabled={!canWrite || isReading || isCommitting}
                onChange={(e) => processSelectedFile(e.target.files?.[0])}
                className="sr-only"
                id="excel-staging-file-input"
              />

              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!canWrite || isReading || isCommitting}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="size-3.5" />
                  {isReading ? "Memvalidasi..." : "Pilih File & Validasi"}
                </Button>
              </div>

              {/* Sample Workbook Generators for quick demo & QA */}
              <div className="mt-3 border-t border-slate-200 pt-3">
                <p className="mb-2 text-[11px] font-medium text-slate-600">
                  Unduh File Contoh Sesuai Profil &amp; WBS Aktif:
                </p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 bg-white text-xs"
                    onClick={() => downloadSampleWorkbookForProfile(activeProfile, workItems)}
                  >
                    <Download className="size-3.5" />
                    Contoh Valid .xlsx
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 bg-white text-xs"
                    title="Berisi baris Warning (Overrun & Mismatch UOM) serta Invalid (Unknown Item, Qty<=0, Duplikat, Field Kosong)"
                    onClick={() =>
                      downloadValidationTestWorkbookForProfile(activeProfile, workItems)
                    }
                  >
                    <FlaskConical className="size-3.5" />
                    Contoh Uji Invalid/Warning
                  </Button>
                </div>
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
              Aturan Commit Atomik ({activeProject.code})
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-blue-900/85">
              <li>
                <strong>Work Item referensi:</strong> {workItems.length} item terdaftar di WBS.
              </li>
              <li>
                <strong>Kebijakan Overrun:</strong>{" "}
                <code className="font-mono font-semibold">{overrunPolicy}</code>.
              </li>
              <li>
                <strong>Tanpa Commit Parsial:</strong> gagal 1 baris membatalkan seluruh transaksi
                batch.
              </li>
              <li>
                <strong>Status Entri:</strong> otomatis{" "}
                <code className="font-mono font-semibold">submitted</code> (Diajukan) &amp; wajib
                melalui review approval.
              </li>
            </ul>
          </div>
        </section>

        {/* Right Column: Stage 2 Metadata + Stage 3 Validation + Stage 4–5 Commit */}
        <section className="min-w-0 space-y-4">
          {!staging || !validation ? (
            <div className="rounded-md border border-border bg-white p-10 text-center">
              <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                <Table2 className="size-6" />
              </div>
              <h3 className="text-base font-semibold text-foreground">
                Area Staging &amp; Validasi Masih Kosong
              </h3>
              <p className="mx-auto mt-1.5 max-w-lg text-sm text-muted-foreground">
                Unggah file <strong>.xlsx</strong>, <strong>.xls</strong>, atau{" "}
                <strong>.csv</strong> untuk menjalankan validasi Tahap 3–4 dan melakukan{" "}
                <strong>Commit Atomik Tahap 5</strong> menjadi entri progress berstatus{" "}
                <em>Diajukan</em>.
              </p>
            </div>
          ) : (
            <>
              {/* File Metadata & SHA-256 Checksum Card */}
              <div className="space-y-3 rounded-md border border-border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-800">
                        Staged · Belum Masuk Tabel Produksi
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
                      Worksheet: <strong className="text-foreground">{staging.sheetUsed}</strong> ·
                      Kolom cocok: {mappedColumnsSummary.matched}/{mappedColumnsSummary.total} ·
                      Profil: <strong className="text-foreground">{activeProfile.name}</strong>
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
                        disabled={isReading || isCommitting}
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
                    disabled={isCommitting}
                    onClick={handleClearStaging}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="size-3.5" />
                    Bersihkan Staging
                  </Button>
                </div>

                {/* SHA-256 Box */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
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

              {/* Stage 3: Validation Summary Strip */}
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-border bg-white p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Total Baris
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-foreground">
                    {validation.totalRows}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Baris di area staging</p>
                </div>

                <div className="rounded-md border border-emerald-200 bg-white p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                    Valid
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700">
                    {validation.validCount}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Siap diajukan tanpa catatan</p>
                </div>

                <div
                  className={cn(
                    "rounded-md border bg-white p-3.5",
                    validation.warningCount > 0 ? "border-amber-300" : "border-border"
                  )}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                    Warning
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-amber-700">
                    {validation.warningCount}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {validation.overrunWarningCount} overrun · {validation.uomMismatchCount} UOM
                    mismatch
                  </p>
                </div>

                <div
                  className={cn(
                    "rounded-md border bg-white p-3.5",
                    validation.invalidCount > 0 ? "border-red-300 bg-red-50/30" : "border-border"
                  )}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-red-700">
                    Invalid
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-red-700">
                    {validation.invalidCount}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {validation.invalidCount > 0
                      ? "Wajib diperbaiki di file Excel"
                      : "Tidak ada baris invalid"}
                  </p>
                </div>
              </div>

              {/* Stage 3: Filter Bar + Bulk Overrun Classifier + Validation Table */}
              <div className="overflow-hidden rounded-md border border-border bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-slate-50 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        {
                          key: "all",
                          label: `Semua Baris (${validation.totalRows})`,
                          activeClass: "border-primary bg-primary text-primary-foreground",
                        },
                        {
                          key: "invalid",
                          label: `Invalid (${validation.invalidCount})`,
                          activeClass: "border-red-600 bg-red-600 text-white",
                        },
                        {
                          key: "warning",
                          label: `Warning (${validation.warningCount})`,
                          activeClass: "border-amber-600 bg-amber-600 text-white",
                        },
                        {
                          key: "valid",
                          label: `Valid (${validation.validCount})`,
                          activeClass: "border-emerald-600 bg-emerald-600 text-white",
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusFilter(tab.key)}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors",
                          statusFilter === tab.key
                            ? tab.activeClass
                            : "border-border bg-white text-slate-600 hover:bg-slate-100"
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {canWrite && validation.unclassifiedOverrunCount > 0 && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[11px] font-medium text-amber-800">
                        Isi cepat {validation.unclassifiedOverrunCount} overrun:
                      </span>
                      <select
                        aria-label="Klasifikasi massal untuk semua baris overrun"
                        defaultValue=""
                        disabled={isCommitting}
                        onChange={(e) => {
                          const val = e.target.value as Exclude<
                            ExcelOverrunClassification,
                            "none"
                          >;
                          if (val) {
                            handleBulkClassifyOverruns(val);
                            e.target.value = "";
                          }
                        }}
                        className="h-7 rounded border border-amber-300 bg-amber-50 px-2 text-xs font-medium text-amber-950 focus:border-amber-600 focus:outline-none"
                      >
                        <option value="">Pilih klasifikasi...</option>
                        {excelOverrunClassificationValues
                          .filter((v) => v !== "none")
                          .map((v) => (
                            <option key={v} value={v}>
                              {EXCEL_OVERRUN_CLASSIFICATION_LABELS[v]}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>

                {validation.totalRows === 0 ? (
                  <p className="p-8 text-center text-sm text-muted-foreground">
                    Tidak ada baris data yang ditemukan mulai baris {activeProfile.dataStartRow} pada
                    worksheet &ldquo;{staging.sheetUsed}&rdquo;.
                  </p>
                ) : filteredValidatedRows.length === 0 ? (
                  <p className="p-8 text-center text-sm text-muted-foreground">
                    Tidak ada baris dengan status <strong>{statusFilter.toUpperCase()}</strong>.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-border bg-slate-50/70 font-semibold uppercase text-slate-600">
                          <th className="px-3 py-2.5">Baris</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5">Work Item &amp; Deskripsi</th>
                          <th className="px-3 py-2.5 text-right">Qty Done / Kontrak</th>
                          <th className="px-3 py-2.5">UOM</th>
                          <th className="px-3 py-2.5">Date</th>
                          <th className="px-3 py-2.5">Detail Validasi &amp; Klasifikasi Overrun</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredValidatedRows.map((row) => {
                          const contractUom = row.matchedWorkItem?.uom;
                          const hasUomMismatch = row.warnings.some(
                            (w) => w.code === "uom_mismatch"
                          );

                          return (
                            <tr
                              key={row.rowNumber}
                              className={cn(
                                "align-top transition-colors",
                                row.status === "invalid"
                                  ? "bg-red-50/45 hover:bg-red-50/70"
                                  : row.status === "warning"
                                  ? "bg-amber-50/40 hover:bg-amber-50/70"
                                  : "hover:bg-slate-50/80"
                              )}
                            >
                              <td className="whitespace-nowrap px-3 py-3 font-mono text-slate-500">
                                #{row.rowNumber}
                              </td>

                              <td className="whitespace-nowrap px-3 py-3">
                                {row.status === "invalid" ? (
                                  <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-red-800">
                                    <XCircle className="size-3" />
                                    Invalid
                                  </span>
                                ) : row.status === "warning" ? (
                                  <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-900">
                                    <AlertTriangle className="size-3" />
                                    Warning
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-800">
                                    <CheckCircle2 className="size-3" />
                                    Valid
                                  </span>
                                )}
                              </td>

                              <td className="max-w-[230px] px-3 py-3">
                                <p className="font-mono font-semibold text-foreground">
                                  {row.normalizedWorkItemCode || (
                                    <span className="italic text-red-600">(Kosong)</span>
                                  )}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                  {row.matchedWorkItem?.description ||
                                    row.description ||
                                    row.equipmentOrTag ||
                                    "—"}
                                </p>
                                {sectionByRow.get(row.rowNumber) && (
                                  <p className="truncate text-[11px] text-slate-500">{sectionByRow.get(row.rowNumber)}</p>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-3 py-3 text-right font-mono">
                                <p
                                  className={cn(
                                    "font-semibold",
                                    row.qtyDone === null || row.qtyDone <= 0
                                      ? "text-red-700"
                                      : row.overrunQty > 0
                                      ? "text-amber-800"
                                      : "text-blue-700"
                                  )}
                                >
                                  {row.qtyDone !== null
                                    ? row.qtyDone.toLocaleString("id-ID")
                                    : row.rawQtyDone || "—"}
                                </p>
                                {row.matchedWorkItem && (
                                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                                    Kumulatif:{" "}
                                    {row.projectedCumulativeQty !== null
                                      ? row.projectedCumulativeQty.toLocaleString("id-ID")
                                      : "—"}{" "}
                                    / {row.matchedWorkItem.contractQty.toLocaleString("id-ID")}
                                  </p>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-3 py-3 font-mono">
                                <span
                                  className={cn(
                                    hasUomMismatch
                                      ? "font-semibold text-amber-800"
                                      : "text-slate-700"
                                  )}
                                >
                                  {row.uom || contractUom || "—"}
                                </span>
                                {hasUomMismatch && contractUom && (
                                  <p className="mt-0.5 text-[10px] text-amber-700">
                                    Kontrak: {contractUom}
                                  </p>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-3 py-3 font-mono text-slate-700">
                                {row.date || <span className="italic text-red-600">(Kosong)</span>}
                              </td>

                              <td className="min-w-[260px] px-3 py-3">
                                {row.errors.length === 0 && row.warnings.length === 0 ? (
                                  <span className="text-[11px] text-emerald-700">
                                    Sesuai WBS &amp; batas Contract Qty
                                  </span>
                                ) : (
                                  <div className="space-y-1.5">
                                    {row.errors.map((err, idx) => (
                                      <p
                                        key={`${err.code}-${idx}`}
                                        className="flex items-start gap-1.5 text-[11px] font-medium text-red-700"
                                      >
                                        <XCircle className="mt-0.5 size-3 shrink-0" />
                                        <span>{err.message}</span>
                                      </p>
                                    ))}

                                    {row.warnings.map((warn, idx) => (
                                      <p
                                        key={`${warn.code}-${idx}`}
                                        className="flex items-start gap-1.5 text-[11px] font-medium text-amber-800"
                                      >
                                        <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                                        <span>{warn.message}</span>
                                      </p>
                                    ))}

                                    {row.status === "warning" &&
                                      row.requiresOverrunClassification && (
                                        <div className="pt-1">
                                          <label
                                            htmlFor={`ovr-cls-${row.rowNumber}`}
                                            className="mb-1 block text-[10px] font-semibold uppercase text-slate-700"
                                          >
                                            Klasifikasi Overrun Wajib *
                                          </label>
                                          <select
                                            id={`ovr-cls-${row.rowNumber}`}
                                            disabled={!canWrite || isCommitting}
                                            value={row.overrunClassification}
                                            onChange={(e) =>
                                              handleClassifyRow(
                                                row.rowNumber,
                                                e.target.value as ExcelOverrunClassification
                                              )
                                            }
                                            className={cn(
                                              "h-8 w-full max-w-[240px] rounded border px-2 text-xs font-medium focus:outline-none",
                                              row.isOverrunClassified
                                                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                                : "border-amber-400 bg-white text-amber-950"
                                            )}
                                          >
                                            {excelOverrunClassificationValues.map((val) => (
                                              <option key={val} value={val}>
                                                {EXCEL_OVERRUN_CLASSIFICATION_LABELS[val]}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Stage 4 & Stage 5: Commit Gate + Atomic Batch Commit Panel */}
              <section
                className={cn(
                  "space-y-4 rounded-md border p-4",
                  validation.canCommit
                    ? "border-emerald-300 bg-emerald-50/50"
                    : "border-red-200 bg-red-50/50"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      {validation.canCommit ? (
                        <DatabaseZap className="size-4 text-emerald-700" />
                      ) : (
                        <Lock className="size-4 text-red-700" />
                      )}
                      <h3
                        className={cn(
                          "text-sm font-semibold",
                          validation.canCommit ? "text-emerald-950" : "text-red-950"
                        )}
                      >
                        {validation.canCommit
                          ? `Tahap 4–5 — Siap Commit Atomik (${validation.totalRows} Baris → Status Diajukan)`
                          : "Tahap 4 — Commit Ditahan (Syarat Validasi Belum Terpenuhi)"}
                      </h3>
                    </div>

                    {!validation.canCommit ? (
                      <ul className="list-disc space-y-1 pl-5 text-xs text-red-900">
                        {validation.commitHoldReasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-emerald-900/90">
                        Seluruh baris bebas dari error Invalid ({validation.validCount} Valid,{" "}
                        {validation.warningCount} Warning terklasifikasi). Commit menyimpan batch ke{" "}
                        <code className="font-mono font-semibold">excel_import_batches</code> +{" "}
                        <code className="font-mono font-semibold">progress_entries</code> berstatus{" "}
                        <code className="font-mono font-semibold">submitted</code> (Diajukan) dan
                        mencatat event{" "}
                        <code className="font-mono font-semibold">excel_import.committed</code> di
                        Audit Trail dalam 1 transaksi atomik.
                      </p>
                    )}
                  </div>
                </div>

                {/* Period Label & Optional Evidence URL + Commit Action */}
                <div className="grid gap-3 border-t border-black/10 pt-3.5 sm:grid-cols-[180px_1fr_auto] sm:items-end">
                  <div>
                    <label
                      htmlFor="commit-period-label"
                      className="mb-1 block text-[11px] font-semibold uppercase text-slate-700"
                    >
                      Label Periode *
                    </label>
                    <input
                      id="commit-period-label"
                      type="text"
                      required
                      disabled={!canWrite || isCommitting}
                      value={periodLabel}
                      onChange={(e) => setPeriodLabel(e.target.value)}
                      placeholder="W52-2026"
                      className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-xs text-foreground focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="commit-evidence-url"
                      className="mb-1 block text-[11px] font-semibold uppercase text-slate-700"
                    >
                      Tautan Evidence Batch (Opsional)
                    </label>
                    <input
                      id="commit-evidence-url"
                      type="url"
                      disabled={!canWrite || isCommitting}
                      value={evidenceUrl}
                      onChange={(e) => setEvidenceUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-foreground focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    className="h-9"
                    disabled={!canWrite || !readyForStage5 || isCommitting}
                    onClick={handleAtomicCommit}
                  >
                    {isCommitting ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Menyimpan Batch...
                      </>
                    ) : validation.canCommit ? (
                      <>
                        <DatabaseZap className="size-4" />
                        Commit Atomik ({validation.totalRows} Baris)
                      </>
                    ) : (
                      <>
                        <Lock className="size-4" />
                        Commit Batch Ditahan
                      </>
                    )}
                  </Button>
                </div>
              </section>
            </>
          )}
        </section>
      </div>

      {/* Committed Import Batches History (`excel_import_batches`) */}
      <section className="overflow-hidden rounded-md border border-border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Riwayat Batch Import Terkomit ({batches.length})
            </h2>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Setiap batch menghasilkan entri <code className="font-mono">submitted</code> (Diajukan)
            &amp; audit <code className="font-mono">excel_import.committed</code>
          </span>
        </div>

        {batches.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Belum ada batch Excel yang di-commit pada proyek {activeProject.code}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-slate-50/70 font-semibold uppercase text-slate-600">
                  <th className="px-4 py-2.5">Waktu Commit</th>
                  <th className="px-4 py-2.5">Periode</th>
                  <th className="px-4 py-2.5">File &amp; SHA-256 Checksum</th>
                  <th className="px-4 py-2.5">Profil Mapping</th>
                  <th className="px-4 py-2.5 text-center">Baris (Valid / Warn)</th>
                  <th className="px-4 py-2.5">Status Entri</th>
                  <th className="px-4 py-2.5">Diunggah Oleh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                      {formatUtcTimestamp(b.committedAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-foreground">
                      {b.periodLabel}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{b.fileName}</p>
                      <p
                        title={b.checksumSha256}
                        className="mt-0.5 font-mono text-[11px] text-muted-foreground"
                      >
                        SHA-256: {b.checksumSha256.slice(0, 16)}…
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{b.profileName}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-center font-mono">
                      <span className="font-semibold text-foreground">{b.totalRows}</span> total (
                      <span className="text-emerald-700">{b.validRows} ok</span> ·{" "}
                      <span className="text-amber-700">{b.warningRows} warn</span>)
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-blue-800">
                        Submitted (Diajukan)
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {b.uploadedByName ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
