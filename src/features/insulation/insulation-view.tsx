"use client";

import { useMemo, useState, useTransition } from "react";
import { summarizeInsulationStages, stageStep } from "@/lib/insulation-stages";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  FolderKanban,
  ArrowUpRight,
  Thermometer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/features/project/schema";
import type { WorkItemOption } from "@/features/wbs/schema";
import {
  INSULATION_STATUS_META,
  INSULATION_TYPE_META,
  INSULATION_UNIT_LABELS,
  insulationStatusValues,
  type InsulationStatus,
  type InsulationType,
  type InsulationWorkItem,
} from "./schema";
import { deleteInsulationAction, updateInsulationStatusAction } from "./actions";
import {
  EQUIPMENT_CATEGORY_META,
  INSULATION_GROUP_META,
  contractSurfaceM2,
  groupInsulationRows,
  insulationRowCode,
  needsSurfaceData,
  surfaceFactor,
  type SurfaceRule,
} from "@/lib/insulation-surface";
import { InsulationFormModal } from "./insulation-form-modal";
import { InsulationExportButton } from "@/features/insulation/insulation-export-button";

interface InsulationViewProps {
  activeProject: ProjectSummary | null;
  /** Project Control / PM / Admin may download the client Excel workbook (SCRUM-86). */
  canExport?: boolean;
  items: InsulationWorkItem[];
  workItems: WorkItemOption[];
  surfaceRule: SurfaceRule;
}

const TYPE_FILTERS: { value: "all" | InsulationType; label: string }[] = [
  { value: "all", label: "Semua Tipe" },
  { value: "hot", label: "Hot" },
  { value: "cold", label: "Cold" },
  { value: "cryogenic", label: "Cryogenic" },
  { value: "acoustic", label: "Acoustic" },
  { value: "personnel_protection", label: "PP" },
  { value: "heat_tracing", label: "Tracing" },
];

const m2Format = (value: number) => value.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function InsulationView({ activeProject, items, workItems, surfaceRule, canExport = false }: InsulationViewProps) {
  const router = useRouter();
  const workItemCodes = useMemo(() => new Map(workItems.map((w) => [w.id, w.itemCode])), [workItems]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | InsulationType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | InsulationStatus>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InsulationWorkItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [grouped, setGrouped] = useState(false);
  const m2Of = useMemo(() => (item: InsulationWorkItem) => contractSurfaceM2(item, surfaceRule), [surfaceRule]);

  const stats = useMemo(() => {
    const total = items.length;
    const avgProgress =
      total > 0
        ? Math.round(items.reduce((sum, i) => sum + i.progressPercent, 0) / total)
        : 0;
    // SCRUM-85: total M² kontrak from the surface formula; rows that cannot be converted are counted separately.
    const totalM2 = items.reduce((sum, i) => sum + (m2Of(i) ?? 0), 0);
    const incomplete = items.filter((i) => needsSurfaceData(i)).length;
    const qcPending = items.filter((i) => i.status === "qc_inspection").length;
    const punchList = items.filter((i) => i.status === "punch_list").length;
    const completed = items.filter((i) => i.status === "completed").length;

    return {
      total,
      avgProgress,
      totalM2: Number(totalM2.toFixed(2)),
      incomplete,
      qcPending,
      punchList,
      completed,
    };
  }, [items, m2Of]);

  const stageSummary = useMemo(() => summarizeInsulationStages(items), [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== "all" && item.insulationType !== typeFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.workCode.toLowerCase().includes(q) ||
        item.area.toLowerCase().includes(q) ||
        item.workPackage.toLowerCase().includes(q) ||
        item.equipmentOrLine.toLowerCase().includes(q) ||
        item.material.toLowerCase().includes(q) ||
        item.claddingType.toLowerCase().includes(q)
      );
    });
  }, [items, search, typeFilter, statusFilter]);

  if (!activeProject) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / Insulation
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold">Insulation Work Register</h1>
        </div>
        <section className="rounded-md border border-border bg-white p-10 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-600">
            <FolderKanban className="size-6" />
          </div>
          <h2 className="text-base font-semibold">Pilih atau buat proyek terlebih dahulu</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Work register insulasi selalu terikat pada satu proyek aktif. Buat proyek pertama Anda di modul Projects.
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

  const canWrite = [
    "manager",
    "project_control",
    "planner",
    "supervisor",
    "inspector",
  ].includes(activeProject.role);
  const canDelete = activeProject.role === "manager";

  function handleInlineStatusChange(item: InsulationWorkItem, nextStatus: InsulationStatus) {
    if (!activeProject || nextStatus === item.status) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateInsulationStatusAction(activeProject.id, item.id, nextStatus);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      const nextMeta = INSULATION_STATUS_META[nextStatus];
      setFeedback({
        type: "success",
        text: `Stage ${item.workCode} diperbarui ke "${nextMeta.label}" (${nextMeta.defaultProgress}%).`,
      });
      router.refresh();
    });
  }

  function handleDelete(item: InsulationWorkItem) {
    if (!activeProject) return;
    if (!window.confirm(`Hapus work item ${item.workCode}? Aksi ini akan tercatat di audit log.`)) {
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteInsulationAction(activeProject.id, item.id);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({ type: "success", text: `Work item ${item.workCode} berhasil dihapus.` });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / {activeProject.code} / Insulation
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold text-foreground">
            Insulation Work Register &amp; Progress Tracker
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pelacakan pekerjaan Hot, Cold, Cryogenic, &amp; Acoustic insulation beserta material, cladding, kuantitas, dan tahap QC.
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <InsulationExportButton
            projectId={activeProject.id}
            startDate={activeProject.startDate}
            canExport={canExport}
          />
          {canWrite && (
            <Button
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus className="size-4" />
              Tambah Work Item
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section className="rounded-md border border-border bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Total Work Items
          </h2>
          <p className="mt-3 font-mono text-3xl font-semibold text-foreground">{stats.total}</p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            {stats.totalM2 > 0 ? `${m2Format(stats.totalM2)} m² kontrak (luas permukaan)` : "Line & equipment terdaftar"}
          </p>
          {stats.incomplete > 0 && (
            <p className="mt-1 text-[11px] font-medium text-amber-700">
              {stats.incomplete} item perlu dilengkapi (kategori / ukuran pipa)
            </p>
          )}
        </section>

        <section className="rounded-md border border-blue-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-blue-700">
            Rata-rata Progress Fisik
          </h2>
          <p className="mt-3 font-mono text-3xl font-semibold text-blue-700">{stats.avgProgress}%</p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${stats.avgProgress}%` }}
            />
          </div>
        </section>

        <section className="rounded-md border border-amber-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-800">
            QC Inspection &amp; Punch
          </h2>
          <p className="mt-3 font-mono text-3xl font-semibold text-amber-700">
            {stats.qcPending + stats.punchList}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {stats.qcPending} QC Inspection · {stats.punchList} Punch List
          </p>
        </section>

        <section className="rounded-md border border-emerald-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            Completed / Handover
          </h2>
          <p className="mt-3 font-mono text-3xl font-semibold text-emerald-700">{stats.completed}</p>
          <p className="mt-2 text-xs text-muted-foreground">Lolos QC &amp; selesai dipasang</p>
        </section>
      </div>

      {/* 8-stage pipeline (SCRUM-57): item count per stage; click a stage to filter the register. */}
      <section aria-label="Ringkasan item per stage" className="rounded-md border border-border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Progress 8 Tahap — jumlah item per stage
          </h2>
          {statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Tampilkan semua stage
            </button>
          )}
        </div>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {insulationStatusValues.map((stage) => {
            const meta = INSULATION_STATUS_META[stage];
            const count = stageSummary.counts[stage];
            const active = statusFilter === stage;
            return (
              <li key={stage}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(active ? "all" : stage)}
                  className={cn(
                    "flex h-full w-full flex-col rounded-md border px-3 py-2.5 text-left transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : count > 0
                      ? cn(meta.badgeClass, "hover:brightness-95")
                      : "border-slate-200 bg-white text-slate-400 hover:bg-slate-50"
                  )}
                >
                  <span className="font-mono text-[10px] font-semibold opacity-80">
                    {stageStep(stage)}/8 · {meta.defaultProgress}%
                  </span>
                  <span className="mt-0.5 text-[11px] font-semibold leading-tight">{meta.label}</span>
                  <span className="mt-1.5 font-mono text-xl font-semibold">{count}</span>
                  <span className="font-mono text-[10px] opacity-80">{stageSummary.percents[stage]}% item</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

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

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-white p-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, line number, work package, material..."
              className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter progress stage"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | InsulationStatus)}
            className="h-9 rounded-md border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
          >
            <option value="all">Semua Progress Stage</option>
            {insulationStatusValues.map((st) => (
              <option key={st} value={st}>
                {INSULATION_STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={grouped}
            onClick={() => setGrouped((g) => !g)}
            className={cn(
              "rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
              grouped
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
            )}
          >
            {grouped ? "Tampilan daftar" : "Kelompokkan + subtotal M²"}
          </button>
          {TYPE_FILTERS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTypeFilter(opt.value)}
              className={cn(
                "rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                typeFilter === opt.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table / Empty State */}
      {items.length === 0 ? (
        <section className="rounded-md border border-border bg-white p-10 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-600">
            <Thermometer className="size-6" />
          </div>
          <h2 className="text-base font-semibold">Belum ada work item insulasi di proyek ini</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Tambahkan work item pertama (line number / equipment, material, ketebalan, dan cladding) untuk mulai memantau progres fisik.
          </p>
          {canWrite && (
            <Button
              className="mt-5"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus className="size-4" />
              Tambah Work Item Pertama
            </Button>
          )}
        </section>
      ) : filtered.length === 0 ? (
        <section className="rounded-md border border-border bg-white p-8 text-center">
          <p className="text-sm font-medium">Tidak ada work item yang cocok dengan filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setTypeFilter("all");
              setStatusFilter("all");
            }}
            className="mt-2 text-xs font-medium text-blue-700 hover:underline"
          >
            Reset semua filter
          </button>
        </section>
      ) : grouped ? (
        <GroupedRegister items={filtered} m2Of={m2Of} surfaceRule={surfaceRule} />
      ) : (
        <div className="overflow-hidden rounded-md border border-border bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Work Code &amp; WP</th>
                  <th className="px-4 py-3">Equipment / Line &amp; Area</th>
                  <th className="px-4 py-3">Spec &amp; Cladding</th>
                  <th className="px-4 py-3">Qty &amp; Luas (M²)</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((item) => {
                  const typeMeta = INSULATION_TYPE_META[item.insulationType];
                  const statusMeta = INSULATION_STATUS_META[item.status];

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-4 py-3.5 align-top">
                        <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-900">
                          {item.workCode}
                        </span>
                        <p className="mt-1.5 font-mono text-[11px] text-muted-foreground">
                          {item.workPackage}
                        </p>
                        {item.workItemId && workItemCodes.get(item.workItemId) && (
                          <p className="mt-1.5">
                            <span
                              title="Work Item WBS terkait"
                              className="inline-flex items-center rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700"
                            >
                              WI {workItemCodes.get(item.workItemId)}
                            </span>
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <p className="font-mono text-xs font-semibold text-foreground">
                          {item.equipmentOrLine}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">{item.area}</p>
                        {item.dimension && (
                          <p className="mt-0.5 text-[11px] text-slate-500">{item.dimension}</p>
                        )}
                        {item.equipmentCategory && (
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {EQUIPMENT_CATEGORY_META[item.equipmentCategory].label}
                            {item.pipeSizeInch ? ` · ${item.pipeSizeInch} (OD ${item.pipeOdMm ?? "?"} mm)` : ""}
                            {item.itemCount !== null ? ` · ${item.itemCount} ea` : ""}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                              typeMeta.badgeClass
                            )}
                          >
                            {typeMeta.label}
                          </span>
                          <span className="font-mono text-xs font-semibold text-slate-700">
                            {item.thicknessMm} mm
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-foreground">{item.material}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{item.claddingType}</p>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 align-top font-mono text-xs">
                        <p className="font-semibold text-foreground">
                          {item.quantity.toLocaleString("id-ID")} {INSULATION_UNIT_LABELS[item.unit]}
                        </p>
                        <SurfaceCell item={item} surfaceRule={surfaceRule} />
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 align-top">
                        <div className="w-24">
                          <div className="flex items-center justify-between font-mono text-xs">
                            <span className="font-semibold text-foreground">{item.progressPercent}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all",
                                item.progressPercent === 100
                                  ? "bg-emerald-500"
                                  : item.status === "punch_list"
                                  ? "bg-red-500"
                                  : "bg-blue-600"
                              )}
                              style={{ width: `${item.progressPercent}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 align-top">
                        {canWrite ? (
                          <select
                            aria-label={`Ubah stage ${item.workCode}`}
                            value={item.status}
                            disabled={isPending}
                            onChange={(e) =>
                              handleInlineStatusChange(item, e.target.value as InsulationStatus)
                            }
                            className={cn(
                              "h-8 rounded border px-2 text-xs font-medium focus:outline-none",
                              statusMeta.badgeClass
                            )}
                          >
                            {insulationStatusValues.map((st) => (
                              <option key={st} value={st} className="bg-white text-slate-900">
                                {INSULATION_STATUS_META[st].label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={cn(
                              "inline-flex rounded border px-2 py-0.5 text-xs font-medium",
                              statusMeta.badgeClass
                            )}
                          >
                            {statusMeta.label}
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canWrite && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => {
                                setEditing(item);
                                setModalOpen(true);
                              }}
                              aria-label={`Edit ${item.workCode}`}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => handleDelete(item)}
                              aria-label={`Hapus ${item.workCode}`}
                              title="Hapus work item"
                            >
                              <Trash2 className="size-3.5 text-red-600" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <InsulationFormModal
          key={editing?.id ?? "new-insulation"}
          projectId={activeProject.id}
          item={editing}
          workItems={workItems}
          surfaceRule={surfaceRule}
          onClose={() => setModalOpen(false)}
          onSuccess={() => {
            setFeedback({
              type: "success",
              text: editing
                ? `Work item ${editing.workCode} berhasil diperbarui.`
                : "Work item insulasi baru berhasil disimpan.",
            });
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

/** Faktor luas & total M², or a "perlu dilengkapi" flag for rows that cannot be converted (SCRUM-85). */
function SurfaceCell({ item, surfaceRule }: { item: InsulationWorkItem; surfaceRule: SurfaceRule }) {
  if (needsSurfaceData(item)) {
    return (
      <span
        title="Isi kategori item (dan ukuran pipa / OD untuk pipa, fitting, valve) agar bisa dihitung ke M²."
        className="mt-1 inline-flex rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-800"
      >
        Perlu dilengkapi
      </span>
    );
  }
  const factor = surfaceFactor(item, surfaceRule);
  const total = contractSurfaceM2(item, surfaceRule);
  return (
    <p className="mt-1 text-[11px] text-muted-foreground">
      × {factor?.toFixed(2)} = <span className="font-semibold text-emerald-700">{m2Format(total ?? 0)} m²</span>
    </p>
  );
}

/** Register grouped by kelompok (Hot / PP / Tracing …) then sub-kategori, with M² subtotals (SCRUM-85). */
function GroupedRegister({
  items,
  m2Of,
  surfaceRule,
}: {
  items: InsulationWorkItem[];
  m2Of: (item: InsulationWorkItem) => number | null;
  surfaceRule: SurfaceRule;
}) {
  const groups = groupInsulationRows(items, m2Of);
  const grandTotal = groups.reduce((sum, g) => sum + g.subtotalM2, 0);

  return (
    <div className="overflow-hidden rounded-md border border-border bg-white">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm" aria-label="Register insulasi per kelompok">
          <thead>
            <tr className="border-b border-border bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <th className="px-4 py-3">Kode</th>
              <th className="px-4 py-3">Tag / Deskripsi</th>
              <th className="px-4 py-3">Pipe Size</th>
              <th className="px-4 py-3 text-right">Thk (mm)</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Faktor / unit</th>
              <th className="px-4 py-3 text-right">Total M²</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group, gi) => (
              <GroupRows key={group.group} index={gi} group={group} m2Of={m2Of} surfaceRule={surfaceRule} />
            ))}
            <tr className="border-t-2 border-slate-300 bg-slate-100 font-semibold">
              <td className="px-4 py-3" colSpan={6}>
                GRAND TOTAL
              </td>
              <td className="px-4 py-3 text-right font-mono">{m2Format(grandTotal)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GroupRows({
  index,
  group,
  m2Of,
  surfaceRule,
}: {
  index: number;
  group: ReturnType<typeof groupInsulationRows<InsulationWorkItem>>[number];
  m2Of: (item: InsulationWorkItem) => number | null;
  surfaceRule: SurfaceRule;
}) {
  return (
    <>
      <tr className="border-t border-border bg-indigo-50/60">
        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-indigo-800">II.{index + 1}</td>
        <td className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-indigo-900" colSpan={5}>
          {INSULATION_GROUP_META[group.group].sheetLabel}
        </td>
        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-indigo-900">
          {m2Format(group.subtotalM2)}
        </td>
      </tr>
      {group.categories.map((cat) => (
        <CategoryRows key={cat.category} cat={cat} m2Of={m2Of} surfaceRule={surfaceRule} />
      ))}
    </>
  );
}

function CategoryRows({
  cat,
  m2Of,
  surfaceRule,
}: {
  cat: { category: keyof typeof EQUIPMENT_CATEGORY_META; rows: InsulationWorkItem[]; subtotalM2: number };
  m2Of: (item: InsulationWorkItem) => number | null;
  surfaceRule: SurfaceRule;
}) {
  return (
    <>
      <tr className="border-t border-border bg-slate-50">
        <td />
        <td className="px-4 py-2 text-xs font-semibold uppercase text-slate-700" colSpan={5}>
          {EQUIPMENT_CATEGORY_META[cat.category].sheetLabel}
        </td>
        <td className="px-4 py-2 text-right font-mono text-xs font-semibold text-slate-700">
          {m2Format(cat.subtotalM2)}
        </td>
      </tr>
      {cat.rows.map((item) => {
        const total = m2Of(item);
        const factor = surfaceFactor(item, surfaceRule);
        return (
          <tr key={item.id} className="border-t border-border/60 hover:bg-slate-50/80">
            <td className="px-4 py-2 font-mono text-xs text-slate-600">
              {insulationRowCode(item.insulationType, item.equipmentCategory)}
            </td>
            <td className="px-4 py-2 text-xs">
              <span className="font-mono font-semibold text-foreground">{item.equipmentOrLine}</span>
              <span className="ml-2 text-muted-foreground">{item.workCode}</span>
              {needsSurfaceData(item) && (
                <span className="ml-2 inline-flex rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  Perlu dilengkapi
                </span>
              )}
            </td>
            <td className="px-4 py-2 font-mono text-xs">
              {item.pipeSizeInch ? `${item.pipeSizeInch} / ${item.pipeOdMm ?? "?"} mm` : "—"}
            </td>
            <td className="px-4 py-2 text-right font-mono text-xs">{item.thicknessMm}</td>
            <td className="px-4 py-2 text-right font-mono text-xs">
              {item.quantity.toLocaleString("id-ID")} {INSULATION_UNIT_LABELS[item.unit]}
            </td>
            <td className="px-4 py-2 text-right font-mono text-xs">{factor === null ? "—" : factor.toFixed(2)}</td>
            <td className="px-4 py-2 text-right font-mono text-xs font-semibold">
              {total === null ? "—" : m2Format(total)}
            </td>
          </tr>
        );
      })}
    </>
  );
}
