import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { getModuleDenial } from "@/server/auth/module-access";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { findProjectByIdForUser } from "@/server/repositories/project.repository";
import { normalizeProjectConfig } from "@/features/project/schema";
import { listProjectExcelProfiles } from "@/server/services/excel.service";
import { ExcelProfilesView } from "@/features/excel/excel-profiles-view";

export const metadata: Metadata = {
  title: "Excel Integration",
};

export default async function ExcelIntegrationPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const denial = await getModuleDenial("excel-integration", activeProject);
  if (denial) return <ModuleAccessDenied slug="excel-integration" projectCode={activeProject?.code ?? ""} reason={denial} />;

  const [profiles, projectRow] = activeProject
    ? await Promise.all([
        listProjectExcelProfiles(activeProject.id),
        findProjectByIdForUser(activeProject.id, session.user.id),
      ])
    : [[], null];

  const projectConfig = projectRow ? normalizeProjectConfig(projectRow.configuration) : null;

  return (
    <ExcelProfilesView
      activeProject={activeProject}
      projectConfig={projectConfig}
      profiles={profiles}
    />
  );
}
