import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { canAccessModule } from "@/config/modules";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { getProjectSurfaceRule, listProjectInsulationWorks } from "@/server/services/insulation.service";
import { DEFAULT_SURFACE_RULE } from "@/lib/insulation-surface";
import { listWorkItemOptions } from "@/server/services/wbs.service";
import { InsulationView } from "@/features/insulation/insulation-view";
import { canExportInsulationReport } from "@/server/services/insulation-report.service";

export const metadata: Metadata = {
  title: "Insulation",
};

export default async function InsulationPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  if (activeProject && !canAccessModule("insulation", (session.user as { systemRole?: string }).systemRole ?? "member", activeProject.role)) {
    return <ModuleAccessDenied slug="insulation" projectCode={activeProject.code} />;
  }

  const [items, workItems, surfaceRule] = activeProject
    ? await Promise.all([
        listProjectInsulationWorks(activeProject.id),
        listWorkItemOptions(activeProject.id),
        getProjectSurfaceRule(activeProject.id),
      ])
    : [[], [], DEFAULT_SURFACE_RULE];

  return (
    <InsulationView
      activeProject={activeProject}
      items={items}
      workItems={workItems}
      surfaceRule={surfaceRule}
      canExport={canExportInsulationReport(activeProject?.role, (session.user as { systemRole?: string }).systemRole)}
    />
  );
}
