"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  History,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  PlayCircle,
  Save,
  Settings2,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  PROJECT_ROLE_LABELS,
  projectRoleValues,
  type AuditLogItem,
  type ProjectRole,
} from "@/features/administration/schema";
import {
  assignProjectMemberAction,
  removeProjectMemberAction,
} from "@/features/administration/actions";
import { AuditDetailModal } from "@/features/administration/audit-detail-modal";
import {
  PROJECT_TEMPLATE_LABELS,
  projectTemplateValues,
  formatCostBasisRate,
  type ProjectConfiguration,
  type ProjectDetail,
  type ProjectTemplate,
} from "./schema";
import { inspectionCycleError, projectDurationDays } from "@/lib/inspection-cycle";
import { selectActiveProjectAction, updateProjectConfigAction } from "./actions";
import { projectDetailHref } from "./project-key";
import { ProjectFormModal } from "./project-form-modal";

interface ProjectDetailViewProps {
  project: ProjectDetail;
  isActiveWorkspace: boolean;
  auditHistory: AuditLogItem[];
  availableUsers?: { id: string; name: string; email: string }[];
  currentUserId?: string;
}

const MODULE_TOGGLES: {
  key: keyof ProjectConfiguration["enabledModules"];
  label: string;
}[] = [
  { key: "wbs", label: "WBS & Work Items" },
  { key: "planning", label: "Planning & Progress" },
  { key: "excelIntegration", label: "Excel Integration" },
  { key: "scaffolding", label: "Scaffolding" },
  { key: "insulation", label: "Insulation" },
  { key: "quality", label: "QA/QC" },
  { key: "punchlist", label: "Punch List" },
  { key: "manpower", label: "Manpower" },
  { key: "materials", label: "Materials" },
];

export function ProjectDetailView({
  project,
  isActiveWorkspace,
  auditHistory,
  availableUsers = [],
  currentUserId,
}: ProjectDetailViewProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLogItem | null>(null);
  const [config, setConfig] = useState<ProjectConfiguration>(project.configuration);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState<ProjectRole>("supervisor");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const canManage = project.role === "manager";
  const memberIds = new Set(project.members.map((m) => m.userId));
  const unassignedUsers = availableUsers.filter((u) => !memberIds.has(u.id));

  function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    const targetUserId = selectedUserId || unassignedUsers[0]?.id;
    if (!targetUserId) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await assignProjectMemberAction({
        projectId: project.id,
        userId: targetUserId,
        role: selectedRole,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setSelectedUserId("");
      setFeedback({
        type: "success",
        text: "Anggota proyek berhasil ditambahkan dan dicatat ke audit trail.",
      });
      router.refresh();
    });
  }

  function handleChangeMemberRole(userId: string, userName: string, nextRole: ProjectRole) {
    setFeedback(null);
    startTransition(async () => {
      const res = await assignProjectMemberAction({
        projectId: project.id,
        userId,
        role: nextRole,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({
        type: "success",
        text: `Role ${userName} diperbarui menjadi ${PROJECT_ROLE_LABELS[nextRole]}.`,
      });
      router.refresh();
    });
  }

  function handleRemoveMember(userId: string, userName: string) {
    if (!window.confirm(`Hapus akses ${userName} dari proyek ${project.code}?`)) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await removeProjectMemberAction(project.id, userId);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({
        type: "success",
        text: `Akses ${userName} dari proyek ${project.code} berhasil dicabut.`,
      });
      router.refresh();
    });
  }

  function handleSetActive() {
    setFeedback(null);
    startTransition(async () => {
      const res = await selectActiveProjectAction(project.id);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({ type: "success", text: `Proyek ${project.code} dipilih sebagai workspace aktif.` });
      router.refresh();
    });
  }

  const durationDays = projectDurationDays(project.startDate, project.endDate);
  const maxCycleDays = Math.min(30, durationDays ?? 30);
  const cycleError = inspectionCycleError(
    config.scaffoldInspectionCycleDays,
    project.startDate,
    project.endDate
  );

  function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateProjectConfigAction(project.id, config);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({ type: "success", text: "Konfigurasi dasar proyek berhasil disimpan." });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Kembali ke Daftar Projects
          </Link>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="rounded border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-900">
              {project.code}
            </span>
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium capitalize text-emerald-700">
              {project.status}
            </span>
            {isActiveWorkspace && (
              <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                <CheckCircle2 className="size-3.5" />
                Workspace Aktif
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-semibold text-foreground">{project.name}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isActiveWorkspace && (
            <Button variant="outline" size="sm" disabled={isPending} onClick={handleSetActive}>
              <PlayCircle className="size-4" />
              Jadikan Workspace Aktif
            </Button>
          )}
          {canManage && (
            <Button size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="size-4" />
              Edit Master Proyek
            </Button>
          )}
        </div>
      </div>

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

      {/* Master Metadata Grid */}
      <section className="grid gap-4 rounded-md border border-border bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Klien / Pemilik
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-foreground">
            <Building2 className="size-4 text-slate-400" />
            {project.client}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Lokasi / Site
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-foreground">
            <MapPin className="size-4 text-slate-400" />
            {project.location || "—"}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Periode Proyek (Start → End)
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
            <Calendar className="size-4 text-slate-400" />
            {project.startDate || "—"} → {project.endDate || "—"}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Project ID &amp; Role Anda
          </p>
          <p className="mt-1.5 font-mono text-[11px] text-slate-600" title={project.id}>
            {project.id.slice(0, 13)}… · <span className="font-sans font-semibold capitalize text-foreground">{project.role.replace(/_/g, " ")}</span>
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Akses via{" "}
            <Link href={projectDetailHref(project.code)} className="font-mono underline-offset-2 hover:underline">
              /{project.code}
            </Link>{" "}
            atau{" "}
            <Link href={`/projects/${project.id}`} className="font-mono underline-offset-2 hover:underline">
              UUID
            </Link>
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        {/* Basic Project Configuration */}
        <section className="rounded-md border border-border bg-white p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-border pb-3">
            <Settings2 className="size-4 text-primary" />
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Basic Project Configuration
              </h2>
              <p className="text-xs text-muted-foreground">
                Template disiplin, satuan default, siklus inspeksi scaffold, dan modul aktif per proyek.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveConfig} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cfg-tpl" className="mb-1.5 block text-xs font-semibold uppercase text-slate-700">
                  Template Proyek
                </label>
                <select
                  id="cfg-tpl"
                  disabled={!canManage || isPending}
                  value={config.template}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      template: e.target.value as ProjectTemplate,
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
                >
                  {projectTemplateValues.map((t) => (
                    <option key={t} value={t}>
                      {PROJECT_TEMPLATE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cfg-unit" className="mb-1.5 block text-xs font-semibold uppercase text-slate-700">
                    Unit Default
                  </label>
                  <select
                    id="cfg-unit"
                    disabled={!canManage || isPending}
                    value={config.defaultUnit}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        defaultUnit: e.target.value as "m2" | "m3" | "m",
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
                  >
                    <option value="m2">m²</option>
                    <option value="m3">m³</option>
                    <option value="m">m</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="cfg-cycle" className="mb-1.5 block whitespace-nowrap text-xs font-semibold uppercase text-slate-700">
                    Siklus (Hari)
                  </label>
                  <input
                    id="cfg-cycle"
                    type="number"
                    min="1"
                    max={maxCycleDays}
                    aria-describedby="cfg-cycle-hint"
                    aria-invalid={cycleError !== null}
                    disabled={!canManage || isPending}
                    value={config.scaffoldInspectionCycleDays}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        scaffoldInspectionCycleDays: Math.max(1, Math.min(30, Number(e.target.value) || 7)),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>
              <p
                id="cfg-cycle-hint"
                className={cn("mt-2 text-xs", cycleError ? "font-medium text-red-700" : "text-muted-foreground")}
              >
                {cycleError ??
                  (durationDays === null
                    ? "Siklus inspeksi 1 sampai 30 hari. Isi tanggal mulai dan selesai proyek agar dibatasi durasi proyek."
                    : `Siklus inspeksi 1 sampai ${maxCycleDays} hari (durasi proyek ${durationDays} hari).`)}
              </p>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-slate-700">
                Modul Aktif di Proyek Ini
              </p>
              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {MODULE_TOGGLES.map((mod) => (
                  <label
                    key={mod.key}
                    className="flex cursor-pointer items-center gap-2 rounded border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <input
                      type="checkbox"
                      disabled={!canManage || isPending}
                      checked={config.enabledModules[mod.key]}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          enabledModules: {
                            ...prev.enabledModules,
                            [mod.key]: e.target.checked,
                          },
                        }))
                      }
                      className="size-3.5 accent-blue-700"
                    />
                    <span>{mod.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Calculation Rule (UC-04-B — explicitly separated from Excel mapping profiles) */}
            <div className="space-y-3 rounded-md border border-blue-200 bg-blue-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-900">
                    Calculation Rule Progress (UC-04-B)
                  </p>
                  <p className="text-[11px] text-blue-800/80">
                    Dipisahkan dari Import Profile Excel agar perubahan format workbook tidak mengubah rumus perhitungan.
                  </p>
                </div>
                <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                  <Link href="/excel-integration">Kelola Mapping Excel →</Link>
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-700">
                    Basis Bobot
                  </label>
                  <select
                    disabled={!canManage || isPending}
                    value={config.calculationRule.weightBasis}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        calculationRule: {
                          ...prev.calculationRule,
                          weightBasis: e.target.value as "weight_factor" | "contract_qty",
                        },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="weight_factor">Weight Factor (WF)</option>
                    <option value="contract_qty">Contract Quantity</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-700">
                    Kebijakan Overrun
                  </label>
                  <select
                    disabled={!canManage || isPending}
                    value={config.calculationRule.overrunPolicy}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        calculationRule: {
                          ...prev.calculationRule,
                          overrunPolicy: e.target.value as "warn_and_classify" | "block_overrun",
                        },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="warn_and_classify">Warning &amp; Klasifikasi</option>
                    <option value="block_overrun">Blokir Overrun</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-700">
                    Pemegang Keputusan
                  </label>
                  <select
                    disabled={!canManage || isPending}
                    value={config.calculationRule.progressApproverRole}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        calculationRule: {
                          ...prev.calculationRule,
                          progressApproverRole: e.target.value as "project_control" | "manager",
                        },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="project_control">Project Control (PC)</option>
                    <option value="manager">Project Manager (PM)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  disabled={!canManage || isPending}
                  checked={config.calculationRule.requireEvidenceForProgress}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      calculationRule: {
                        ...prev.calculationRule,
                        requireEvidenceForProgress: e.target.checked,
                      },
                    }))
                  }
                  className="size-3.5 accent-blue-700"
                />
                <span>Wajib melampirkan tautan foto/dokumen evidence saat pengajuan progress (UC-07 A-2)</span>
              </label>

              {/* Insulation surface factors (SCRUM-85) */}
              <div className="rounded border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-semibold uppercase text-slate-700">
                  Faktor Luas Permukaan Insulasi (M²)
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Pipe = π × (OD + 2×tebal) / 1000. Fitting dan valve dikalikan faktor di bawah (default template client: 1,5 / 1,35 / 2).
                </p>
                <div className="mt-2 grid gap-3 sm:grid-cols-4">
                  {(
                    [
                      ["fittingFactorSmall", "Fitting ≤ batas (×)", 0.01],
                      ["fittingFactorLarge", "Fitting > batas (×)", 0.01],
                      ["fittingThresholdInch", "Batas ukuran (inch)", 0.5],
                      ["valveFactor", "Valve (×)", 0.01],
                    ] as const
                  ).map(([key, label, step]) => (
                    <div key={key}>
                      <label htmlFor={`surface-${key}`} className="mb-1 block text-[11px] font-semibold uppercase text-slate-700">
                        {label}
                      </label>
                      <input
                        id={`surface-${key}`}
                        type="number"
                        step={step}
                        min={key === "fittingThresholdInch" ? 0.5 : 0.1}
                        disabled={!canManage || isPending}
                        value={config.calculationRule.insulationSurface[key]}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (!Number.isFinite(value) || value <= 0) return;
                          setConfig((prev) => ({
                            ...prev,
                            calculationRule: {
                              ...prev.calculationRule,
                              insulationSurface: { ...prev.calculationRule.insulationSurface, [key]: value },
                            },
                          }));
                        }}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Resource Cost Basis (UC-18) */}
            <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                Basis Tarif Rekap Biaya Sumber Daya — Opsional (UC-18)
              </p>
              <p className="text-[11px] text-muted-foreground">
                Kosongkan jika tarif belum disepakati; pada halaman Reports akan ditandai{" "}
                <em>Belum tersedia</em> (tidak dianggap nol).
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase text-slate-700">
                    <span>Tarif Manpower / Jam (IDR)</span>
                    <span
                      className={
                        config.costBasis.manpowerHourlyRate === null
                          ? "rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium normal-case text-amber-800"
                          : "font-mono text-[10px] font-medium normal-case text-slate-500"
                      }
                    >
                      {formatCostBasisRate(config.costBasis.manpowerHourlyRate)}
                    </span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    disabled={!canManage || isPending}
                    value={config.costBasis.manpowerHourlyRate ?? ""}
                    placeholder="Contoh: 60000"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      setConfig((prev) => ({
                        ...prev,
                        costBasis: {
                          ...prev.costBasis,
                          manpowerHourlyRate: raw === "" ? null : Math.max(0, Number(raw)),
                        },
                      }));
                    }}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase text-slate-700">
                    <span>Valuasi Material Default / Unit (IDR)</span>
                    <span
                      className={
                        config.costBasis.materialDefaultUnitRate === null
                          ? "rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium normal-case text-amber-800"
                          : "font-mono text-[10px] font-medium normal-case text-slate-500"
                      }
                    >
                      {formatCostBasisRate(config.costBasis.materialDefaultUnitRate)}
                    </span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    disabled={!canManage || isPending}
                    value={config.costBasis.materialDefaultUnitRate ?? ""}
                    placeholder="Contoh: 125000"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      setConfig((prev) => ({
                        ...prev,
                        costBasis: {
                          ...prev.costBasis,
                          materialDefaultUnitRate: raw === "" ? null : Math.max(0, Number(raw)),
                        },
                      }));
                    }}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="cfg-contract-number" className="mb-1.5 block text-xs font-semibold uppercase text-slate-700">
                No. Kontrak / PO (header laporan Excel)
              </label>
              <input
                id="cfg-contract-number"
                disabled={!canManage || isPending}
                value={config.contractNumber}
                onChange={(e) => setConfig((prev) => ({ ...prev, contractNumber: e.target.value }))}
                placeholder="Contoh: 4500012345"
                className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="cfg-notes" className="mb-1.5 block text-xs font-semibold uppercase text-slate-700">
                Catatan Konfigurasi / Client Spec
              </label>
              <textarea
                id="cfg-notes"
                rows={2}
                disabled={!canManage || isPending}
                value={config.notes}
                onChange={(e) => setConfig((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Contoh: Standar BS EN 12811, inspeksi scaffold setiap 7 hari, client approval wajib untuk Cat A..."
                className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
              />
            </div>

            {canManage && (
              <div className="flex justify-end pt-2">
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  Simpan Konfigurasi
                </Button>
              </div>
            )}
          </form>
        </section>

        {/* Project Membership */}
        <section className="rounded-md border border-border bg-white p-6">
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-primary" />
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Project Membership ({project.members.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Pengguna yang memiliki akses ke proyek ini.
                </p>
              </div>
            </div>
            {canManage && (
              <Button asChild size="sm" variant="outline" className="shrink-0 whitespace-nowrap">
                <Link href="/administration">Kelola Akun</Link>
              </Button>
            )}
          </div>

          {canManage && (
            <form
              onSubmit={handleAddMember}
              className="mb-4 space-y-2.5 rounded-md border border-slate-200 bg-slate-50/80 p-3"
            >
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <UserPlus className="size-3.5 text-primary" />
                Tugaskan Anggota ke Proyek Ini
              </p>
              {unassignedUsers.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Semua akun staff aktif sudah terdaftar di proyek ini.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  <select
                    aria-label="Pilih pengguna untuk ditambahkan"
                    value={selectedUserId || unassignedUsers[0]?.id || ""}
                    disabled={isPending}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-foreground focus:border-blue-600 focus:outline-none"
                  >
                    {unassignedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Pilih role proyek"
                      value={selectedRole}
                      disabled={isPending}
                      onChange={(e) => setSelectedRole(e.target.value as ProjectRole)}
                      className="h-9 flex-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-foreground focus:border-blue-600 focus:outline-none"
                    >
                      {projectRoleValues.map((r) => (
                        <option key={r} value={r}>
                          {PROJECT_ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    <Button type="submit" size="sm" disabled={isPending} className="shrink-0">
                      {isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="size-3.5" />
                      )}
                      Tambah
                    </Button>
                  </div>
                </div>
              )}
            </form>
          )}

          <div className="divide-y divide-border">
            {project.members.map((m) => {
              const isSelf = currentUserId === m.userId;
              return (
                <div key={m.userId} className="flex items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {m.userName}
                      {isSelf && (
                        <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                          Anda
                        </span>
                      )}
                    </p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{m.userEmail}</p>
                  </div>
                  {canManage ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <select
                        aria-label={`Role untuk ${m.userName}`}
                        value={m.role}
                        disabled={isPending || isSelf}
                        onChange={(e) =>
                          handleChangeMemberRole(m.userId, m.userName, e.target.value as ProjectRole)
                        }
                        className="h-8 max-w-[148px] rounded border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none disabled:bg-slate-100 disabled:opacity-70"
                      >
                        {projectRoleValues.map((r) => (
                          <option key={r} value={r}>
                            {PROJECT_ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                      {!isSelf && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleRemoveMember(m.userId, m.userName)}
                          aria-label={`Hapus ${m.userName} dari proyek`}
                          title="Cabut akses dari proyek"
                          className="h-8 px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  ) : (
                    <span className="shrink-0 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {PROJECT_ROLE_LABELS[m.role] ?? m.role}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Project Audit Trail (Read-Only) */}
      <section className="rounded-md border border-border bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">
                  Riwayat Audit Proyek ({auditHistory.length})
                </h2>
                <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                  <Lock className="size-2.5" />
                  Read-Only
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Log permanen siapa, kapan, dan perubahan apa yang terjadi pada proyek ini.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="whitespace-nowrap">
              <a
                href={`/api/audit/export?projectId=${encodeURIComponent(project.id)}`}
                download
                title="Export seluruh riwayat audit proyek ini (CSV)"
              >
                <Download className="size-3.5" />
                Export CSV
              </a>
            </Button>
            {isActiveWorkspace && (
              <Button asChild size="sm" variant="outline" className="whitespace-nowrap">
                <Link href="/administration">Lihat Semua Audit</Link>
              </Button>
            )}
          </div>
        </div>

        {auditHistory.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Belum ada riwayat audit untuk proyek ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-slate-50 font-semibold uppercase text-slate-600">
                  <th className="px-3 py-2">Timestamp (UTC)</th>
                  <th className="px-3 py-2">Actor</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Ringkasan Perubahan</th>
                  <th className="px-3 py-2 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {auditHistory.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-600">
                      {log.createdAt.replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span className="font-medium text-foreground">{log.actorName ?? "System"}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                        {log.action}
                      </span>
                    </td>
                    <td className="max-w-md truncate px-3 py-2.5 text-slate-700" title={log.summary}>
                      {log.summary}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedAuditLog(log)}
                      >
                        <Eye className="size-3.5" />
                        Diff
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedAuditLog && (
        <AuditDetailModal
          log={selectedAuditLog}
          onClose={() => setSelectedAuditLog(null)}
        />
      )}

      {editOpen && (
        <ProjectFormModal
          key={project.id}
          project={project}
          onClose={() => setEditOpen(false)}
          onSuccess={() => {
            setFeedback({ type: "success", text: "Master data proyek berhasil diperbarui." });
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
