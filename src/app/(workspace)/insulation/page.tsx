import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { getModuleDenial } from "@/server/auth/module-access";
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
  const denial = await getModuleDenial("insulation", activeProject);
  if (denial) return <ModuleAccessDenied slug="insulation" projectCode={activeProject?.code ?? ""} reason={denial} />;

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
