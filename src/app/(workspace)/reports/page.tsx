import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { canAccessModule } from "@/config/modules";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { listProjectScaffolds } from "@/server/services/scaffolding.service";
import { listProjectInsulationWorks } from "@/server/services/insulation.service";
import { listProjectPlanningActivities } from "@/server/services/planning.service";
import { listProjectDailyReports } from "@/server/services/daily-report.service";
import { listProjectManpower } from "@/server/services/manpower.service";
import { listProjectMaterialTransactions, listProjectMaterials } from "@/server/services/material.service";
import { listProjectWorkItems } from "@/server/services/wbs.service";
import { getProjectProgressRule, listProjectProgressEntries } from "@/server/services/progress.service";
import { listProjectQaInspections } from "@/server/services/quality.service";
import { listProjectPunchItems } from "@/server/services/punchlist.service";
import { getProjectCostBasis } from "@/server/services/cost-recap.service";
import { ReportsView } from "@/features/reports/reports-view";
import { canExportInsulationReport } from "@/server/services/insulation-report.service";
import { canExportProgressReport } from "@/server/services/progress-report.service";

export const metadata: Metadata = {
  title: "Reports",
};

export default async function ReportsPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  if (activeProject && !canAccessModule("reports", (session.user as { systemRole?: string }).systemRole ?? "member", activeProject.role)) {
    return <ModuleAccessDenied slug="reports" projectCode={activeProject.code} />;
  }

  const [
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
    progressRule,
    materialTransactions,
  ] = activeProject
    ? await Promise.all([
        listProjectScaffolds(activeProject.id),
        listProjectInsulationWorks(activeProject.id),
        listProjectPlanningActivities(activeProject.id),
        listProjectDailyReports(activeProject.id),
        listProjectManpower(activeProject.id),
        listProjectMaterials(activeProject.id),
        listProjectQaInspections(activeProject.id),
        listProjectPunchItems(activeProject.id),
        getProjectCostBasis(activeProject.id),
        listProjectWorkItems(activeProject.id),
        listProjectProgressEntries(activeProject.id),
        getProjectProgressRule(activeProject.id),
        listProjectMaterialTransactions(activeProject.id),
      ])
    : [[], [], [], [], [], [], [], [], { manpowerHourlyRate: null, materialDefaultUnitRate: null }, [], [], null, []];

  return (
    <ReportsView
      activeProject={activeProject}
      scaffolds={scaffolds}
      insulation={insulation}
      planning={planning}
      dailyReports={dailyReports}
      manpower={manpower}
      materials={materials}
      qaInspections={qaInspections}
      punchItems={punchItems}
      costBasis={costBasis}
      workItems={workItems}
      progressEntries={progressEntries}
      weightBasis={progressRule?.weightBasis ?? "weight_factor"}
      materialTransactions={materialTransactions}
      canExportInsulationXlsx={canExportInsulationReport(
        activeProject?.role,
        (session.user as { systemRole?: string }).systemRole
      )}
      canExportProgressXlsx={canExportProgressReport(
        activeProject?.role,
        (session.user as { systemRole?: string }).systemRole
      )}
    />
  );
}
