"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Download, FileSpreadsheet, History, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/features/project/schema";
import { InsulationExportButton } from "@/features/insulation/insulation-export-button";
import { countReportPeriods, parseIsoDate, reportPeriod, toIsoDate, type ReportPeriodType } from "@/lib/insulation-report";
import { progressReportTemplates, type ProgressReportTemplate } from "@/lib/progress-report";
import { PROGRESS_TEMPLATE_META } from "./templates";

interface ExcelExportViewProps {
  activeProject: ProjectSummary | null;
  canExport: boolean;
  workItemCount: number;
  history: { id: string; summary: string; actorName: string; createdAt: string }[];
}

const MAX_PERIOD = 260;

async function downloadXlsx(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      return body?.error ?? "Gagal membuat file Excel.";
    }
    const filename = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "progress.xlsx";
    const objectUrl = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
    return null;
  } catch {
    return "Gagal mengunduh file Excel. Periksa koneksi lalu coba lagi.";
  }
}

function Notice({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <section className="rounded-md border border-border bg-white p-8 text-center">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{text}</p>
      <Button asChild className="mt-5" size="sm">
        <Link href={href}>
          {action} <ArrowUpRight className="size-4" />
        </Link>
      </Button>
    </section>
  );
}

export function ExcelExportView({ activeProject, canExport, workItemCount, history }: ExcelExportViewProps) {
  const router = useRouter();
  const start = parseIsoDate(activeProject?.startDate);
  const [template, setTemplate] = useState<ProgressReportTemplate>("weekly");
  const [periodChoice, setPeriodChoice] = useState<ReportPeriodType>("week");
  const [index, setIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState<"report" | "sample" | null>(null);
  const [error, setError] = useState<{ source: "report" | "sample"; text: string } | null>(null);

  const fixedPeriod = template === "weekly" ? "week" : template === "monthly" ? "month" : null;
  const type = fixedPeriod ?? periodChoice;
  const n = index ?? (start ? countReportPeriods(start, new Date(), type) : 1);
  const period = start ? reportPeriod(start, type, n) : null;

  async function run(source: "report" | "sample", url: string) {
    setBusy(source);
    setError(null);
    const failure = await downloadXlsx(url);
    setBusy(null);
    if (failure) setError({ source, text: failure });
    else router.refresh();
  }

  const header = (
    <div>
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        ESTIMA / {activeProject ? `${activeProject.code} / ` : ""}Excel Integration
      </p>
      <h1 className="mt-1.5 text-2xl font-semibold">Export Laporan Progress</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Unduh laporan mingguan dan bulanan untuk client. Kolom Approved dan Pending selalu dipisah.
      </p>
      <nav className="mt-4 flex gap-1 border-b border-border text-sm" aria-label="Tab Excel Integration">
        <Link href="/excel-integration" className="px-3 py-2 text-muted-foreground hover:text-foreground">
          Import &amp; Profiles
        </Link>
        <span aria-current="page" className="border-b-2 border-primary px-3 py-2 font-semibold">
          Export
        </span>
      </nav>
    </div>
  );

  if (!activeProject || !canExport || workItemCount === 0) {
    return (
      <div className="space-y-6">
        {header}
        {!activeProject ? (
          <Notice title="Belum ada proyek aktif" text="Pilih atau buat proyek terlebih dahulu." href="/projects" action="Buka Projects" />
        ) : !canExport ? (
          <Notice
            title="Akses export terbatas"
            text="Export Excel hanya untuk Project Control, Planner, Project Manager, atau Admin."
            href="/dashboard"
            action="Kembali ke Dashboard"
          />
        ) : (
          <Notice
            title="Belum ada Work Item"
            text="Laporan progress disusun dari Work Item proyek. Tambahkan Work Item terlebih dahulu."
            href="/wbs"
            action="Buka WBS & Work Items"
          />
        )}
      </div>
    );
  }

  const inputClass = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";

  return (
    <div className="space-y-6">
      {header}

      <section className="rounded-md border border-border bg-white p-5">
        <fieldset>
          <legend className="text-sm font-semibold">Pilih template</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {progressReportTemplates.map((key) => (
              <label
                key={key}
                className={cn(
                  "flex cursor-pointer flex-col rounded-md border p-4 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-primary",
                  template === key ? "border-primary bg-slate-50" : "border-border hover:border-slate-400"
                )}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="radio"
                    name="template"
                    value={key}
                    checked={template === key}
                    onChange={() => {
                      setTemplate(key);
                      setIndex(null);
                    }}
                    className="accent-blue-700"
                  />
                  {PROGRESS_TEMPLATE_META[key].label}
                </span>
                <span className="mt-2 text-xs leading-5 text-muted-foreground">{PROGRESS_TEMPLATE_META[key].description}</span>
                <span className="mt-2 text-xs text-slate-600">{PROGRESS_TEMPLATE_META[key].sheets}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-border pt-4">
          <label className="text-xs font-medium text-slate-600">
            <span className="mb-1 block">Periode</span>
            <select
              value={type}
              disabled={fixedPeriod !== null}
              onChange={(e) => {
                setPeriodChoice(e.target.value as ReportPeriodType);
                setIndex(null);
              }}
              className={cn(inputClass, "disabled:opacity-60")}
            >
              <option value="week">Mingguan (W-n)</option>
              <option value="month">Bulanan (M-n)</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600">
            <span className="mb-1 block">{type === "week" ? "Minggu ke" : "Bulan ke"}</span>
            <input
              type="number"
              min={1}
              max={MAX_PERIOD}
              value={n}
              onChange={(e) => setIndex(Math.max(1, Math.min(MAX_PERIOD, Math.trunc(Number(e.target.value)) || 1)))}
              className={cn(inputClass, "w-20 font-mono")}
            />
          </label>
          <Button
            onClick={() =>
              run(
                "report",
                `/api/reports/progress?${new URLSearchParams({ projectId: activeProject.id, template, period: type, n: String(n) })}`
              )
            }
            disabled={busy !== null || !start}
            data-testid="progress-export-xlsx"
          >
            {busy === "report" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Export .xlsx
          </Button>
          <p className="pb-2 text-xs text-muted-foreground">
            {period
              ? `${toIsoDate(period.start)} s.d. ${toIsoDate(period.end)} · ${workItemCount} Work Item`
              : "Isi Start Date proyek dulu agar periode bisa dihitung."}
          </p>
        </div>
        {error?.source === "report" && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error.text}
          </p>
        )}
      </section>

      <InsulationExportButton projectId={activeProject.id} startDate={activeProject.startDate} canExport={activeProject.role !== "planner"} variant="card" />

      <section className="rounded-md border border-border bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="size-4 shrink-0 text-emerald-700" />
              <h2 className="font-semibold">Contoh workbook import</h2>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
              File .xlsx berisi Work Item proyek {activeProject.code} dengan kolom Template Standar ESTIMA. Pakai file ini untuk
              mencoba import tanpa menyusun template sendiri.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            disabled={busy !== null}
            onClick={() => run("sample", `/api/excel/sample-workbook?projectId=${encodeURIComponent(activeProject.id)}`)}
            data-testid="import-sample-xlsx"
          >
            {busy === "sample" ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
            Unduh contoh
          </Button>
        </div>
        {error?.source === "sample" && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error.text}
          </p>
        )}
      </section>

      <section className="rounded-md border border-border bg-white p-5">
        <div className="flex items-center gap-2">
          <History className="size-4 text-slate-600" />
          <h2 className="font-semibold">Riwayat export</h2>
        </div>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Belum ada export pada proyek ini.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {history.map((log) => (
              <li key={log.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
                <span>{log.summary}</span>
                <span className="text-xs text-muted-foreground">
                  {log.actorName} ·{" "}
                  {new Date(log.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
