import type { ProjectRole } from "@/features/administration/schema";

export type ModuleGroup = "overview" | "control" | "operations" | "resources";

export type ModuleIconName =
  | "dashboard"
  | "projects"
  | "wbs"
  | "planning"
  | "excel-integration"
  | "scaffolding"
  | "insulation"
  | "quality"
  | "punchlist"
  | "manpower"
  | "materials"
  | "reports"
  | "administration";

export interface AppModule {
  slug: ModuleIconName;
  name: string;
  description: string;
  group: ModuleGroup;
  icon: ModuleIconName;
  /** Project roles permitted to see and navigate to this module (systemRole "admin" always sees all). */
  allowedRoles: readonly ProjectRole[];
}

const ALL_PROJECT_ROLES: readonly ProjectRole[] = [
  "management",
  "manager",
  "project_control",
  "supervisor",
  "inspector",
  "warehouse",
  "planner",
  "viewer",
];

export const MODULE_GROUPS: { id: ModuleGroup; label: string }[] = [
  { id: "overview", label: "Workspace" },
  { id: "control", label: "Project Control & Excel" },
  { id: "operations", label: "Field Operations & QA/QC" },
  { id: "resources", label: "Resources & Governance" },
];

export const modules: readonly AppModule[] = [
  {
    slug: "dashboard",
    name: "Dashboard",
    description: "Pemantauan real-time Planned vs Actual (Approved vs Pending) lintas proyek.",
    group: "overview",
    icon: "dashboard",
    allowedRoles: ALL_PROJECT_ROLES,
  },
  {
    slug: "projects",
    name: "Projects & Config",
    description: "Master proyek, penugasan tim, parameter inti, dan calculation rule per proyek.",
    group: "overview",
    icon: "projects",
    allowedRoles: ALL_PROJECT_ROLES,
  },
  {
    slug: "wbs",
    name: "WBS & Work Items",
    description: "Struktur hierarkis WBS, Work Package, Work Item, Contract Qty, dan bobot progress.",
    group: "control",
    icon: "wbs",
    allowedRoles: ["manager", "project_control", "planner", "supervisor"],
  },
  {
    slug: "planning",
    name: "Planning & Progress",
    description: "Rencana target periode, input progress lapangan & evidence, serta persetujuan teraudit.",
    group: "control",
    icon: "planning",
    allowedRoles: ["manager", "project_control", "planner", "supervisor"],
  },
  {
    slug: "excel-integration",
    name: "Excel Integration",
    description: "Import 5 tahap dengan configurable mapping profile & export workbook sesuai template client.",
    group: "control",
    icon: "excel-integration",
    allowedRoles: ["manager", "project_control", "planner"],
  },
  {
    slug: "scaffolding",
    name: "Scaffolding",
    description: "Register scaffolding, request, erection, ScaffTag, modifikasi, dismantle & closure.",
    group: "operations",
    icon: "scaffolding",
    allowedRoles: ["manager", "project_control", "planner", "supervisor", "inspector"],
  },
  {
    slug: "insulation",
    name: "Insulation",
    description: "Register pekerjaan insulasi, aktivitas, inspeksi penyelesaian & handover.",
    group: "operations",
    icon: "insulation",
    allowedRoles: ["manager", "project_control", "planner", "supervisor", "inspector"],
  },
  {
    slug: "quality",
    name: "QA/QC",
    description: "Inspection Request, checklist kualitas, hasil inspeksi/re-inspeksi & NCR.",
    group: "operations",
    icon: "quality",
    allowedRoles: ["manager", "project_control", "planner", "supervisor", "inspector"],
  },
  {
    slug: "punchlist",
    name: "Punch List",
    description: "Tindak lanjut temuan kualitas (Cat A/B/C), rework, re-inspeksi & closure.",
    group: "operations",
    icon: "punchlist",
    allowedRoles: ["manager", "project_control", "planner", "supervisor", "inspector"],
  },
  {
    slug: "manpower",
    name: "Manpower",
    description: "Pencatatan ringkas personel, assignment proyek, dan timesheet/manhour (non-payroll).",
    group: "resources",
    icon: "manpower",
    allowedRoles: ["manager", "project_control", "planner", "supervisor"],
  },
  {
    slug: "materials",
    name: "Materials",
    description: "Pengajuan kebutuhan material & mutasi gudang (issue/return) tertaut ke work item.",
    group: "resources",
    icon: "materials",
    allowedRoles: ["manager", "project_control", "planner", "supervisor", "warehouse"],
  },
  {
    slug: "reports",
    name: "Reports & Cost Recap",
    description: "Rekapitulasi ringkas biaya sumber daya (manpower/material) & ekspor laporan Excel/PDF.",
    group: "resources",
    icon: "reports",
    allowedRoles: ["management", "manager", "project_control", "planner", "viewer"],
  },
  {
    slug: "administration",
    name: "Administration",
    description: "Manajemen akun, 7 peran RBAC (Matriks RACI), isolasi proyek, dan Audit Trail.",
    group: "resources",
    icon: "administration",
    allowedRoles: ["manager"],
  },
] as const;

export function getVisibleModules(
  systemRole: string,
  projectRole?: ProjectRole | string | null,
  /** Modul yang dimatikan di konfigurasi proyek aktif; berlaku untuk semua role. */
  disabledModules: readonly string[] = []
): readonly AppModule[] {
  const enabled = modules.filter((m) => !disabledModules.includes(m.slug));
  if (systemRole === "admin") {
    return enabled;
  }

  if (!projectRole) {
    return enabled.filter((m) => m.slug === "dashboard" || m.slug === "projects");
  }

  return enabled.filter((m) =>
    (m.allowedRoles as readonly string[]).includes(projectRole)
  );
}

export function canAccessModule(
  slug: ModuleIconName,
  systemRole: string,
  projectRole?: ProjectRole | string | null,
  disabledModules: readonly string[] = []
): boolean {
  return getVisibleModules(systemRole, projectRole, disabledModules).some((m) => m.slug === slug);
}
