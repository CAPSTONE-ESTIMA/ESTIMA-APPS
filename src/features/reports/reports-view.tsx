"use client";

import Link from "next/link";
import {
  Download,
  Printer,
  FolderKanban,
  ArrowUpRight,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CostBasis, ProjectSummary } from "@/features/project/schema";
import {
  SCAFFOLD_STATUS_META,
  SCAFFOLD_TAG_META,
  calcScaffoldVolume,
  type ScaffoldItem,
} from "@/features/scaffolding/schema";
import type { InsulationWorkItem } from "@/features/insulation/schema";
import type { PlanningActivityItem } from "@/features/planning/schema";
import type { DailyReportItem } from "@/features/daily-reports/schema";
import type { ManpowerItem } from "@/features/manpower/schema";
import { isMaterialLowStock, type MaterialItem } from "@/features/materials/schema";
import type { QaInspectionItem } from "@/features/quality/schema";
import type { PunchItemRecord } from "@/features/punchlist/schema";
import { InsulationExportButton } from "@/features/insulation/insulation-export-button";
import { computeQaPassRate, summarizeClientApproval } from "@/lib/qa-metrics";
import { computeResourceCostRecap, formatIdr } from "@/lib/cost-recap";
import { computeCanonicalProgress } from "@/lib/progress-engine";
import { isPunchOverdue, todayInTimeZone } from "@/lib/punch-rules";
import { isOpenRequest } from "@/lib/material-rules";
import { snapshotHealth, snapshotToRows, type ExecutiveSnapshot } from "@/lib/executive-snapshot";
import type { WorkItemRecord } from "@/features/wbs/schema";
import type { ProgressEntryRecord } from "@/features/progress/schema";
import type { MaterialTransactionItem } from "@/features/materials/schema";
import { cn } from "@/lib/utils";
import { CostRecapSection } from "./cost-recap-section";

interface ReportsViewProps {
  activeProject: ProjectSummary | null;
  scaffolds: ScaffoldItem[];
  insulation: InsulationWorkItem[];
  planning: PlanningActivityItem[];
  dailyReports: DailyReportItem[];
  manpower: ManpowerItem[];
  materials: MaterialItem[];
  qaInspections: QaInspectionItem[];
  punchItems: PunchItemRecord[];
  costBasis: CostBasis;
  workItems: WorkItemRecord[];
  progressEntries: ProgressEntryRecord[];
  weightBasis: "weight_factor" | "contract_qty";
  materialTransactions: MaterialTransactionItem[];
  canExportInsulationXlsx?: boolean;
  canExportProgressXlsx?: boolean;
}

function SnapshotGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded border border-slate-200 bg-slate-50/70 p-4 print:break-inside-avoid print:bg-white">
      <p className="border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">{title}</p>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

function SnapshotMetric({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "danger" | "muted";
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase text-slate-500">{label}</p>
      <p
        className={cn(
          "mt-0.5 font-mono text-xl font-semibold",
          tone === "danger" ? "text-red-700" : tone === "muted" ? "text-base italic text-amber-700" : "text-foreground"
        )}
      >
        {value}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function escapeCsv(val: unknown): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const bom = "\uFEFF";
  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) => r.map(escapeCsv).join(",")),
  ];
  const blob = new Blob([bom + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ReportsView({
  activeProject,
  scaffolds,
  insulation,
  planning,
  dailyReports,
  manpower,
  materials,
  qaInspections,
  punchItems,
  costBasis,
  workItems,
  progressEntries,
  weightBasis,
  materialTransactions,
  canExportInsulationXlsx = false,
  canExportProgressXlsx = false,
}: ReportsViewProps) {
  if (!activeProject) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / Reports
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold">Project Reports &amp; Exports</h1>
        </div>
        <section className="rounded-md border border-border bg-white p-10 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-600">
            <FolderKanban className="size-6" />
          </div>
          <h2 className="text-base font-semibold">Pilih atau buat proyek terlebih dahulu</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Laporan eksekutif dan export spreadsheet (CSV/Excel) dibuat berdasarkan data proyek aktif.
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

  const today = todayInTimeZone();
  const code = activeProject.code;

  const totalPlanWeight = planning.reduce((s, a) => s + a.weightPercent, 0);
  const weightedPlan =
    totalPlanWeight > 0
      ? Number(
          (
            planning.reduce((s, a) => s + a.plannedProgress * a.weightPercent, 0) / totalPlanWeight
          ).toFixed(1)
        )
      : 0;
  const weightedActual =
    totalPlanWeight > 0
      ? Number(
          (
            planning.reduce((s, a) => s + a.actualProgress * a.weightPercent, 0) / totalPlanWeight
          ).toFixed(1)
        )
      : 0;
  const greenScaffolds = scaffolds.filter((s) => s.tagStatus === "green").length;
  const scaffoldVol = Number(
    scaffolds
      .filter((s) => s.status !== "closed")
      .reduce((s, x) => s + calcScaffoldVolume(x.lengthM, x.widthM, x.heightM), 0)
      .toFixed(1)
  );
  const avgIns =
    insulation.length > 0
      ? Math.round(insulation.reduce((s, i) => s + i.progressPercent, 0) / insulation.length)
      : 0;
  const lowStock = materials.filter((m) => isMaterialLowStock(m)).length;
  const qaPass = computeQaPassRate(qaInspections);
  const qaApproval = summarizeClientApproval(qaInspections);
  const openPunch = punchItems.filter((p) => p.status !== "closed").length;
  const catAOpen = punchItems.filter((p) => p.category === "cat_a" && p.status !== "closed").length;
  const costRecap = computeResourceCostRecap({ manpower, materials, costBasis });
  const progress = computeCanonicalProgress(
    workItems.map((w) => ({
      id: w.id,
      itemCode: w.itemCode,
      description: w.description,
      uom: w.uom,
      contractQty: w.contractQty,
      weightFactor: w.weightFactor,
      plannedQtyToDate: w.plannedQtyToDate,
    })),
    progressEntries.map((e) => ({
      workItemId: e.workItemId,
      periodLabel: e.periodLabel,
      entryDate: e.entryDate,
      qtyThisPeriod: e.qtyThisPeriod,
      status: e.status,
    })),
    weightBasis
  );
  const hasWorkItems = workItems.length > 0;
  const openNcr = qaInspections.filter(
    (r) => (r.recordType === "ncr" || r.result === "failed") && r.result !== "passed"
  ).length;
  const overduePunch = punchItems.filter((p) => isPunchOverdue(p, today)).length;
  const openMaterialRequests = materialTransactions.filter(isOpenRequest).length;

  const snapshot: ExecutiveSnapshot = {
    generatedOn: today,
    project: {
      code: activeProject.code,
      name: activeProject.name,
      client: activeProject.client,
      location: activeProject.location,
    },
    progress: {
      workItemCount: progress.itemCount,
      approvedActualPercent: hasWorkItems ? progress.approvedActualPercent : null,
      plannedPercent: hasWorkItems ? progress.plannedPercent : null,
      pendingPercent: hasWorkItems ? progress.pendingPercent : null,
      variancePercent: hasWorkItems ? progress.variancePercent : null,
      overrunItemCount: progress.overrunItemCount,
      scheduleActualPercent: totalPlanWeight > 0 ? weightedActual : null,
      scheduleBaselinePercent: totalPlanWeight > 0 ? weightedPlan : null,
    },
    quality: {
      rfiEvaluated: qaPass.evaluated,
      rfiPassed: qaPass.passed,
      passRate: qaPass.rate,
      clientApprovalRate: qaApproval.rate,
      openNcr,
      openPunch,
      catAOpen,
      overduePunch,
    },
    resources: {
      activeManpower: manpower.filter((m) => m.status === "active").length,
      totalManpower: manpower.length,
      manhours: costRecap.manpower.manhours,
      manpowerCost: costRecap.manpower.cost,
      materialCost: costRecap.material.cost,
      totalCost: costRecap.totalCost,
      lowStockItems: lowStock,
      openMaterialRequests,
    },
  };
  const health = snapshotHealth(snapshot);

  function exportSnapshotCsv() {
    downloadCsv(`${code}_executive_snapshot_${today}.csv`, ["Bagian", "Indikator", "Nilai", "Keterangan"], snapshotToRows(snapshot));
  }

  const projectSettingsHref =
    activeProject.role === "manager" ? `/projects/${encodeURIComponent(activeProject.code)}` : null;

  const exportCatalog = [
    {
      title: "Scaffold Register Report",
      desc: "Daftar unit scaffold, dimensi, volume m³, ScaffTag, status, dan jadwal inspeksi.",
      count: `${scaffolds.length} unit · ${scaffoldVol} m³`,
      onExport: () =>
        downloadCsv(
          `${code}_scaffold_report_${today}.csv`,
          ["Scaffold ID", "Area", "Location", "Type", "Load Class", "L(m)", "W(m)", "H(m)", "Volume(m3)", "Tag", "Status", "Last Insp", "Next Insp"],
          scaffolds.map((s) => [
            s.scaffoldCode, s.area, s.location, s.scaffoldType, s.loadClass,
            s.lengthM, s.widthM, s.heightM, calcScaffoldVolume(s.lengthM, s.widthM, s.heightM),
            SCAFFOLD_TAG_META[s.tagStatus].shortLabel, SCAFFOLD_STATUS_META[s.status].label, s.lastInspectionDate ?? "", s.nextInspectionDate ?? "",
          ])
        ),
    },
    {
      title: "Insulation Progress Report",
      desc: "Register work item insulasi, spesifikasi material, thickness, cladding, qty, dan progress %.",
      count: `${insulation.length} item · avg ${avgIns}%`,
      onExport: () =>
        downloadCsv(
          `${code}_insulation_report_${today}.csv`,
          ["Work Code", "Area", "Work Package", "Equipment/Line", "Type", "Material", "Thickness(mm)", "Cladding", "Qty", "Unit", "Stage", "Progress(%)"],
          insulation.map((i) => [
            i.workCode, i.area, i.workPackage, i.equipmentOrLine, i.insulationType,
            i.material, i.thicknessMm, i.claddingType, i.quantity, i.unit, i.status, i.progressPercent,
          ])
        ),
    },
    {
      title: "Master Schedule & S-Curve Data",
      desc: "Baseline planned vs actual dates, bobot, persentase progres, dan kendala.",
      count: `${planning.length} aktivitas · Actual ${weightedActual}%`,
      onExport: () =>
        downloadCsv(
          `${code}_planning_report_${today}.csv`,
          ["Activity ID", "Name", "Area", "Work Package", "Discipline", "Weight(%)", "Planned Start", "Planned Finish", "Planned(%)", "Actual(%)", "Status", "Constraints"],
          planning.map((a) => [
            a.activityCode, a.name, a.area, a.workPackage, a.discipline, a.weightPercent,
            a.plannedStart, a.plannedFinish, a.plannedProgress, a.actualProgress, a.status, a.constraints ?? "",
          ])
        ),
    },
    {
      title: "Daily Progress & Manhour Log",
      desc: "Rekap laporan harian per shift, POB, jam kerja regular/OT, cuaca, dan catatan HSE.",
      count: `${dailyReports.length} laporan`,
      onExport: () =>
        downloadCsv(
          `${code}_daily_reports_${today}.csv`,
          ["Report No", "Date", "Shift", "Weather", "Area", "Supervisor", "POB", "Regular Hrs", "OT Hrs", "Status", "Summary", "Constraints"],
          dailyReports.map((r) => [
            r.reportCode, r.reportDate, r.shift, r.weather, r.area, r.supervisorName,
            r.manpowerCount, r.regularHours, r.overtimeHours, r.status, r.activitiesSummary, r.constraints ?? "",
          ])
        ),
    },
    {
      title: "Manpower & Certification Register",
      desc: "Personel proyek, posisi, trade, crew, sertifikasi & masa berlaku, serta total manhours.",
      count: `${manpower.length} personel`,
      onExport: () =>
        downloadCsv(
          `${code}_manpower_report_${today}.csv`,
          ["Employee ID", "Full Name", "Position", "Trade", "Crew", "Certification", "Cert Expiry", "Mob Date", "Regular Hrs", "OT Hrs", "Status"],
          manpower.map((m) => [
            m.employeeCode, m.fullName, m.position, m.trade, m.crew,
            m.certification ?? "", m.certExpiry ?? "", m.mobilizationDate ?? "",
            m.regularHoursTotal, m.overtimeHoursTotal, m.status,
          ])
        ),
    },
    {
      title: "Material & Warehouse Stock Report",
      desc: "Saldo stok available/reserved/issued, minimum stock alert, dan lifecycle material.",
      count: `${materials.length} SKU · ${lowStock} low stock`,
      onExport: () =>
        downloadCsv(
          `${code}_materials_report_${today}.csv`,
          ["Material Code", "Name", "Category", "Warehouse", "Unit", "Available", "Reserved", "Issued", "Min Stock", "Lifecycle"],
          materials.map((m) => [
            m.materialCode, m.name, m.category, m.warehouse, m.unit,
            m.stockAvailable, m.stockReserved, m.stockIssued, m.minStock, m.lifecycleStatus,
          ])
        ),
    },
    {
      title: "Permintaan & Mutasi Gudang",
      desc: "Riwayat Request (tertaut Work Item), Issue, dan Return material beserta status dan pelaku.",
      count: `${materialTransactions.length} transaksi · ${openMaterialRequests} permintaan terbuka`,
      onExport: () =>
        downloadCsv(
          `${code}_material_transactions_${today}.csv`,
          ["Waktu (UTC)", "Jenis", "Material Code", "Material", "Qty", "Unit", "Work Item", "Status", "Oleh", "Catatan"],
          materialTransactions.map((t) => [
            t.createdAt, t.type, t.materialCode, t.materialName, t.qty, t.unit,
            t.workItemCode ?? "", t.status, t.createdByName ?? "", t.notes ?? "",
          ])
        ),
    },
    {
      title: "Rekap Biaya Sumber Daya",
      desc: "Biaya manpower per trade (manhour × tarif) dan material issued (qty × valuasi); tarif kosong = Belum tersedia.",
      count: `Total ${formatIdr(costRecap.totalCost)}`,
      onExport: () =>
        downloadCsv(
          `${code}_cost_recap_${today}.csv`,
          ["Komponen", "Item", "Qty", "Satuan", "Tarif (IDR)", "Biaya (IDR)"],
          [
            ...costRecap.manpower.lines.map((l) => [
              "Manpower", l.trade, l.manhours, "jam",
              costRecap.manpower.hourlyRate ?? "Belum tersedia", l.cost ?? "Belum tersedia",
            ]),
            ...costRecap.material.lines.map((l) => [
              "Material", `${l.materialCode} ${l.name}`, l.qtyIssued, l.unit,
              costRecap.material.unitRate ?? "Belum tersedia", l.cost ?? "Belum tersedia",
            ]),
            ["Total", "Manpower", costRecap.manpower.manhours, "jam", "", costRecap.manpower.cost ?? "Belum tersedia"],
            ["Total", "Material", costRecap.material.qtyIssued, "unit", "", costRecap.material.cost ?? "Belum tersedia"],
            ["Total", "Sumber Daya", "", "", "", costRecap.totalCost ?? "Belum tersedia"],
          ]
        ),
    },
    {
      title: "QA/QC Inspection & NCR Report",
      desc: "Daftar RFI & NCR, referensi unit, inspector, hasil verifikasi, dan status Client Approval.",
      count: `${qaInspections.length} dokumen · ${qaPass.passed} passed · pass rate ${qaPass.rate === null ? "—" : `${qaPass.rate}%`}`,
      onExport: () =>
        downloadCsv(
          `${code}_qaqc_report_${today}.csv`,
          ["RFI/NCR No", "Type", "Discipline", "Reference", "Area", "Title", "Inspector", "Date", "Result", "Client Approval", "Findings", "Corrective Action"],
          qaInspections.map((q) => [
            q.inspectionCode, q.recordType, q.discipline, q.referenceCode, q.area, q.title,
            q.inspectorName, q.inspectionDate, q.result, q.clientApproval, q.findings ?? "", q.correctiveAction ?? "",
          ])
        ),
    },
    {
      title: "Punch List & Handover Status",
      desc: "Temuan Cat A/B/C, prioritas, PIC, due date, status rework, dan verifikasi penutupan.",
      count: `${punchItems.length} temuan · ${openPunch} open`,
      onExport: () =>
        downloadCsv(
          `${code}_punchlist_report_${today}.csv`,
          ["Punch No", "Area", "Reference", "Category", "Priority", "Description", "PIC", "Due Date", "Status", "Corrective Action"],
          punchItems.map((p) => [
            p.punchCode, p.area, p.referenceCode, p.category, p.priority,
            p.description, p.picName, p.dueDate, p.status, p.correctiveAction ?? "",
          ])
        ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header (layar) */}
      <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / {activeProject.code} / Reports
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold text-foreground">
            Executive Project Control Reports
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ringkasan progress, kualitas, dan sumber daya; cetak Executive Snapshot ke PDF dan unduh spreadsheet CSV/Excel.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportSnapshotCsv}>
            <Download className="size-4" />
            Export Snapshot CSV
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" />
            Cetak / Simpan PDF
          </Button>
        </div>
      </div>

      {/* Kop laporan (hanya saat cetak) */}
      <div className="hidden border-b-2 border-slate-900 pb-3 print:block">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          ESTIMA · Executive Snapshot · Dicetak {snapshot.generatedOn}
        </p>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">
          [{activeProject.code}] {activeProject.name}
        </h1>
        <p className="text-xs text-slate-600">
          Klien: {activeProject.client}
          {activeProject.location ? ` · ${activeProject.location}` : ""}
          {activeProject.startDate ? ` · Periode ${activeProject.startDate} s.d. ${activeProject.endDate ?? "—"}` : ""}
        </p>
      </div>

      {/* Executive Snapshot */}
      <section className="rounded-md border border-border bg-white p-6 print:break-inside-avoid print:border-slate-300">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="font-mono text-xs font-semibold uppercase text-slate-500">
              EXECUTIVE SNAPSHOT · {snapshot.generatedOn}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-foreground print:hidden">
              [{activeProject.code}] {activeProject.name}
            </h2>
            <p className="text-xs text-muted-foreground print:hidden">
              Klien: {activeProject.client} {activeProject.location ? `· ${activeProject.location}` : ""}
            </p>
          </div>
          {health.level === "attention" ? (
            <span className="inline-flex items-center gap-1.5 rounded border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              <AlertTriangle className="size-3.5" />
              Perlu Perhatian: {health.reasons.join(" · ")}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="size-3.5" />
              Operasi Terkendali
            </span>
          )}
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-3 print:grid-cols-3">
          <SnapshotGroup title="Progress">
            <SnapshotMetric
              label="Approved Actual vs Planned"
              value={snapshot.progress.approvedActualPercent === null ? "—" : `${snapshot.progress.approvedActualPercent}%`}
              hint={
                snapshot.progress.workItemCount === 0
                  ? "Belum ada Work Item"
                  : `Planned ${snapshot.progress.plannedPercent}% · variance ${snapshot.progress.variancePercent}%`
              }
            />
            <SnapshotMetric
              label="Pending Review"
              value={snapshot.progress.pendingPercent === null ? "—" : `${snapshot.progress.pendingPercent}%`}
              hint={`${snapshot.progress.workItemCount} Work Item · ${snapshot.progress.overrunItemCount} overrun`}
            />
            <SnapshotMetric
              label="Master Schedule"
              value={snapshot.progress.scheduleActualPercent === null ? "—" : `${snapshot.progress.scheduleActualPercent}%`}
              hint={`Baseline ${snapshot.progress.scheduleBaselinePercent ?? "—"}% · ${greenScaffolds}/${scaffolds.length} scaffold Green · insulasi avg ${avgIns}%`}
            />
          </SnapshotGroup>

          <SnapshotGroup title="Kualitas">
            <SnapshotMetric
              label="RFI Pass Rate"
              value={qaPass.rate === null ? "—" : `${qaPass.rate}%`}
              hint={`${qaPass.passed}/${qaPass.evaluated} RFI passed · ${snapshot.quality.openNcr} NCR terbuka`}
            />
            <SnapshotMetric
              label="Client Approval"
              value={qaApproval.rate === null ? "—" : `${qaApproval.rate}%`}
              hint="Dari inspeksi yang membutuhkan approval client"
            />
            <SnapshotMetric
              label="Punch List Open"
              value={String(openPunch)}
              hint={`${catAOpen} Cat A · ${snapshot.quality.overduePunch} overdue`}
              tone={catAOpen > 0 ? "danger" : undefined}
            />
          </SnapshotGroup>

          <SnapshotGroup title="Sumber Daya">
            <SnapshotMetric
              label="Manpower & Manhour"
              value={`${snapshot.resources.manhours.toLocaleString("id-ID")} jam`}
              hint={`${snapshot.resources.activeManpower} aktif dari ${snapshot.resources.totalManpower} personel`}
            />
            <SnapshotMetric
              label="Total Biaya Sumber Daya"
              value={formatIdr(snapshot.resources.totalCost)}
              hint={`Manpower ${formatIdr(snapshot.resources.manpowerCost)} · Material ${formatIdr(snapshot.resources.materialCost)}`}
              tone={snapshot.resources.totalCost === null ? "muted" : undefined}
            />
            <SnapshotMetric
              label="Material"
              value={`${lowStock} low stock`}
              hint={`${materials.length} SKU · ${snapshot.resources.openMaterialRequests} permintaan terbuka`}
              tone={lowStock > 0 ? "danger" : undefined}
            />
          </SnapshotGroup>
        </div>
      </section>

      <CostRecapSection recap={costRecap} settingsHref={projectSettingsHref} />

      <p className="hidden text-[10px] text-slate-500 print:block">
        Dokumen ini dihasilkan otomatis oleh ESTIMA dari data proyek per {snapshot.generatedOn}. Progress hanya menghitung
        entri yang sudah disetujui (Approved Actual); rekap biaya bersifat estimasi operasional, bukan laporan akuntansi.
      </p>

      {/* Export Center */}
      <div className="print:hidden">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-600">
          Export Spreadsheet Register (CSV / Excel)
        </h2>
        <div className="mb-4">
          <InsulationExportButton
            projectId={activeProject.id}
            startDate={activeProject.startDate}
            canExport={canExportInsulationXlsx}
            variant="card"
          />
        </div>
        {canExportProgressXlsx && (
          <Link
            href="/excel-integration/export"
            className="mb-4 flex items-center justify-between gap-4 rounded-md border border-border bg-white p-5 hover:border-slate-400"
          >
            <span>
              <span className="block font-semibold text-foreground">Laporan progress Work Item (.xlsx)</span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                Template mingguan, bulanan, weighted, dan full workbook dengan kolom Approved dan Pending terpisah.
              </span>
            </span>
            <ArrowUpRight className="size-4 shrink-0" />
          </Link>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {exportCatalog.map((rep) => (
            <section
              key={rep.title}
              className="flex flex-col justify-between gap-4 rounded-md border border-border bg-white p-5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="size-4 shrink-0 text-emerald-700" />
                  <h3 className="font-semibold text-foreground">{rep.title}</h3>
                </div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{rep.desc}</p>
                <p className="mt-2 font-mono text-[11px] font-medium text-slate-600">{rep.count}</p>
              </div>
              <Button size="sm" variant="outline" onClick={rep.onExport} className="shrink-0">
                <Download className="size-3.5" />
                Export CSV
              </Button>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
