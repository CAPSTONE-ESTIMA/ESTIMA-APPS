import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { canAccessModule } from "@/config/modules";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import {
  listProjectManpower,
  listProjectManpowerTimesheets,
} from "@/server/services/manpower.service";
import { ManpowerView } from "@/features/manpower/manpower-view";

export const metadata: Metadata = {
  title: "Manpower",
};

export default async function ManpowerPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  if (activeProject && !canAccessModule("manpower", (session.user as { systemRole?: string }).systemRole ?? "member", activeProject.role)) {
    return <ModuleAccessDenied slug="manpower" projectCode={activeProject.code} />;
  }

  const [records, timesheets] = activeProject
    ? await Promise.all([
        listProjectManpower(activeProject.id),
        listProjectManpowerTimesheets(activeProject.id),
      ])
    : [[], []];

  return <ManpowerView activeProject={activeProject} records={records} timesheets={timesheets} />;
}
