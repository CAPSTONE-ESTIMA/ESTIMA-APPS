import "server-only";
import { canAccessModule, type ModuleIconName } from "@/config/modules";
import type { ProjectSummary } from "@/features/project/schema";
import { requirePageSession } from "./session";

/**
 * Alasan sebuah modul tidak boleh dibuka di proyek aktif, atau `null` bila boleh.
 * Sidebar memakai aturan yang sama, tetapi URL bisa diketik langsung sehingga tiap halaman
 * modul wajib memeriksanya di server (SCRUM-87, SCRUM-90).
 */
export async function getModuleDenial(
  slug: ModuleIconName,
  activeProject: ProjectSummary | null
): Promise<"disabled" | "role" | null> {
  const session = await requirePageSession();
  if (!activeProject) return null;
  if (activeProject.disabledModules.includes(slug)) return "disabled";
  const systemRole = (session.user as { systemRole?: string }).systemRole ?? "member";
  return canAccessModule(slug, systemRole, activeProject.role) ? null : "role";
}
