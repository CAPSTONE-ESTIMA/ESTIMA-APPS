import { z } from "zod";

export const systemRoleValues = ["admin", "member"] as const;
export type SystemRole = (typeof systemRoleValues)[number];

/**
 * 7 baseline RACI roles from Proposal Tabel 3.1 & 4.2 (Admin is systemRole, plus 6 project roles)
 * along with legacy `planner` and `viewer` for backward compatibility.
 */
export const projectRoleValues = [
  "management",
  "manager",
  "project_control",
  "supervisor",
  "inspector",
  "warehouse",
  "planner",
  "viewer",
] as const;
export type ProjectRole = (typeof projectRoleValues)[number];

export const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = {
  management: "Management (MGT)",
  manager: "Project Manager (PM)",
  project_control: "Project Control (PC)",
  supervisor: "Supervisor (SPV)",
  inspector: "Inspector QA/QC (INS)",
  warehouse: "Warehouse (WH)",
  planner: "Planner (Legacy PC)",
  viewer: "Viewer (Read-Only)",
};

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email("Format email tidak valid.")),
  password: z
    .string()
    .min(12, "Password minimal 12 karakter sesuai kebijakan keamanan Better Auth.")
    .max(128),
  systemRole: z.enum(systemRoleValues),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  userId: z.string().min(1),
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120),
  systemRole: z.enum(systemRoleValues),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const toggleUserStatusSchema = z.object({
  userId: z.string().min(1),
  isActive: z.boolean(),
});

export type ToggleUserStatusInput = z.infer<typeof toggleUserStatusSchema>;

export const assignMemberSchema = z.object({
  projectId: z.string().min(1),
  userId: z.string().min(1, "Pilih user terlebih dahulu."),
  role: z.enum(projectRoleValues),
});

export type AssignMemberInput = z.infer<typeof assignMemberSchema>;

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  systemRole: SystemRole;
  isActive: boolean;
  createdAt: string;
}

export interface ProjectMemberItem {
  projectId: string;
  userId: string;
  role: ProjectRole;
  userName: string;
  userEmail: string;
}

export interface AuditLogItem {
  id: string;
  projectId: string | null;
  projectCode: string | null;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}
