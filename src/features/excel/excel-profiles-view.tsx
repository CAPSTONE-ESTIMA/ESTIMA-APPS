"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  CopyPlus,
  FileSpreadsheet,
  FolderKanban,
  Info,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ProjectConfiguration, ProjectSummary } from "@/features/project/schema";
import {
  EXCEL_DATE_FORMAT_OPTIONS,
  PROJECT_SHELL_REFERENCE_PROFILE,
  type ExcelColumnMapping,
  type ExcelImportBatchItem,
  type ExcelImportProfileItem,
  type ExcelWorkItemBaseline,
} from "./schema";
import {
  createExcelProfileAction,
  createProjectShellPresetAction,
  deleteExcelProfileAction,
  updateExcelProfileAction,
} from "./actions";
import { ExcelStagingPanel } from "./excel-staging-panel";

interface ExcelProfilesViewProps {
  activeProject: ProjectSummary | null;
  projectConfig: ProjectConfiguration | null;
  profiles: ExcelImportProfileItem[];
  batches: ExcelImportBatchItem[];
  workItems: ExcelWorkItemBaseline[];
}

const MAPPING_FIELD_META: {
  key: keyof ExcelColumnMapping;
  label: string;
  required?: boolean;
  placeholder: string;
}[] = [
  { key: "workItemCode", label: "Work Item Code / TAG NO", required: true, placeholder: "TAG NO" },
  { key: "qtyDone", label: "Qty Done (Realisasi)", required: true, placeholder: "Qty Done" },
  { key: "equipmentOrTag", label: "Equipment / Tag", placeholder: "Equipment No" },
  { key: "description", label: "Description", placeholder: "Description" },
  { key: "contractQty", label: "Contract Qty", placeholder: "Contract Qty" },
  { key: "uom", label: "UOM (Satuan)", placeholder: "UOM" },
  { key: "date", label: "Date (Tanggal)", placeholder: "Date" },
  { key: "remarks", label: "Remarks (Catatan)", placeholder: "Remarks" },
];

export function ExcelProfilesView({
  activeProject,
  projectConfig,
  profiles,
  batches,
  workItems,
}: ExcelProfilesViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"profiles" | "import">("import");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [version, setVersion] = useState("v1.0");
  const [sheetName, setSheetName] = useState("Progress");
  const [headerRow, setHeaderRow] = useState("1");
  const [dataStartRow, setDataStartRow] = useState("2");
  const [dateFormat, setDateFormat] = useState<string>("YYYY-MM-DD");
  const [columnMapping, setColumnMapping] = useState<ExcelColumnMapping>({
    ...PROJECT_SHELL_REFERENCE_PROFILE.columnMapping,
  });

  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const hasShellPresetSaved = useMemo(
    () =>
      profiles.some(
        (p) =>
          p.name.toLowerCase() === PROJECT_SHELL_REFERENCE_PROFILE.name.toLowerCase() &&
          p.version.toLowerCase() === PROJECT_SHELL_REFERENCE_PROFILE.version.toLowerCase()
      ),
    [profiles]
  );

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.version.toLowerCase().includes(q) ||
        p.sheetName.toLowerCase().includes(q) ||
        Object.values(p.columnMapping).some((col) => col.toLowerCase().includes(q))
    );
  }, [profiles, search]);

  if (!activeProject) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / Excel Integration
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold">Integrasi Excel Terkontrol</h1>
        </div>
        <section className="rounded-md border border-border bg-white p-10 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-600">
            <FolderKanban className="size-6" />
          </div>
          <h2 className="text-base font-semibold">Pilih atau buat proyek terlebih dahulu</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Profil mapping kolom Excel selalu terisolasi dan terikat pada proyek aktif.
          </p>
          <Button asChild className="mt-5">
            <Link href="/projects">
              Buka Modul Projects <ArrowUpRight className="size-4" />
            </Link>
          </Button>
        </section>
      </div>
    );
  }

  const canWrite = ["manager", "project_control", "planner"].includes(activeProject.role);

  function resetForm() {
    setEditingId(null);
    setName("");
    setVersion("v1.0");
    setSheetName("Progress");
    setHeaderRow("1");
    setDataStartRow("2");
    setDateFormat("YYYY-MM-DD");
    setColumnMapping({ ...PROJECT_SHELL_REFERENCE_PROFILE.columnMapping });
  }

  function loadProjectShellPresetToForm() {
    setEditingId(null);
    setName(PROJECT_SHELL_REFERENCE_PROFILE.name);
    setVersion(PROJECT_SHELL_REFERENCE_PROFILE.version);
    setSheetName(PROJECT_SHELL_REFERENCE_PROFILE.sheetName);
    setHeaderRow(String(PROJECT_SHELL_REFERENCE_PROFILE.headerRow));
    setDataStartRow(String(PROJECT_SHELL_REFERENCE_PROFILE.dataStartRow));
    setDateFormat(PROJECT_SHELL_REFERENCE_PROFILE.dateFormat);
    setColumnMapping({ ...PROJECT_SHELL_REFERENCE_PROFILE.columnMapping });
    setFeedback({
      type: "success",
      text: "Preset referensi Project Shell dimuat ke form. Sesuaikan jika perlu lalu simpan.",
    });
  }

  function handleQuickCreateShellPreset() {
    if (!activeProject) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await createProjectShellPresetAction(activeProject.id);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({
        type: "success",
        text: `Preset referensi "${PROJECT_SHELL_REFERENCE_PROFILE.name}" berhasil dipasang untuk proyek ${activeProject.code}.`,
      });
      router.refresh();
    });
  }

  function startEdit(profile: ExcelImportProfileItem) {
    setEditingId(profile.id);
    setName(profile.name);
    setVersion(profile.version);
    setSheetName(profile.sheetName);
    setHeaderRow(String(profile.headerRow));
    setDataStartRow(String(profile.dataStartRow));
    setDateFormat(profile.dateFormat);
    setColumnMapping({ ...profile.columnMapping });
    setFeedback(null);
  }

  function duplicateAsNew(profile: ExcelImportProfileItem) {
    setEditingId(null);
    setName(profile.name);
    setVersion(`${profile.version}-copy`);
    setSheetName(profile.sheetName);
    setHeaderRow(String(profile.headerRow));
    setDataStartRow(String(profile.dataStartRow));
    setDateFormat(profile.dateFormat);
    setColumnMapping({ ...profile.columnMapping });
    setFeedback({
      type: "success",
      text: `Salinan profil "${profile.name}" dimuat sebagai versi baru.`,
    });
  }

  function updateColumnField(key: keyof ExcelColumnMapping, value: string) {
    setColumnMapping((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject) return;
    setFeedback(null);

    const payload = {
      name,
      version,
      sheetName,
      headerRow: Number(headerRow) || 1,
      dataStartRow: Number(dataStartRow) || 2,
      dateFormat,
      columnMapping,
    };

    startTransition(async () => {
      const res = editingId
        ? await updateExcelProfileAction(activeProject.id, editingId, payload)
        : await createExcelProfileAction(activeProject.id, payload);

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }

      setFeedback({
        type: "success",
        text: editingId
          ? `Import Profile "${name.trim()}" (${version}) berhasil diperbarui & dicatat di audit trail.`
          : `Import Profile "${name.trim()}" (${version}) berhasil disimpan & dicatat di audit trail.`,
      });
      resetForm();
      router.refresh();
    });
  }

  function handleDelete(profile: ExcelImportProfileItem) {
    if (!activeProject) return;
    if (
      !window.confirm(
        `Hapus Import Profile "${profile.name}" (${profile.version})? Aksi ini tercatat di audit trail.`
      )
    ) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteExcelProfileAction(activeProject.id, profile.id);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      if (editingId === profile.id) resetForm();
      setFeedback({
        type: "success",
        text: `Import Profile "${profile.name}" (${profile.version}) berhasil dihapus.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / {activeProject.code} / Excel Integration (UC-15)
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold text-foreground">
            Excel Import Profiles &amp; Column Mapping
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Konfigurasikan pemetaan kolom spreadsheet per client (sheet, baris header, format tanggal, dan kolom kanonik) tanpa mengubah kode program maupun aturan perhitungan progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-border bg-white px-3 py-1.5 text-xs text-slate-600">
            Role:{" "}
            <strong className="font-mono uppercase text-foreground">
              {activeProject.role.replace(/_/g, " ")}
            </strong>
            {!canWrite && <span className="ml-1 text-slate-400">· Read-Only</span>}
          </span>
          {canWrite && !hasShellPresetSaved && (
            <Button size="sm" onClick={handleQuickCreateShellPreset} disabled={isPending}>
              {isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              Pasang Preset Project Shell
            </Button>
          )}
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("import")}
          className={cn(
            "inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors",
            activeTab === "import"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-white text-slate-600 hover:bg-slate-50"
          )}
        >
          <FileSpreadsheet className="size-3.5" />
          Import 5 Tahap ({batches.length} Batch)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("profiles")}
          className={cn(
            "inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors",
            activeTab === "profiles"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-white text-slate-600 hover:bg-slate-50"
          )}
        >
          <SlidersHorizontal className="size-3.5" />
          Profiles Mapping ({profiles.length})
        </button>
        <span
          title="Akan diaktifkan pada sprint Export Workbook berikutnya"
          className="inline-flex cursor-not-allowed items-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-400"
        >
          <Layers className="size-3.5" />
          Export Workbook (Tahap Lanjutan)
        </span>
      </div>

      {/* Decoupling Guarantee Banner: Mapping vs Calculation Rule */}
      {projectConfig && (
        <section className="rounded-md border border-blue-200 bg-blue-50/50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 size-4 shrink-0 text-blue-700" />
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-blue-950">
                  Pemetaan Kolom Terpisah dari Calculation Rule Proyek (UC-04-B)
                </p>
                <p className="text-blue-900/80">
                  Profil di halaman ini hanya mengatur <em>nama kolom &amp; posisi baris</em> di file Excel client. Aturan perhitungan progress tetap dikunci pada konfigurasi proyek:{" "}
                  <span className="font-mono font-semibold">
                    weightBasis={projectConfig.calculationRule.weightBasis}
                  </span>
                  {" · "}
                  <span className="font-mono font-semibold">
                    overrunPolicy={projectConfig.calculationRule.overrunPolicy}
                  </span>
                  {" · "}
                  <span className="font-mono font-semibold">
                    approver={projectConfig.calculationRule.progressApproverRole}
                  </span>
                </p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline" className="h-8 bg-white text-xs">
              <Link href={`/projects/${encodeURIComponent(activeProject.code)}`}>
                Lihat Calculation Rule <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </section>
      )}

      {feedback && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between rounded-md border px-4 py-3 text-sm",
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          )}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium underline"
          >
            Tutup
          </button>
        </div>
      )}

      {activeTab === "import" ? (
        <ExcelStagingPanel
          activeProject={activeProject}
          profiles={profiles}
          batches={batches}
          workItems={workItems}
          overrunPolicy={projectConfig?.calculationRule.overrunPolicy ?? "warn_and_classify"}
          canWrite={canWrite}
          onFeedback={setFeedback}
        />
      ) : (
        <div className={cn("grid gap-6", canWrite ? "xl:grid-cols-[410px_1fr]" : "grid-cols-1")}>
        {/* Create / Edit Profile Form */}
        {canWrite && (
          <section className="h-fit rounded-md border border-border bg-white p-5">
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="size-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">
                  {editingId ? "Edit Import Profile" : "Buat Import Profile Baru"}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {!editingId && (
                  <button
                    type="button"
                    onClick={loadProjectShellPresetToForm}
                    disabled={isPending}
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <Sparkles className="size-3" />
                    Isi Preset Shell
                  </button>
                )}
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-foreground"
                  >
                    <X className="size-3.5" />
                    Batal
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-[1fr_100px] gap-2.5">
                <div>
                  <label
                    htmlFor="prof-name"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Nama Profil *
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    required
                    disabled={isPending}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Client Progress Template"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prof-version"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Version *
                  </label>
                  <input
                    id="prof-version"
                    type="text"
                    required
                    disabled={isPending}
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    placeholder="v1.0"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 font-mono text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="prof-sheet"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Sheet Name *
                  </label>
                  <input
                    id="prof-sheet"
                    type="text"
                    required
                    disabled={isPending}
                    value={sheetName}
                    onChange={(e) => setSheetName(e.target.value)}
                    placeholder="Progress"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prof-datefmt"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Date Format *
                  </label>
                  <select
                    id="prof-datefmt"
                    disabled={isPending}
                    value={dateFormat}
                    onChange={(e) => setDateFormat(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 font-mono text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    {EXCEL_DATE_FORMAT_OPTIONS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="prof-header-row"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Header Row *
                  </label>
                  <input
                    id="prof-header-row"
                    type="number"
                    min={1}
                    max={50}
                    required
                    disabled={isPending}
                    value={headerRow}
                    onChange={(e) => setHeaderRow(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prof-start-row"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Data Start Row *
                  </label>
                  <input
                    id="prof-start-row"
                    type="number"
                    min={2}
                    max={100}
                    required
                    disabled={isPending}
                    value={dataStartRow}
                    onChange={(e) => setDataStartRow(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* 8 Canonical Column Mapping Fields */}
              <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                  Pemetaan Nama Kolom Excel (8 Field Kanonik)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {MAPPING_FIELD_META.map((field) => (
                    <div key={field.key}>
                      <label
                        htmlFor={`map-${field.key}`}
                        className="mb-1 block text-[11px] font-medium text-slate-600"
                      >
                        {field.label}
                        {field.required && <span className="text-red-500"> *</span>}
                      </label>
                      <input
                        id={`map-${field.key}`}
                        type="text"
                        required={field.required}
                        disabled={isPending}
                        value={columnMapping[field.key]}
                        onChange={(e) => updateColumnField(field.key, e.target.value)}
                        placeholder={field.placeholder}
                        className="h-8 w-full rounded border border-slate-300 bg-white px-2.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : editingId ? (
                  <Save className="size-4" />
                ) : (
                  <Plus className="size-4" />
                )}
                {editingId ? "Simpan Perubahan Profile" : "Simpan Import Profile"}
              </Button>
            </form>
          </section>
        )}

        {/* Right Column: Reference Preset Card + Saved Profiles List */}
        <div className="min-w-0 space-y-4">
          {/* Reference Preset Showcase */}
          <section className="rounded-md border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-800">
                    Preset Referensi
                  </span>
                  <h2 className="text-sm font-semibold text-foreground">
                    {PROJECT_SHELL_REFERENCE_PROFILE.name} ({PROJECT_SHELL_REFERENCE_PROFILE.version})
                  </h2>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sheet <code className="font-mono">{PROJECT_SHELL_REFERENCE_PROFILE.sheetName}</code> · Header baris{" "}
                  <code className="font-mono">{PROJECT_SHELL_REFERENCE_PROFILE.headerRow}</code> · Data mulai baris{" "}
                  <code className="font-mono">{PROJECT_SHELL_REFERENCE_PROFILE.dataStartRow}</code> · Tanggal{" "}
                  <code className="font-mono">{PROJECT_SHELL_REFERENCE_PROFILE.dateFormat}</code>
                </p>
              </div>
              {hasShellPresetSaved ? (
                <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="size-3.5" />
                  Sudah Terpasang
                </span>
              ) : (
                canWrite && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={handleQuickCreateShellPreset}
                  >
                    <Sparkles className="size-3.5" />
                    Pasang ke Proyek Ini
                  </Button>
                )
              )}
            </div>
          </section>

          {/* Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-white p-4">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama profil, sheet, atau nama kolom Excel..."
                className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              {filteredProfiles.length} dari {profiles.length} profil tersimpan
            </span>
          </div>

          {/* Saved Profiles List */}
          {profiles.length === 0 ? (
            <section className="rounded-md border border-border bg-white p-10 text-center">
              <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                <FileSpreadsheet className="size-6" />
              </div>
              <h3 className="text-base font-semibold text-foreground">
                Belum ada Excel Import Profile pada proyek {activeProject.code}
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                {canWrite
                  ? "Klik 'Pasang Preset Project Shell' atau buat profil mapping baru di form sebelah kiri."
                  : "Project Control atau Project Manager belum membuat profil mapping kolom Excel untuk proyek ini."}
              </p>
            </section>
          ) : filteredProfiles.length === 0 ? (
            <section className="rounded-md border border-border bg-white p-8 text-center text-sm text-muted-foreground">
              Tidak ada profil mapping yang cocok dengan pencarian Anda.
            </section>
          ) : (
            <div className="space-y-3">
              {filteredProfiles.map((profile) => {
                const isShellRef =
                  profile.name.toLowerCase() ===
                  PROJECT_SHELL_REFERENCE_PROFILE.name.toLowerCase();

                return (
                  <article
                    key={profile.id}
                    className={cn(
                      "rounded-md border border-border bg-white p-4 transition-colors",
                      editingId === profile.id && "border-blue-400 bg-blue-50/30"
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-foreground">{profile.name}</h3>
                          <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {profile.version}
                          </span>
                          {isShellRef && (
                            <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">
                              Project Shell Preset
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">
                          Sheet: <strong className="text-foreground">{profile.sheetName}</strong> ·
                          Header: Baris {profile.headerRow} · Data Start: Baris {profile.dataStartRow} ·
                          Format: {profile.dateFormat}
                        </p>
                      </div>

                      {canWrite && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => duplicateAsNew(profile)}
                            title="Duplikasi sebagai versi baru"
                            className="h-8 px-2"
                          >
                            <CopyPlus className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => startEdit(profile)}
                            aria-label={`Edit ${profile.name}`}
                            className="h-8 px-2"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => handleDelete(profile)}
                            aria-label={`Hapus ${profile.name}`}
                            className="h-8 px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {MAPPING_FIELD_META.map((field) => (
                        <div
                          key={field.key}
                          className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                        >
                          <p className="truncate text-[10px] font-medium uppercase text-slate-500">
                            {field.key}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-xs font-semibold text-foreground">
                            {profile.columnMapping[field.key] || "—"}
                          </p>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
